import { BanknoteIcon, CalendarDaysIcon, CalendarPlusIcon, ChartColumnIcon, ClockAlertIcon, FolderOpenIcon, UserPlusIcon, type LucideIcon } from 'lucide-react';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { ACTIVITY_REPORT_ROLES, AGENDA_ROLES, ARCO_ROLES, BILLING_READ_ROLES, BILLING_WRITE_ROLES, CLINIC_SETTINGS_ROLES, ENCOUNTER_WRITE_ROLES, hasRole, INCOME_REPORT_ROLES, PAYMENT_METHOD_LABELS, PAYMENT_METHODS, type UserRoleName } from '@medicalos/types';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { capitalize, doctorName, formatShortDay, formatTime, localDateOf, minutesOfDay, shiftDate, todayIn, weekStart, type Appointment } from '@/lib/agenda';
import { apiFetch } from '@/lib/api-client';
import { deadlineOf, type ArcoRequest } from '@/lib/arco';
import type { PendingStudyOrder } from '@/lib/documents';
import type { CashOverview, CashSessionDetail, ChargeSummary } from '@/lib/billing';
import { formatDate } from '@/lib/patients';
import { SETUP_PATH, type Onboarding } from '@/lib/onboarding';
import { formatPeriod, type ActivityReport, type DraftEncounter, type IncomeReport, type RecentPatient } from '@/lib/reports';
import { formatPrice } from '@/lib/services';
import { getMe } from '@/lib/session';
import { Delta } from '@/components/delta';
import { TrendLine } from '@/components/trend-line';
import { AutoRefresh } from './auto-refresh';
import {
  AgendaPanel, isOpen, LinkListPanel, NextPanel, nextPatient, nextToArrive, OverviewPanel, ReceivablePanel, TilesPanel, ToConfirmPanel, type Tile,
} from './home-sections';
import { PeriodSelect } from './period-select';
import { QuickMenu } from './quick-menu';
import { SetupPanel } from './setup-panel';
import { TrendPanel, type TrendView } from './trend-panel';

/** Solicitudes ARCO pendientes que ya vencieron o vencen pronto; solo para el administrador. */
async function arcoAlert(timeZone: string) {
  const pending = await apiFetch<ArcoRequest[]>('/arco-requests?status=PENDING');
  const today = todayIn(timeZone);
  const tones = pending.map((request) => deadlineOf(request.dueOn, today).tone);
  return { overdue: tones.filter((tone) => tone === 'overdue').length, soon: tones.filter((tone) => tone === 'soon').length };
}

/** Montos grandes sin centavos, para que quepan de un vistazo: `$3,444`, `$3.4 M` */
const formatShortPrice = (value: number) => (Math.abs(value) >= 1_000_000
  ? `$${(value / 1_000_000).toLocaleString('es-MX', { maximumFractionDigits: 1 })} M`
  : value.toLocaleString('es-MX', { style: 'currency', currency: 'MXN', maximumFractionDigits: 0 }));

/** Días entre dos fechas (`AAAA-MM-DD`). */
const daysBetween = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000);

/** Porcentaje de citas terminadas a las que el paciente sí llegó; `null` si no ha terminado ninguna. */
function attendance({ appointments: { COMPLETED, NO_SHOW } }: ActivityReport): number | null {
  return COMPLETED + NO_SHOW > 0 ? (COMPLETED / (COMPLETED + NO_SHOW)) * 100 : null;
}

/** `25 min`, `1 h 05 min` */
const formatMinutes = (minutes: number) => (minutes < 60 ? `${minutes} min` : `${Math.floor(minutes / 60)} h ${String(minutes % 60).padStart(2, '0')} min`);

const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;

interface Action { href: string; label: string; icon: LucideIcon }

const AGENDAR     = { href: '/agenda/citas/nueva', label: 'Agendar cita', icon: CalendarPlusIcon };
const REGISTRAR   = { href: '/pacientes/nuevo', label: 'Registrar paciente', icon: UserPlusIcon };
const COBRAR      = { href: '/cobros/nuevo', label: 'Registrar pago', icon: BanknoteIcon };
const EXPEDIENTES = { href: '/pacientes', label: 'Expedientes', icon: FolderOpenIcon };

/** Lo que registra algo nuevo: no se ofrece con la prueba terminada. */
const CREATES: Action[] = [AGENDAR, REGISTRAR, COBRAR];

/** Días siguientes y cuántas de sus citas se adelantan en "Próximas citas". */
const UPCOMING_DAYS  = 7;
const UPCOMING_LIMIT = 4;
/** Cuentas por cobrar y citas por confirmar que se listan. */
const LIST_LIMIT     = 4;
/** Tope de `GET /charges`: con tantas cuentas, la suma de la lista es solo una parte de lo que se debe. */
const CHARGES_LIMIT  = 200;
/** Con menos horas la gráfica no se lee como un día. */
const WORKDAY = { first: 9, last: 18 };

/** Periodos de la primera tarjeta (`?citas=`) y de las cifras (`?cifras=`); el primero es el de entrada. */
const DAY_PERIODS   = [{ value: 'hoy', label: 'Hoy' }, { value: 'manana', label: 'Mañana' }, { value: 'semana', label: 'Esta semana' }] as const;
const TREND_PERIODS = [{ value: 'hoy', label: 'Hoy' }, { value: 'semana', label: 'Esta semana' }, { value: 'mes', label: 'Este mes' }] as const;
const chosen = <T extends string>(options: readonly { value: T }[], value: unknown): T => options.find((option) => option.value === value)?.value ?? options[0].value;

/** Las dos columnas del inicio, en la proporción de la línea de diseño. */
const COLUMNS = 'grid grid-cols-1 gap-4 lg:grid-cols-[3fr_4fr] lg:gap-5';
const COLUMN  = 'flex min-w-0 flex-col gap-4 lg:gap-5';

const incomeBetween   = (from: string, to: string) => apiFetch<IncomeReport>(`/reports/income?${new URLSearchParams({ from, to })}`);
const activityBetween = (from: string, to: string) => apiFetch<ActivityReport>(`/reports/activity?${new URLSearchParams({ from, to })}`);

/** Lo que hace cada rol al empezar el día. Van en el menú "Nuevo"; si solo hay una, es el botón. */
const ACTIONS: Record<UserRoleName, Action[]> = {
  CLINIC_ADMIN: [AGENDAR, REGISTRAR, COBRAR, EXPEDIENTES],
  DOCTOR:       [EXPEDIENTES, AGENDAR, REGISTRAR],
  RECEPTIONIST: [AGENDAR, REGISTRAR, COBRAR, EXPEDIENTES],
  ASSISTANT:    [AGENDAR, REGISTRAR, EXPEDIENTES],
  NURSE:        [EXPEDIENTES, AGENDAR, REGISTRAR],
  ACCOUNTANT:   [{ href: '/reportes', label: 'Ver reportes', icon: ChartColumnIcon }],
};

export default async function HomePage(props: PageProps<'/'>) {
  const [params, { user, tenant }] = await Promise.all([props.searchParams, getMe()]);
  const dayPeriod   = chosen(DAY_PERIODS, params.citas);
  const trendPeriod = chosen(TREND_PERIODS, params.cifras);
  const { role } = user;
  const timeZone = tenant.timezone;
  const today = todayIn(timeZone);
  const monthStart = `${today.slice(0, 7)}-01`;
  const lastMonthEnd   = shiftDate(monthStart, -1);
  const lastMonthStart = `${lastMonthEnd.slice(0, 7)}-01`;
  const monday = weekStart(today);
  // Las cifras van de este día a hoy, contra los mismos días del periodo anterior
  const since = trendPeriod === 'hoy' ? today : trendPeriod === 'semana' ? monday : monthStart;
  const before = trendPeriod === 'mes'
    ? { from: lastMonthStart, to: [shiftDate(lastMonthStart, daysBetween(monthStart, today)), lastMonthEnd].sort()[0] }
    : { from: shiftDate(since, -7), to: shiftDate(today, -7) };
  const usesAgenda = hasRole(role, AGENDA_ROLES);
  const usesCash   = hasRole(role, BILLING_WRITE_ROLES);
  // El médico ve lo suyo; un administrador que también consulta, la clínica completa
  const treats      = user.providerId !== null && hasRole(role, ENCOUNTER_WRITE_ROLES);
  const ownProvider = role === 'DOCTOR' ? user.providerId : null;

  const seesIncome   = hasRole(role, INCOME_REPORT_ROLES);
  const seesActivity = hasRole(role, ACTIVITY_REPORT_ROLES);

  const [arco, appointments, drafts, studies, recent, income, lastIncome, activity, lastActivity, pending, cash, onboarding] = await Promise.all([
    hasRole(role, ARCO_ROLES) ? arcoAlert(timeZone) : null,
    usesAgenda
      ? apiFetch<Appointment[]>(`/appointments?${new URLSearchParams({ from: dayPeriod === 'semana' ? monday : today, to: shiftDate(today, UPCOMING_DAYS), ...(ownProvider ? { providerId: ownProvider } : {}) })}`)
      : [],
    treats ? apiFetch<DraftEncounter[]>('/encounters/drafts') : [],
    treats ? apiFetch<PendingStudyOrder[]>('/study-orders/pending') : [],
    treats ? apiFetch<RecentPatient[]>('/encounters/recent-patients') : [],
    seesIncome ? incomeBetween(monthStart, today) : null,
    seesIncome ? incomeBetween(lastMonthStart, lastMonthEnd) : null,
    seesActivity ? activityBetween(since, today) : null,
    seesActivity ? activityBetween(before.from, before.to) : null,
    hasRole(role, BILLING_READ_ROLES) ? apiFetch<ChargeSummary[]>('/charges?status=pending') : null,
    usesCash ? apiFetch<CashOverview>('/cash-sessions') : null,
    hasRole(role, CLINIC_SETTINGS_ROLES) ? apiFetch<Onboarding>('/clinic/onboarding') : null,
  ]);
  // Clínica recién registrada: primero el asistente de configuración
  if (onboarding && !onboarding.completed) redirect(SETUP_PATH);

  const isToday  = (item: Appointment) => localDateOf(item.startsAt, timeZone) === today;
  const ofToday  = appointments.filter(isToday);
  const upcoming = appointments.filter((item) => localDateOf(item.startsAt, timeZone) > today && isOpen(item)).slice(0, UPCOMING_LIMIT);
  const featured = treats ? nextPatient(ofToday.filter((item) => isOpen(item) && item.provider.id === user.providerId)) : undefined;
  // El total sale del reporte: la lista de pendientes viene recortada
  const owed     = income ? Number(income.receivable) : (pending ?? []).reduce((sum, { balance }) => sum + Number(balance), 0);
  /** `Hoy, 09:30` o `Vie 11, 09:30` */
  const when = (iso: string) => {
    const day = localDateOf(iso, timeZone);
    return `${day === today ? 'Hoy' : capitalize(formatShortDay(day))}, ${formatTime(iso, timeZone)}`;
  };

  const todayOpen = ofToday.filter(isOpen);
  const next      = featured ?? (treats && ownProvider ? upcoming[0] : nextToArrive(todayOpen) ?? upcoming[0]);
  const following = next ? appointments.filter((item) => isOpen(item) && isToday(item) === isToday(next) && item.id !== next.id && item.startsAt >= next.startsAt) : [];
  const toConfirm = appointments.filter(({ status, startsAt }) => status === 'PENDING' && Date.parse(startsAt) > Date.now());
  const confirms  = role === 'RECEPTIONIST' || role === 'ASSISTANT';

  // Primera tarjeta: las citas del periodo elegido
  const ofPeriod = dayPeriod === 'hoy' ? ofToday : appointments.filter(({ startsAt }) => {
    const day = localDateOf(startsAt, timeZone);
    return dayPeriod === 'manana' ? day === shiftDate(today, 1) : day >= monday && day <= shiftDate(monday, 6);
  });
  const count     = (...statuses: Appointment['status'][]) => ofPeriod.filter(({ status }) => statuses.includes(status)).length;
  const attended  = count('COMPLETED'), open = ofPeriod.filter(isOpen).length, cancelled = count('CANCELLED'), absent = count('NO_SHOW');
  const notes     = [cancelled > 0 && plural(cancelled, 'cancelada', 'canceladas'), absent > 0 && `${absent} sin asistir`].filter(Boolean).join(', ');

  // Segunda: tres cifras. Con reportes, contra el periodo anterior; sin ellos, lo que pasa en este momento
  const collected = (from: string, to: string) => [...(lastIncome?.series ?? []), ...(income?.series ?? [])]
    .reduce((sum, { period, amount }) => (period >= from && period <= to ? sum + Number(amount) : sum), 0);
  const against     = trendPeriod === 'hoy' ? `vs. ${new Date(`${today}T12:00:00Z`).toLocaleDateString('es-MX', { weekday: 'long', timeZone: 'UTC' })} pasado` : `vs. ${trendPeriod} ${trendPeriod === 'mes' ? 'pasado' : 'pasada'}`;
  const waiting     = ofToday.filter(({ status }) => status === 'WAITING');
  const longestWait = Math.max(0, ...waiting.map(({ arrivedAt }) => (arrivedAt ? Math.floor((Date.now() - Date.parse(arrivedAt)) / 60_000) : 0)));
  const attending   = ofToday.filter(({ status }) => status === 'IN_PROGRESS');
  const lastOfDay   = todayOpen[todayOpen.length - 1];
  const shifts      = role === 'RECEPTIONIST' && cash
    ? await Promise.all(cash.branches.flatMap(({ session }) => (session ? [apiFetch<CashSessionDetail>(`/cash-sessions/${session.id}`)] : [])))
    : [];
  const tiles = (): Tile[] => {
    if (activity && lastActivity) {
      const now = attendance(activity), previous = attendance(lastActivity);
      return [
        { label: 'Pacientes nuevos', value: activity.newPatients.toLocaleString('es-MX'), hint: <Delta current={activity.newPatients} previous={lastActivity.newPatients} against={against} /> },
        { label: 'Cobrado', value: formatShortPrice(collected(since, today)), hint: <Delta current={collected(since, today)} previous={collected(before.from, before.to)} against={against} />, href: '/reportes' },
        {
          label: 'Asistencia', value: now === null ? '—' : String(Math.round(now)), unit: now === null ? undefined : '%', href: '/reportes/actividad',
          hint: now === null ? 'Sin citas terminadas' : previous === null ? 'Sin datos previos' : <Delta current={now} previous={previous} against={against} unit="points" />,
        },
      ];
    }
    if (income) {
      const total = PAYMENT_METHODS.reduce((sum, method) => sum + Number(income.byMethod[method]), 0);
      return PAYMENT_METHODS.map((method) => ({
        label: PAYMENT_METHOD_LABELS[method], value: formatShortPrice(Number(income.byMethod[method])),
        hint: total > 0 ? `${Math.round((Number(income.byMethod[method]) / total) * 100)} % del mes` : 'Sin cobros este mes',
      }));
    }
    return [
      {
        label: 'En espera', value: waiting.length.toLocaleString('es-MX'),
        hint: waiting.length === 0 ? 'Nadie en la sala' : longestWait > 0 ? `${waiting.length === 1 ? 'Desde hace' : 'Hasta'} ${formatMinutes(longestWait)}` : 'Recién llegaron',
      },
      confirms
        ? { label: 'Por confirmar', value: toConfirm.length.toLocaleString('es-MX'), hint: `Próximos ${UPCOMING_DAYS} días` }
        : treats
          ? { label: 'Por firmar', value: drafts.length.toLocaleString('es-MX'), hint: drafts.length === 0 ? 'Todo firmado' : 'Consultas sin firma' }
          : { label: 'En consulta', value: attending.length.toLocaleString('es-MX'), hint: attending.length === 0 ? 'Nadie por ahora' : attending.length === 1 ? doctorName(attending[0].provider) : 'Con su médico' },
      cash
        ? {
          label: shifts.length > 0 ? 'Cobrado' : 'Caja', href: '/cobros/caja', hint: shifts.length > 0 ? `Caja abierta ${when(shifts[0].openedAt).toLowerCase()}` : 'Ábrela para cobrar',
          value: shifts.length > 0 ? formatShortPrice(shifts.reduce((sum, { byMethod }) => sum + Object.values(byMethod).reduce((part, amount) => part + Number(amount), 0), 0)) : 'Cerrada',
        }
        : { label: 'Última cita', value: lastOfDay ? formatTime(lastOfDay.startsAt, timeZone) : '—', hint: lastOfDay ? `${lastOfDay.patient.firstName} ${lastOfDay.patient.lastName}` : 'No quedan citas hoy' },
    ];
  };

  // Cuarta: las citas de hoy por hora y, con reportes, lo cobrado en el mes
  const views: TrendView[] = [];
  if (usesAgenda) {
    const hourOf = (iso: string) => Math.floor(minutesOfDay(iso, timeZone) / 60);
    const hours  = ofToday.filter(({ status }) => status !== 'CANCELLED').map(({ startsAt }) => hourOf(startsAt));
    const first  = hours.reduce((min, hour) => Math.min(min, hour), WORKDAY.first);
    const last   = hours.reduce((max, hour) => Math.max(max, hour), WORKDAY.last);
    const points = Array.from({ length: last - first + 1 }, (_, index) => ({ tick: `${first + index}:00`, value: hours.filter((hour) => hour === first + index).length }));
    const now    = hourOf(new Date().toISOString()) - first;
    // Fuera del horario no hay hora en curso: se señala la más ocupada
    const marker = points[now] ? now : points.reduce((top, { value }, index) => (value > points[top].value ? index : top), 0);
    const citas  = (value: number) => `${value.toLocaleString('es-MX')} ${value === 1 ? 'cita' : 'citas'}`;
    views.push({
      title: 'Citas por hora', label: 'Ver citas por hora', icon: <CalendarDaysIcon aria-hidden strokeWidth={1.75} />, link: { href: '/agenda', label: 'Abrir agenda' },
      chart: <TrendLine whole label="Citas de hoy por hora de inicio" points={points} marker={marker} format={citas}
        callout={{ strong: citas(points[marker].value), text: now === marker ? 'en esta hora' : `a las ${points[marker].tick}` }} />,
    });
  }
  if (income && lastIncome) {
    const toDate = (series: IncomeReport['series']) => series.reduce<number[]>((sums, { amount }) => [...sums, (sums[sums.length - 1] ?? 0) + Number(amount)], []);
    const totals = toDate(income.series), previous = toDate(lastIncome.series);
    const month  = totals[totals.length - 1] ?? 0;
    // El mes pasado a esta misma altura; si fue más corto, completo
    const sameDay = previous[Math.min(totals.length, previous.length) - 1] ?? 0;
    const change  = sameDay > 0 ? Math.round(((month - sameDay) / sameDay) * 100) : null;
    const points  = totals.map((value, index) => ({ tick: formatPeriod(income.series[index].period), value }));
    if (points.length > 0) views.push({
      title: 'Ingresos del mes', label: 'Ver ingresos del mes', icon: <BanknoteIcon aria-hidden strokeWidth={1.75} />, link: { href: '/reportes', label: 'Abrir reporte de ingresos' },
      chart: <TrendLine label="Ingresos acumulados del mes, por día" points={points} marker={points.length - 1} format={formatPrice}
        callout={change === null ? { strong: formatPrice(month), text: 'este mes' } : { strong: `${change < 0 ? '↓' : '↑'} ${Math.abs(change).toLocaleString('es-MX')} %`, text: 'vs. mes pasado' }} />,
    });
  }

  // Lo que acompaña a la lista de citas: lo más urgente primero, dos tarjetas como mucho
  const side = [
    drafts.length > 0 && <LinkListPanel key="drafts" title="Consultas por firmar" items={drafts.slice(0, LIST_LIMIT).map(({ id, startedAt, patient }) => (
      { id, href: `/consultas/${id}`, label: `${patient.firstName} ${patient.lastName}`, value: when(startedAt) }
    ))} />,
    studies.length > 0 && <LinkListPanel key="studies" title="Estudios pendientes" link={{ href: '/estudios', label: 'Ver todos los estudios pendientes' }} items={studies.slice(0, LIST_LIMIT).map(({ id, issuedAt, patient }) => (
      { id, href: `/documentos/${id}`, label: `${patient.firstName} ${patient.lastName}`, value: formatDate(localDateOf(issuedAt, timeZone)) }
    ))} />,
    confirms && <ToConfirmPanel key="confirm" when={when} items={toConfirm.slice(0, LIST_LIMIT)} />,
    pending && usesAgenda && <ReceivablePanel key="receivable" total={owed} partial={!income && pending.length >= CHARGES_LIMIT} charges={pending.slice(0, LIST_LIMIT)} />,
    recent.length > 0 && <LinkListPanel key="recent" title="Expedientes recientes" items={recent.map(({ id, firstName, lastName, lastSeenAt }) => (
      { id, href: `/pacientes/${id}`, label: `${firstName} ${lastName}`, value: when(lastSeenAt) }
    ))} />,
  ].filter(Boolean).slice(0, 2);

  const daysInMonth = daysBetween(lastMonthEnd, shiftDate(`${shiftDate(monthStart, 31).slice(0, 7)}-01`, -1));
  const elapsed     = Number(today.slice(8));

  return (
    <>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-2xl leading-tight font-medium tracking-[-0.035em] text-balance wrap-anywhere sm:text-[28px]">¡Hola de nuevo, {user.firstName}!</h1>
        <QuickMenu actions={ACTIONS[role].filter((action) => !tenant.readOnly || !CREATES.includes(action)).map(({ href, label, icon: Icon }) => ({ href, label, icon: <Icon aria-hidden strokeWidth={1.75} /> }))} />
      </div>
      {arco && (arco.overdue > 0 || arco.soon > 0) && (
        <Alert variant={arco.overdue > 0 ? 'destructive' : 'default'} className="mb-4">
          <ClockAlertIcon />
          <AlertTitle>Solicitudes ARCO por atender</AlertTitle>
          <AlertDescription>
            <p>
              {[
                arco.overdue > 0 && plural(arco.overdue, 'vencida', 'vencidas'),
                arco.soon > 0 && plural(arco.soon, 'por vencer', 'por vencer'),
              ].filter(Boolean).join(' y ')}
              . La ley da 20 días hábiles para responder al titular.
            </p>
            <Link href="/solicitudes-arco" className="font-medium underline">Ver solicitudes</Link>
          </AlertDescription>
        </Alert>
      )}
      {onboarding && !tenant.readOnly && <SetupPanel onboarding={onboarding} />}

      <div className={COLUMNS}>
        <div className={COLUMN}>
          {usesAgenda ? (
            <OverviewPanel title={ownProvider ? 'Mis citas' : 'Resumen'} aside={<PeriodSelect param="citas" label="Periodo de las citas" options={DAY_PERIODS} value={dayPeriod} />}
              value={(ofPeriod.length - cancelled).toLocaleString('es-MX')} label={<>{ofPeriod.length - cancelled === 1 ? 'Cita' : 'Citas'}{notes && <span className="text-xs"> · {notes}</span>}</>}
              done={{ value: attended.toLocaleString('es-MX'), label: 'Atendidas' }} left={{ value: open.toLocaleString('es-MX'), label: 'Pendientes' }} progress={{ done: attended, left: open }} />
          ) : (
            <OverviewPanel title="Ingresos del mes" value={formatShortPrice(collected(monthStart, today))} label={`Día ${elapsed} de ${daysInMonth}`}
              done={{ value: formatShortPrice(collected(today, today)), label: 'Hoy' }} left={{ value: formatShortPrice(collected(monday, today)), label: 'Esta semana' }} progress={{ done: elapsed, left: daysInMonth - elapsed }} />
          )}
          {usesAgenda
            ? <NextPanel item={next} following={following} when={when} showProvider={!ownProvider} canStart={treats && next !== undefined && next.provider.id === user.providerId && isToday(next)} />
            : pending && <ReceivablePanel total={owed} partial={false} charges={pending.slice(0, LIST_LIMIT)} />}
        </div>
        <div className={COLUMN}>
          <TilesPanel title={activity ? 'Indicadores' : income ? 'Formas de pago' : 'En este momento'} tiles={tiles()}
            aside={activity && <PeriodSelect param="cifras" label="Periodo de los indicadores" options={TREND_PERIODS} value={trendPeriod} />} />
          <TrendPanel views={views} className="flex-1" />
        </div>
      </div>

      {usesAgenda && (
        <div className={`mt-4 lg:mt-5 ${side.length > 0 ? `${COLUMNS} items-start` : ''}`}>
          <AgendaPanel today={today} timeZone={timeZone} ofToday={ofToday} upcoming={upcoming} featured={featured}
            showProvider={!ownProvider} startAs={treats ? user.providerId : null} />
          {/* En móvil va después de las citas; en escritorio, en la columna angosta de la izquierda */}
          {side.length > 0 && <div className={`${COLUMN} lg:order-first`}>{side}</div>}
        </div>
      )}
      <AutoRefresh />
    </>
  );
}
