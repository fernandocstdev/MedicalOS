import { PlusIcon } from 'lucide-react';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { ACTIVITY_REPORT_ROLES, AGENDA_ROLES, ARCO_ROLES, BILLING_READ_ROLES, BILLING_WRITE_ROLES, CLINIC_SETTINGS_ROLES, ENCOUNTER_WRITE_ROLES, hasRole, INCOME_REPORT_ROLES, MEDICAL_INFO_ROLES, PAYMENT_METHOD_LABELS, PAYMENT_METHODS, type UserRoleName } from '@medicalos/types';
import { Delta } from '@/components/delta';
import { Figures, type Figure } from '@/components/figures';
import { Button } from '@/components/ui/button';
import { capitalize, doctorName, encounterAction, formatLongDate, formatShortDay, formatTime, initials, localDateOf, minutesOfDay, shiftDate, todayIn, weekStart, type Appointment } from '@/lib/agenda';
import { apiFetch } from '@/lib/api-client';
import { deadlineOf, type ArcoRequest } from '@/lib/arco';
import type { CashOverview, CashSessionDetail, ChargeSummary } from '@/lib/billing';
import type { PendingStudyOrder } from '@/lib/documents';
import { SETUP_PATH, type Onboarding } from '@/lib/onboarding';
import { formatPhone } from '@/lib/patients';
import { formatPeriod, type ActivityReport, type DraftEncounter, type IncomeReport, type RecentPatient } from '@/lib/reports';
import { formatPrice, formatShortPrice } from '@/lib/services';
import { getMe } from '@/lib/session';
import { cn } from '@/lib/utils';
import { AutoRefresh } from './auto-refresh';
import { DayChart, type ChartSeries } from './day-chart';
import { DaySelection, NextPatient, type DayItem } from './day-selection';
import { DayList, HomeSection, LinkList, Todos, type LinkItem, type Todo } from './home-sections';
import { SetupPanel } from './setup-panel';

/** Solicitudes ARCO pendientes que ya vencieron o vencen pronto; solo para el administrador. */
async function arcoAlert(timeZone: string) {
  const pending = await apiFetch<ArcoRequest[]>('/arco-requests?status=PENDING');
  const today = todayIn(timeZone);
  const tones = pending.map((request) => deadlineOf(request.dueOn, today).tone);
  return { overdue: tones.filter((tone) => tone === 'overdue').length, soon: tones.filter((tone) => tone === 'soon').length };
}

/** `25 min`, `1 h 05 min` */
const formatMinutes = (minutes: number) => (minutes < 60 ? `${minutes} min` : `${Math.floor(minutes / 60)} h ${String(minutes % 60).padStart(2, '0')} min`);

const plural = (count: number, one: string, many: string) => `${count.toLocaleString('es-MX')} ${count === 1 ? one : many}`;

const isOpen = ({ status }: Appointment) => status === 'PENDING' || status === 'CONFIRMED' || status === 'WAITING' || status === 'IN_PROGRESS';

/** A quién toca atender: quien está en consulta, si no quien espera, si no la siguiente cita. */
function nextToTreat(items: Appointment[]): Appointment | undefined {
  const pending = items.filter(({ encounter }) => encounter?.status !== 'SIGNED');
  return pending.find(({ status }) => status === 'IN_PROGRESS') ?? pending.find(({ status }) => status === 'WAITING') ?? pending[0];
}

/** La que sigue para la clínica: la próxima por llegar; si ya no falta ninguna, quien espera o está en consulta. */
function nextToArrive(items: Appointment[], now = Date.now()): Appointment | undefined {
  return items.find(({ status, startsAt }) => (status === 'PENDING' || status === 'CONFIRMED') && Date.parse(startsAt) >= now)
    ?? items.find(({ status }) => status === 'WAITING' || status === 'IN_PROGRESS') ?? items[items.length - 1];
}

/** Cuando no caben todas: primero las que siguen o ya llegaron; si sobra lugar, las últimas que pasaron de hora sin llegar. */
function aroundNow(open: Appointment[], now = Date.now()): Appointment[] {
  const isCurrent = ({ status, endsAt }: Appointment) => status === 'WAITING' || status === 'IN_PROGRESS' || Date.parse(endsAt) >= now;
  const current = open.filter(isCurrent).slice(0, TODAY_LIMIT);
  const room    = TODAY_LIMIT - current.length;
  const late    = room > 0 ? open.filter((item) => !isCurrent(item)).slice(-room) : [];
  return open.filter((item) => current.includes(item) || late.includes(item));
}

interface Action { href: string; label: string }

const AGENDAR   = { href: '/agenda/citas/nueva', label: 'Agendar cita' };
const REGISTRAR = { href: '/pacientes/nuevo', label: 'Registrar paciente' };

/** Lo que cada rol hace al empezar el día; la primera es la principal. Con la prueba terminada no se ofrece crear nada. */
const ACTIONS: Record<UserRoleName, Action[]> = {
  CLINIC_ADMIN: [AGENDAR, REGISTRAR],
  DOCTOR:       [AGENDAR, REGISTRAR],
  RECEPTIONIST: [AGENDAR, REGISTRAR],
  ASSISTANT:    [AGENDAR, REGISTRAR],
  NURSE:        [AGENDAR, REGISTRAR],
  ACCOUNTANT:   [],
};

/** Más citas que estas ya no se leen de un vistazo: el resto está en la agenda. */
const TODAY_LIMIT    = 6;
/** Días siguientes que se consultan, y cuántas de sus citas se adelantan cuando a hoy le quedan pocas. */
const UPCOMING_DAYS  = 7;
const UPCOMING_LIMIT = 4;
/** Cuentas, pacientes y pendientes que se listan. */
const LIST_LIMIT     = 5;
/** Tope de `GET /charges`: con tantas cuentas, la suma de la lista es solo una parte de lo que se debe. */
const CHARGES_LIMIT  = 200;
/** Con menos horas la gráfica no se lee como un día. */
const WORKDAY = { first: 9, last: 18 };
/** Días de la gráfica, con hoy. */
const CHART_DAYS = 30;

export default async function HomePage() {
  const { user, tenant } = await getMe();
  const { role } = user;
  const timeZone = tenant.timezone;
  const today = todayIn(timeZone);
  const monday = weekStart(today);
  const monthStart = `${today.slice(0, 7)}-01`;
  // Un solo periodo para las cifras y la gráfica: los últimos 30 días, o el mes completo si ya va en el 31
  const since = [shiftDate(today, 1 - CHART_DAYS), monthStart].sort()[0];
  const days  = Math.round((Date.parse(today) - Date.parse(since)) / 86_400_000) + 1;
  const lastDays = `Últimos ${days} días`;

  const usesAgenda = hasRole(role, AGENDA_ROLES);
  const usesCash   = hasRole(role, BILLING_WRITE_ROLES);
  // El médico ve lo suyo; un administrador que también consulta, la clínica completa
  const treats      = user.providerId !== null && hasRole(role, ENCOUNTER_WRITE_ROLES);
  const ownProvider = role === 'DOCTOR' ? user.providerId : null;
  /** Quien llama a los pacientes para confirmar */
  const confirms    = role === 'CLINIC_ADMIN' || role === 'RECEPTIONIST' || role === 'ASSISTANT';
  const period      = new URLSearchParams({ from: since, to: today });

  const [arco, appointments, drafts, studies, recent, income, activity, pending, cash, onboarding] = await Promise.all([
    hasRole(role, ARCO_ROLES) ? arcoAlert(timeZone) : null,
    usesAgenda
      ? apiFetch<Appointment[]>(`/appointments?${new URLSearchParams({ from: today, to: shiftDate(today, UPCOMING_DAYS), ...(ownProvider ? { providerId: ownProvider } : {}) })}`)
      : [],
    treats ? apiFetch<DraftEncounter[]>('/encounters/drafts') : [],
    treats ? apiFetch<PendingStudyOrder[]>('/study-orders/pending') : [],
    treats ? apiFetch<RecentPatient[]>('/encounters/recent-patients') : [],
    hasRole(role, INCOME_REPORT_ROLES) ? apiFetch<IncomeReport>(`/reports/income?${period}`) : null,
    hasRole(role, ACTIVITY_REPORT_ROLES) ? apiFetch<ActivityReport>(`/reports/activity?${period}`) : null,
    hasRole(role, BILLING_READ_ROLES) ? apiFetch<ChargeSummary[]>('/charges?status=pending') : null,
    usesCash ? apiFetch<CashOverview>('/cash-sessions') : null,
    hasRole(role, CLINIC_SETTINGS_ROLES) ? apiFetch<Onboarding>('/clinic/onboarding') : null,
  ]);
  // Clínica recién registrada: primero el asistente de configuración
  if (onboarding && !onboarding.completed) redirect(SETUP_PATH);

  /** `Hoy, 09:30` o `Vie 11, 09:30` */
  const when = (iso: string) => {
    const day = localDateOf(iso, timeZone);
    return `${day === today ? 'Hoy' : capitalize(formatShortDay(day))}, ${formatTime(iso, timeZone)}`;
  };
  const toItem = (item: Appointment): DayItem => ({
    id: item.id, patientId: item.patient.id, name: `${item.patient.firstName} ${item.patient.lastName}`, initials: initials(item.patient), phone: formatPhone(item.patient.phone),
    time: formatTime(item.startsAt, timeZone), when: when(item.startsAt), reason: item.reason, provider: doctorName(item.provider), status: item.status,
    action: encounterAction(item, user, today, timeZone),
  });

  // Las citas: lo que falta hoy y, si queda poco, lo de los días siguientes
  const ofToday   = appointments.filter((item) => localDateOf(item.startsAt, timeZone) === today);
  const todayOpen = ofToday.filter(isOpen);
  const later     = appointments.filter((item) => localDateOf(item.startsAt, timeZone) > today && isOpen(item));
  const shown     = todayOpen.length > TODAY_LIMIT ? aroundNow(todayOpen) : todayOpen;
  const upcoming  = shown.length < UPCOMING_LIMIT ? later.slice(0, UPCOMING_LIMIT) : [];
  const finished  = ofToday.filter(({ status }) => status === 'COMPLETED' || status === 'NO_SHOW').slice(-TODAY_LIMIT);
  const own       = treats ? nextToTreat(todayOpen.filter(({ provider }) => provider.id === user.providerId)) : undefined;
  const next      = own ?? (ownProvider ? later[0] : nextToArrive(todayOpen) ?? later[0]);
  // El nombre del médico solo ayuda si atiende más de uno
  const showProvider = new Set([...shown, ...finished, ...upcoming].map(({ provider }) => provider.id)).size > 1;

  // El total sale del reporte: la lista de pendientes viene recortada
  const owed      = income ? Number(income.receivable) : (pending ?? []).reduce((sum, { balance }) => sum + Number(balance), 0);
  const collected = (from: string, to = today) => (income?.series ?? []).reduce((sum, { period: day, amount }) => (day >= from && day <= to ? sum + Number(amount) : sum), 0);
  const shifts    = role === 'RECEPTIONIST' && cash
    ? await Promise.all(cash.branches.flatMap(({ session }) => (session ? [apiFetch<CashSessionDetail>(`/cash-sessions/${session.id}`)] : [])))
    : [];

  const figures = (): Figure[] => {
    const lastWeek    = shiftDate(today, -7);
    const weekday     = new Date(`${today}T12:00:00Z`).toLocaleDateString('es-MX', { weekday: 'long', timeZone: 'UTC' });
    const cutOff      = (pending?.length ?? 0) >= CHARGES_LIMIT;
    const collectedToday: Figure = { label: 'Cobrado hoy', value: formatShortPrice(collected(today)), hint: <Delta current={collected(today)} previous={collected(lastWeek, lastWeek)} against={`vs. ${weekday} pasado`} />, href: '/reportes' };
    const receivable: Figure = {
      label: 'Por cobrar', value: formatShortPrice(owed), href: '/cobros',
      hint: cutOff ? (income ? `${CHARGES_LIMIT} cuentas o más` : `De las ${CHARGES_LIMIT} más antiguas`) : pending?.length ? plural(pending.length, 'cuenta', 'cuentas') : 'Sin cuentas pendientes',
    };
    if (!usesAgenda) return [
      collectedToday,
      { label: 'Esta semana', value: formatShortPrice(collected(monday)), hint: 'Desde el lunes' },
      { label: 'Este mes', value: formatShortPrice(collected(monthStart)), hint: `Día ${Number(today.slice(8))} del mes` },
      receivable,
    ];

    const count   = (...statuses: Appointment['status'][]) => ofToday.filter(({ status }) => statuses.includes(status)).length;
    const absent  = count('NO_SHOW');
    const visits: Figure = {
      label: ownProvider ? 'Mis citas de hoy' : 'Citas de hoy', value: (ofToday.length - count('CANCELLED')).toLocaleString('es-MX'), href: '/agenda?vista=dia',
      hint: ofToday.length === 0 ? 'Agenda libre' : [plural(count('COMPLETED'), 'atendida', 'atendidas'), `${todayOpen.length.toLocaleString('es-MX')} por atender`, absent > 0 && `${absent} sin asistir`].filter(Boolean).join(', '),
    };
    if (activity) {
      const { COMPLETED, NO_SHOW } = activity.appointments;
      const ended = COMPLETED + NO_SHOW;
      return [visits, collectedToday, { label: 'Asistencia', value: ended > 0 ? `${Math.round((COMPLETED / ended) * 100)} %` : '—', hint: ended > 0 ? lastDays : 'Sin citas terminadas', href: '/reportes/actividad' }, receivable];
    }

    const waiting = ofToday.filter(({ status }) => status === 'WAITING');
    const longest = Math.max(0, ...waiting.map(({ arrivedAt }) => (arrivedAt ? Math.floor((Date.now() - Date.parse(arrivedAt)) / 60_000) : 0)));
    const inRoom: Figure = {
      label: 'En espera', value: waiting.length.toLocaleString('es-MX'),
      hint: waiting.length === 0 ? 'Nadie en la sala' : longest > 0 ? `${waiting.length === 1 ? 'Desde hace' : 'Hasta'} ${formatMinutes(longest)}` : 'Recién llegaron',
    };
    if (cash) return [visits, inRoom, shifts.length > 0
      ? { label: 'Cobrado', value: formatShortPrice(shifts.reduce((sum, { byMethod }) => sum + Object.values(byMethod).reduce((part, amount) => part + Number(amount), 0), 0)), hint: `Caja abierta ${when(shifts[0].openedAt).toLowerCase()}`, href: '/cobros/caja' }
      : { label: 'Caja', value: 'Cerrada', hint: 'Ábrela para cobrar', href: '/cobros/caja' }, receivable];

    const attending = ofToday.filter(({ status }) => status === 'IN_PROGRESS');
    const last      = todayOpen[todayOpen.length - 1];
    return [
      visits, inRoom,
      treats
        ? { label: 'Por firmar', value: drafts.length.toLocaleString('es-MX'), hint: drafts.length === 0 ? 'Todo firmado' : 'Consultas sin firma' }
        : { label: 'En consulta', value: attending.length.toLocaleString('es-MX'), hint: attending.length === 0 ? 'Nadie por ahora' : attending.length === 1 ? doctorName(attending[0].provider) : 'Con su médico' },
      { label: 'Última cita', value: last ? formatTime(last.startsAt, timeZone) : '—', hint: last ? `${last.patient.firstName} ${last.patient.lastName}` : 'No quedan citas hoy' },
    ];
  };

  // La gráfica: lo cobrado y las citas por día; quien no ve reportes, las citas de hoy por hora
  const byDay = <T extends { period: string }>(rows: T[], value: (row: T) => number) => rows.map((row) => {
    const now = row.period === today;
    return { label: now ? 'Hoy' : formatPeriod(row.period), when: now ? 'hoy, hasta ahora' : `el ${formatPeriod(row.period)}`, value: value(row), now };
  });
  const series: ChartSeries[] = [
    ...(income ? [{ title: lastDays, tab: 'Cobrado', kind: 'money' as const, byWeek: true, points: byDay(income.series, ({ amount }) => Number(amount)) }] : []),
    ...(activity ? [{ title: lastDays, tab: 'Citas', kind: 'appointments' as const, byWeek: true, points: byDay(activity.series, (row) => row.appointments).map((point) => (point.now ? { ...point, when: 'hoy' } : point)) }] : []),
  ];
  if (series.length === 0) {
    const hourOf = (iso: string) => Math.floor(minutesOfDay(iso, timeZone) / 60);
    const hours  = ofToday.filter(({ status }) => status !== 'CANCELLED').map(({ startsAt }) => hourOf(startsAt));
    const first  = Math.min(WORKDAY.first, ...hours), last = Math.max(WORKDAY.last, ...hours), current = hourOf(new Date().toISOString());
    series.push({
      title: ownProvider ? 'Mis citas de hoy por hora' : 'Citas de hoy por hora', tab: 'Citas', kind: 'appointments',
      points: Array.from({ length: last - first + 1 }, (_, index) => first + index).map((hour) => ({
        label: `${hour}:00`, when: hour === current ? 'en esta hora' : `a las ${hour}:00`, value: hours.filter((other) => other === hour).length, now: hour === current,
      })),
    });
  }

  // Lo que espera a que alguien haga algo, lo más urgente primero
  const toConfirm = appointments.filter(({ status, startsAt }) => status === 'PENDING' && Date.parse(startsAt) > Date.now());
  /** Uno solo se abre directo; varios se despliegan */
  const todo = (label: string, count: number, items: LinkItem[]): Todo => ({ label, value: count.toLocaleString('es-MX'), ...(count === 1 ? { href: items[0].href } : { items }) });
  const todos: Todo[] = [
    ...(arco && arco.overdue > 0 ? [{ label: arco.overdue === 1 ? 'Solicitud ARCO vencida' : 'Solicitudes ARCO vencidas', value: String(arco.overdue), href: '/solicitudes-arco', overdue: true }] : []),
    ...(arco && arco.soon > 0 ? [{ label: arco.soon === 1 ? 'Solicitud ARCO por vencer' : 'Solicitudes ARCO por vencer', value: String(arco.soon), href: '/solicitudes-arco' }] : []),
    ...(drafts.length > 0 ? [todo(drafts.length === 1 ? 'Consulta sin firmar' : 'Consultas sin firmar', drafts.length, drafts.map(({ id, startedAt, patient }) => (
      { id, href: `/consultas/${id}`, label: `${patient.firstName} ${patient.lastName}`, value: when(startedAt) }
    )))] : []),
    ...(confirms && toConfirm.length > 0 ? [todo(toConfirm.length === 1 ? 'Cita por confirmar' : 'Citas por confirmar', toConfirm.length, [...toConfirm.slice(0, LIST_LIMIT).map(({ id, startsAt, patient }) => (
      { id, href: `/agenda/citas/${id}`, label: `${patient.firstName} ${patient.lastName}`, note: formatPhone(patient.phone), value: when(startsAt) }
    )), ...(toConfirm.length > LIST_LIMIT ? [{ id: 'mas', href: '/agenda', label: 'Ver las demás en la agenda', value: '' }] : [])])] : []),
    ...(studies.length > 0 ? [{ label: 'Estudios pendientes', value: studies.length.toLocaleString('es-MX'), href: '/estudios' }] : []),
    // Recepción ya la ve entre sus cifras
    ...(role === 'RECEPTIONIST' ? [] : (cash?.branches ?? []).flatMap(({ name, session }) => (session
      ? [{ label: (cash?.branches.length ?? 0) > 1 ? `Caja abierta en ${name}` : 'Caja abierta', value: `desde ${localDateOf(session.openedAt, timeZone) === today ? formatTime(session.openedAt, timeZone) : when(session.openedAt).toLowerCase()}`, href: `/cobros/caja/${session.id}` }]
      : []))),
  ];

  const byMethod = PAYMENT_METHODS.map((method) => ({ method, amount: Number(income?.byMethod[method] ?? 0) }));
  const accounts = pending && (
    <HomeSection title="Cuentas por cobrar" link={usesCash && !tenant.readOnly ? { href: '/cobros/nuevo', label: 'Registrar pago' } : { href: '/cobros', label: 'Ver cobros' }}>
      {pending.length > 0
        ? <LinkList items={pending.slice(0, LIST_LIMIT).map(({ id, patient, concept, balance }) => ({ id, href: `/cobros/${id}`, label: `${patient.firstName} ${patient.lastName}`, note: concept, value: formatPrice(balance) }))} />
        : <p className="py-2 text-muted-foreground">No hay cuentas pendientes de pago.</p>}
    </HomeSection>
  );
  const patients = recent.length > 0 && (
    <HomeSection title="Expedientes recientes" link={{ href: '/pacientes', label: 'Ver pacientes' }}>
      <LinkList items={recent.map(({ id, firstName, lastName, lastSeenAt }) => ({ id, href: `/pacientes/${id}`, label: `${firstName} ${lastName}`, value: when(lastSeenAt) }))} />
    </HomeSection>
  );
  const beside = accounts || patients;

  const upcomingDays = [...new Set(upcoming.map((item) => localDateOf(item.startsAt, timeZone)))].map((day) => ({
    day: day === shiftDate(today, 1) ? 'Mañana' : capitalize(formatShortDay(day)), items: upcoming.filter((item) => localDateOf(item.startsAt, timeZone) === day).map(toItem),
  }));

  return (
    <DaySelection next={next && toItem(next)} items={[...shown, ...finished, ...upcoming].map(toItem)}>
      {/* A la derecha, quién sigue y lo pendiente; en pantallas angostas van antes que las cifras. En el celular, además,
          las citas del día suben: las columnas se deshacen (`contents`) y cada sección toma su lugar con `order` */}
      <div className="grid grid-cols-1 gap-x-8 gap-y-6.5 text-sm xl:grid-cols-[minmax(0,1fr)_16.5rem] xl:grid-rows-[auto_1fr]">
        <header className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
          <div>
            <h1 className="text-2xl font-semibold tracking-[-0.02em] text-balance wrap-anywhere">Hola, {user.firstName}</h1>
            <p className="text-muted-foreground">{capitalize(formatLongDate(today))}</p>
          </div>
          {!tenant.readOnly && ACTIONS[role].length > 0 && (
            <div className="flex flex-wrap gap-2 sm:flex-row-reverse">
              {ACTIONS[role].map(({ href, label }, index) => (
                <Button key={href} asChild variant={index === 0 ? 'default' : 'outline'}><Link href={href}>{index === 0 && <PlusIcon aria-hidden />}{label}</Link></Button>
              ))}
            </div>
          )}
        </header>

        {/* La línea va de borde a borde del panel: se mide contra él, no contra la columna */}
        <aside aria-label={usesAgenda ? 'Paciente y pendientes' : 'Formas de pago'}
          className="grid content-start gap-x-8 gap-y-6 max-sm:contents max-xl:border-b max-xl:pb-6.5 sm:grid-cols-2 xl:row-span-2 xl:grid-cols-1 xl:pl-6 xl:before:absolute xl:before:inset-y-0 xl:before:-z-10 xl:before:-ml-6 xl:before:border-l xl:before:border-border xl:before:content-['']">
          {usesAgenda ? (
            <>
              <NextPatient seesBackground={hasRole(role, MEDICAL_INFO_ROLES)} />
              <div className="border-t pt-5 max-sm:order-2 sm:max-xl:border-0 sm:max-xl:pt-0"><Todos items={todos} /></div>
            </>
          ) : (
            <section>
              <h2 className="font-semibold">Formas de pago</h2>
              <p className="mb-2 text-xs text-muted-foreground">{lastDays}</p>
              <dl className="divide-y rounded-xl bg-muted px-3 py-1">
                {byMethod.map(({ method, amount }) => (
                  <div key={method} className="flex items-baseline justify-between gap-3 py-2">
                    <dt className="text-muted-foreground">{PAYMENT_METHOD_LABELS[method]}</dt>
                    <dd className="tabular-nums">{formatPrice(amount)}</dd>
                  </div>
                ))}
              </dl>
            </section>
          )}
        </aside>

        <div className="flex min-w-0 flex-col gap-6.5 max-sm:contents">
          {onboarding && !tenant.readOnly && <div className="empty:hidden max-sm:order-3"><SetupPanel onboarding={onboarding} /></div>}
          <div className="max-sm:order-3"><Figures items={figures()} /></div>
          <div className="min-w-0 max-sm:order-3"><DayChart series={series} /></div>
          <div className={cn('max-sm:contents', beside && usesAgenda && 'grid grid-cols-1 gap-x-9 gap-y-6.5 md:grid-cols-[4fr_3fr]')}>
            {usesAgenda && (
              <div className="min-w-0 max-sm:order-1 max-sm:border-t max-sm:pt-5">
                <DayList today={shown.map(toItem)} more={todayOpen.length - shown.length} finished={finished.map(toItem)} upcoming={upcomingDays} hadToday={ofToday.length > 0} showProvider={showProvider} />
              </div>
            )}
            {beside && <div className="min-w-0 max-sm:order-4">{beside}</div>}
          </div>
        </div>
      </div>
      <AutoRefresh />
    </DaySelection>
  );
}
