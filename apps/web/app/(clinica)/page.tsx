import { BanknoteIcon, CalendarPlusIcon, ChartColumnIcon, ClockAlertIcon, FolderOpenIcon, UserPlusIcon, WalletIcon, type LucideIcon } from 'lucide-react';
import Link from 'next/link';
import { ACTIVITY_REPORT_ROLES, AGENDA_ROLES, ARCO_ROLES, BILLING_WRITE_ROLES, ENCOUNTER_WRITE_ROLES, hasRole, INCOME_REPORT_ROLES, ROLE_LABELS, type UserRoleName } from '@medicalos/types';
import { PageHeader } from '@/components/page-header';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { capitalize, formatLongDate, formatShortDay, formatTime, localDateOf, shiftDate, todayIn, weekStart, type Appointment } from '@/lib/agenda';
import { apiFetch } from '@/lib/api-client';
import { deadlineOf, type ArcoRequest } from '@/lib/arco';
import type { CashOverview, ChargeSummary } from '@/lib/billing';
import type { ActivityReport, DraftEncounter, IncomeReport, RecentPatient } from '@/lib/reports';
import { formatPrice } from '@/lib/services';
import { getMe } from '@/lib/session';
import { DayCard, IncomeCard, isOpen, LinkListCard, NextPatient, nextPatient, type RailItem } from './home-sections';
import { ReportTable } from './reportes/report-table';

/** Solicitudes ARCO pendientes que ya vencieron o vencen pronto; solo para el administrador. */
async function arcoAlert(timeZone: string) {
  const pending = await apiFetch<ArcoRequest[]>('/arco-requests?status=PENDING');
  const today = todayIn(timeZone);
  const tones = pending.map((request) => deadlineOf(request.dueOn, today).tone);
  return { overdue: tones.filter((tone) => tone === 'overdue').length, soon: tones.filter((tone) => tone === 'soon').length };
}

const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;

interface Action { href: string; label: string; icon: LucideIcon }

const AGENDAR     = { href: '/agenda/citas/nueva', label: 'Agendar cita', icon: CalendarPlusIcon };
const REGISTRAR   = { href: '/pacientes/nuevo', label: 'Registrar paciente', icon: UserPlusIcon };
const COBRAR      = { href: '/cobros/nuevo', label: 'Registrar pago', icon: BanknoteIcon };
const EXPEDIENTES = { href: '/pacientes', label: 'Expedientes', icon: FolderOpenIcon };

/** Días de la serie de ingresos: cubre siempre el mes y la semana en curso, y la API la da por día. */
const INCOME_DAYS    = 31;
/** Días siguientes y cuántas de sus citas se adelantan en "Próximas citas". */
const UPCOMING_DAYS  = 7;
const UPCOMING_LIMIT = 5;

/** Lo que hace cada rol al empezar el día; la primera es la principal. */
const ACTIONS: Record<UserRoleName, Action[]> = {
  CLINIC_ADMIN: [AGENDAR, REGISTRAR, COBRAR, EXPEDIENTES],
  DOCTOR:       [EXPEDIENTES, AGENDAR, REGISTRAR],
  RECEPTIONIST: [AGENDAR, REGISTRAR, COBRAR, EXPEDIENTES],
  ASSISTANT:    [AGENDAR, REGISTRAR, EXPEDIENTES],
  NURSE:        [EXPEDIENTES, AGENDAR, REGISTRAR],
  ACCOUNTANT:   [{ href: '/reportes', label: 'Ver reportes', icon: ChartColumnIcon }, { href: '/cobros', label: 'Ver cobros', icon: WalletIcon }],
};

export default async function HomePage() {
  const { user, tenant } = await getMe();
  const { role } = user;
  const timeZone = tenant.timezone;
  const today = todayIn(timeZone);
  const monthStart = `${today.slice(0, 7)}-01`;
  const usesAgenda = hasRole(role, AGENDA_ROLES);
  const usesCash   = hasRole(role, BILLING_WRITE_ROLES);
  // El médico ve lo suyo; un administrador que también consulta, la clínica completa
  const treats      = user.providerId !== null && hasRole(role, ENCOUNTER_WRITE_ROLES);
  const ownProvider = role === 'DOCTOR' ? user.providerId : null;

  const [arco, appointments, drafts, recent, income, activity, pending, cash] = await Promise.all([
    hasRole(role, ARCO_ROLES) ? arcoAlert(timeZone) : null,
    usesAgenda
      ? apiFetch<Appointment[]>(`/appointments?${new URLSearchParams({ from: today, to: shiftDate(today, UPCOMING_DAYS), ...(ownProvider ? { providerId: ownProvider } : {}) })}`)
      : [],
    treats ? apiFetch<DraftEncounter[]>('/encounters/drafts') : [],
    treats ? apiFetch<RecentPatient[]>('/encounters/recent-patients') : [],
    hasRole(role, INCOME_REPORT_ROLES)
      ? apiFetch<IncomeReport>(`/reports/income?${new URLSearchParams({ from: shiftDate(today, 1 - INCOME_DAYS), to: today })}`) : null,
    hasRole(role, ACTIVITY_REPORT_ROLES)
      ? apiFetch<ActivityReport>(`/reports/activity?${new URLSearchParams({ from: monthStart, to: today })}`) : null,
    role === 'RECEPTIONIST' ? apiFetch<ChargeSummary[]>('/charges?status=pending') : null,
    usesCash ? apiFetch<CashOverview>('/cash-sessions') : null,
  ]);

  const isToday  = (item: Appointment) => localDateOf(item.startsAt, timeZone) === today;
  const ofToday  = appointments.filter(isToday);
  const upcoming = appointments.filter((item) => !isToday(item) && isOpen(item)).slice(0, UPCOMING_LIMIT);
  const featured = treats ? nextPatient(ofToday.filter((item) => isOpen(item) && item.provider.id === user.providerId)) : undefined;
  const owed     = income ? Number(income.receivable) : pending?.reduce((sum, { balance }) => sum + Number(balance), 0);
  const openCash = cash?.branches.filter(({ session }) => session).length ?? 0;
  /** `Hoy, 09:30` o `Vie 11, 09:30` */
  const when = (iso: string) => {
    const day = localDateOf(iso, timeZone);
    return `${day === today ? 'Hoy' : capitalize(formatShortDay(day))}, ${formatTime(iso, timeZone)}`;
  };

  const clinicItems: RailItem[] = [
    ...(owed !== undefined ? [{ id: 'owed', href: '/cobros', label: 'Por cobrar', value: formatPrice(owed) }] : []),
    ...(cash ? [{
      id: 'cash', href: '/cobros/caja', label: 'Caja',
      value: cash.branches.length > 1 ? `${openCash} de ${cash.branches.length} abiertas` : openCash > 0 ? 'Abierta' : 'Cerrada',
    }] : []),
    ...(activity ? [{ id: 'new', href: '/reportes/actividad', label: 'Pacientes nuevos este mes', value: activity.newPatients }] : []),
  ];
  const incomeCard = income && <IncomeCard series={income.series} today={today} week={weekStart(today)} month={monthStart} />;
  const hasRail = drafts.length > 0 || recent.length > 0 || clinicItems.length > 0;

  return (
    <>
      <PageHeader
        title={`Hola, ${user.firstName}`}
        description={`${capitalize(formatLongDate(today))} · ${ROLE_LABELS[role]}`}
        // Con un paciente por atender, la acción principal es su consulta: estas quedan como secundarias
        actions={ACTIONS[role].map(({ href, label, icon: Icon }, index) => (
          <Button key={href} asChild variant={index === 0 && !featured ? 'default' : 'outline'}><Link href={href}><Icon aria-hidden strokeWidth={1.75} /> {label}</Link></Button>
        ))}
      />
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

      <div className={hasRail ? 'grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_20rem]' : undefined}>
        <div className="flex min-w-0 flex-col gap-4">
          {featured && <NextPatient item={featured} timeZone={timeZone} />}
          {usesAgenda ? (
            <DayCard today={today} timeZone={timeZone} ofToday={ofToday} upcoming={upcoming} featured={featured}
              showProvider={!ownProvider} startAs={treats ? user.providerId : null} />
          ) : incomeCard}
        </div>
        {hasRail && (
          <div className="flex min-w-0 flex-col gap-4">
            <LinkListCard title="Consultas por firmar" items={drafts.map(({ id, startedAt, patient }) => (
              { id, href: `/consultas/${id}`, label: `${patient.firstName} ${patient.lastName}`, value: when(startedAt) }
            ))} />
            <LinkListCard title="Expedientes recientes" items={recent.map(({ id, firstName, lastName, lastSeenAt }) => (
              { id, href: `/pacientes/${id}`, label: `${firstName} ${lastName}`, value: when(lastSeenAt) }
            ))} />
            {usesAgenda && incomeCard}
            <LinkListCard title={activity ? 'Clínica' : 'Cobros'} items={clinicItems} />
          </div>
        )}
      </div>

      {activity && (
        <Card className="mt-4">
          <CardHeader><CardTitle><h2>Citas del mes por profesional</h2></CardTitle></CardHeader>
          <CardContent>
            <ReportTable head={['Profesional', 'Citas', 'Completadas', 'Canceladas', 'No asistió']} empty="Aún no hay citas este mes."
              rows={activity.byProvider.map((row) => [`${row.name} · ${row.specialty}`, row.appointments, row.completed, row.cancelled, row.noShow])} />
          </CardContent>
        </Card>
      )}
    </>
  );
}
