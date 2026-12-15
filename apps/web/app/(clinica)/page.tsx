import { ClockAlertIcon } from 'lucide-react';
import Link from 'next/link';
import { ACTIVITY_REPORT_ROLES, AGENDA_ROLES, ARCO_ROLES, BILLING_WRITE_ROLES, ENCOUNTER_WRITE_ROLES, hasRole, INCOME_REPORT_ROLES, ROLE_LABELS, type UserRoleName } from '@medicalos/types';
import { AppointmentStatusChip } from '@/components/appointment-status';
import { BarChart } from '@/components/bar-chart';
import { PageHeader } from '@/components/page-header';
import { Stat, StatGrid } from '@/components/stat';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { capitalize, doctorName, formatDateTime, formatLongDate, formatShortDay, formatTime, localDateOf, shiftDate, todayIn, weekStart, type Appointment } from '@/lib/agenda';
import { apiFetch } from '@/lib/api-client';
import { deadlineOf, type ArcoRequest } from '@/lib/arco';
import type { CashOverview, ChargeSummary } from '@/lib/billing';
import { formatPeriod, type ActivityReport, type DraftEncounter, type IncomeReport, type RecentPatient } from '@/lib/reports';
import { formatPrice } from '@/lib/services';
import { getMe } from '@/lib/session';
import { OpenEncounterButton } from './consultas/open-button';
import { ReportTable } from './reportes/report-table';

/** Solicitudes ARCO pendientes que ya vencieron o vencen pronto; solo para el administrador. */
async function arcoAlert(timeZone: string) {
  const pending = await apiFetch<ArcoRequest[]>('/arco-requests?status=PENDING');
  const today = todayIn(timeZone);
  const tones = pending.map((request) => deadlineOf(request.dueOn, today).tone);
  return { overdue: tones.filter((tone) => tone === 'overdue').length, soon: tones.filter((tone) => tone === 'soon').length };
}

const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;

const AGENDAR     = { href: '/agenda/citas/nueva', label: 'Agendar cita' };
const REGISTRAR   = { href: '/pacientes/nuevo', label: 'Registrar paciente' };
const COBRAR      = { href: '/cobros/nuevo', label: 'Registrar pago' };
const EXPEDIENTES = { href: '/pacientes', label: 'Consultar expedientes' };

/** Días de la serie de ingresos: cubre siempre el mes y la semana en curso, y la API la da por día. */
const INCOME_DAYS    = 31;
/** Días siguientes y cuántas de sus citas se adelantan en "Próximas citas". */
const UPCOMING_DAYS  = 7;
const UPCOMING_LIMIT = 5;

/** Lo que hace cada rol al empezar el día; la primera es la principal. */
const ACTIONS: Record<UserRoleName, { href: string; label: string }[]> = {
  CLINIC_ADMIN: [AGENDAR, REGISTRAR, COBRAR, EXPEDIENTES],
  DOCTOR:       [EXPEDIENTES, AGENDAR, REGISTRAR],
  RECEPTIONIST: [AGENDAR, REGISTRAR, COBRAR, EXPEDIENTES],
  ASSISTANT:    [AGENDAR, REGISTRAR, EXPEDIENTES],
  NURSE:        [EXPEDIENTES, AGENDAR, REGISTRAR],
  ACCOUNTANT:   [{ href: '/reportes', label: 'Ver reportes' }, { href: '/cobros', label: 'Ver cobros' }],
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

  const isToday   = (item: Appointment) => localDateOf(item.startsAt, timeZone) === today;
  const ofToday   = appointments.filter(isToday);
  const count     = (...statuses: Appointment['status'][]) => ofToday.filter(({ status }) => statuses.includes(status)).length;
  const isOpen    = ({ status }: Appointment) => status === 'PENDING' || status === 'CONFIRMED' || status === 'WAITING' || status === 'IN_PROGRESS';
  const open      = ofToday.filter(isOpen);
  const upcoming  = appointments.filter((item) => !isToday(item) && isOpen(item)).slice(0, UPCOMING_LIMIT);
  const finished  = ofToday.filter(({ status }) => status === 'COMPLETED' || status === 'NO_SHOW');
  const incomeSince = (from: string) => income?.series.reduce((sum, { period, amount }) => (period >= from ? sum + Number(amount) : sum), 0) ?? 0;
  const owed   = income ? Number(income.receivable) : pending?.reduce((sum, { balance }) => sum + Number(balance), 0);
  const openCash = cash?.branches.filter(({ session }) => session).length ?? 0;

  return (
    <>
      <PageHeader
        title={`Hola, ${user.firstName}`}
        description={`${capitalize(formatLongDate(today))} · ${ROLE_LABELS[role]}`}
        actions={ACTIONS[role].map(({ href, label }, index) => (
          <Button key={href} asChild variant={index === 0 ? 'default' : 'outline'}><Link href={href}>{label}</Link></Button>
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

      {usesAgenda && (
        <StatGrid>
          <Stat label={ownProvider ? 'Mis citas de hoy' : 'Citas de hoy'} value={ofToday.length - count('CANCELLED')} href="/agenda" />
          <Stat label="Pacientes pendientes" value={count('PENDING', 'CONFIRMED', 'WAITING')} hint={hints([
            [count('WAITING'), 'en espera'], [count('PENDING'), 'por confirmar'],
          ])} />
          <Stat label="Pacientes atendidos" value={count('COMPLETED')} hint={hints([
            [count('IN_PROGRESS'), 'en consulta'], [count('NO_SHOW'), 'no asistió'],
          ])} />
          <Stat label="Citas canceladas" value={count('CANCELLED')} />
        </StatGrid>
      )}
      {(income || owed !== undefined || cash || activity) && (
        <StatGrid>
          {income && (
            <>
              <Stat label="Ingresos de hoy" value={formatPrice(incomeSince(today))} href={`/reportes?from=${today}&to=${today}`} />
              <Stat label="Ingresos de la semana" value={formatPrice(incomeSince(weekStart(today)))} href={`/reportes?from=${weekStart(today)}&to=${today}`} />
              <Stat label="Ingresos del mes" value={formatPrice(incomeSince(monthStart))} href="/reportes" />
            </>
          )}
          {owed !== undefined && <Stat label="Por cobrar" value={formatPrice(owed)} href="/cobros" />}
          {cash && (
            <Stat label="Caja" href="/cobros/caja"
              value={cash.branches.length > 1 ? `${openCash} de ${cash.branches.length} abiertas` : openCash > 0 ? 'Abierta' : 'Cerrada'} />
          )}
          {activity && <Stat label="Pacientes nuevos" value={activity.newPatients} hint="Este mes" href="/reportes/actividad" />}
        </StatGrid>
      )}

      {usesAgenda && (
        <Card className="mb-4">
          <CardHeader><CardTitle>{ownProvider ? 'Mis próximas citas' : 'Próximas citas'}</CardTitle></CardHeader>
          <CardContent className="flex flex-col gap-4">
            <section>
              <h3 className="text-sm font-medium text-muted-foreground">Hoy</h3>
              {open.length > 0
                ? <AppointmentList items={open} timeZone={timeZone} showProvider={!ownProvider} startAs={treats ? user.providerId : null} />
                : <p className="py-2.5 text-sm">No quedan citas para hoy.</p>}
            </section>
            {upcoming.length > 0 && (
              <section>
                <h3 className="text-sm font-medium text-muted-foreground">Próximos días</h3>
                <AppointmentList items={upcoming} timeZone={timeZone} showDay showProvider={!ownProvider} />
              </section>
            )}
            {finished.length > 0 && (
              <details>
                <summary className="cursor-pointer text-sm text-muted-foreground">Terminadas hoy ({finished.length})</summary>
                <AppointmentList items={finished} timeZone={timeZone} showProvider={!ownProvider} />
              </details>
            )}
          </CardContent>
        </Card>
      )}

      {drafts.length > 0 && (
        <Card className="mb-4">
          <CardHeader><CardTitle>Consultas por firmar</CardTitle></CardHeader>
          <CardContent>
            <ul className="flex flex-col divide-y">
              {drafts.map(({ id, startedAt, patient }) => (
                <li key={id}>
                  <Link href={`/consultas/${id}`} className="flex flex-wrap justify-between gap-2 py-2.5 text-sm hover:bg-muted/50">
                    <span className="font-medium">{patient.firstName} {patient.lastName}</span>
                    <span className="text-muted-foreground tabular-nums">{formatDateTime(startedAt, timeZone)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}

      {recent.length > 0 && (
        <Card className="mb-4">
          <CardHeader><CardTitle>Expedientes recientes</CardTitle></CardHeader>
          <CardContent>
            <ul className="flex flex-col divide-y">
              {recent.map(({ id, firstName, lastName, lastSeenAt }) => (
                <li key={id}>
                  <Link href={`/pacientes/${id}`} className="flex flex-wrap justify-between gap-2 py-2.5 text-sm hover:bg-muted/50">
                    <span className="font-medium">{firstName} {lastName}</span>
                    <span className="text-muted-foreground tabular-nums">{formatDateTime(lastSeenAt, timeZone)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}

      {income && (
        <Card className="mb-4">
          <CardHeader><CardTitle>Ingresos de los últimos {INCOME_DAYS} días</CardTitle></CardHeader>
          <CardContent>
            <BarChart label={`Ingresos de los últimos ${INCOME_DAYS} días`} format={formatPrice}
              bars={income.series.map(({ period, amount }) => ({ label: formatPeriod(period), value: Number(amount) }))} />
          </CardContent>
        </Card>
      )}

      {activity && (
        <Card>
          <CardHeader><CardTitle>Citas del mes por profesional</CardTitle></CardHeader>
          <CardContent>
            <ReportTable head={['Profesional', 'Citas', 'Completadas', 'Canceladas', 'No asistió']} empty="Aún no hay citas este mes."
              rows={activity.byProvider.map((row) => [`${row.name} · ${row.specialty}`, row.appointments, row.completed, row.cancelled, row.noShow])} />
          </CardContent>
        </Card>
      )}
    </>
  );
}

/** `2 en espera · 1 por confirmar`, sin los ceros. */
function hints(parts: [number, string][]): string | undefined {
  return parts.filter(([count]) => count > 0).map(([count, text]) => `${count} ${text}`).join(' · ') || undefined;
}

interface AppointmentListProps {
  items:        Appointment[];
  timeZone:     string;
  showDay?:     boolean;
  showProvider: boolean;
  /** Profesional que puede iniciar sus consultas desde la lista */
  startAs?:     string | null;
}

function AppointmentList({ items, timeZone, showDay = false, showProvider, startAs = null }: AppointmentListProps) {
  return (
    <ul className="flex flex-col divide-y">
      {items.map((item) => (
        <li key={item.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 hover:bg-muted/50">
          <Link href={`/agenda/citas/${item.id}`} className="flex min-w-60 flex-1 flex-wrap items-center gap-x-4 gap-y-1 py-2.5 text-sm">
            <span className={showDay ? 'w-28 font-medium whitespace-nowrap tabular-nums' : 'w-12 font-medium tabular-nums'}>
              {showDay && `${capitalize(formatShortDay(localDateOf(item.startsAt, timeZone)))}, `}{formatTime(item.startsAt, timeZone)}
            </span>
            <span className="min-w-0 flex-1">
              {item.patient.firstName} {item.patient.lastName}
              {showProvider && <span className="block text-muted-foreground">{doctorName(item.provider)}</span>}
            </span>
            <AppointmentStatusChip status={item.status} />
          </Link>
          {startAs === item.provider.id && item.encounter?.status !== 'SIGNED' && (
            <div className="flex flex-wrap gap-2 pb-2.5 sm:py-1.5">
              <OpenEncounterButton target={{ appointmentId: item.id }} size="sm" variant="outline"
                label={item.status === 'IN_PROGRESS' ? 'Continuar consulta' : 'Iniciar consulta'} />
            </div>
          )}
        </li>
      ))}
    </ul>
  );
}
