import { ClockAlertIcon } from 'lucide-react';
import Link from 'next/link';
import { AGENDA_ROLES, ARCO_ROLES, BILLING_WRITE_ROLES, ENCOUNTER_WRITE_ROLES, hasRole, INCOME_REPORT_ROLES, ROLE_LABELS, type UserRoleName } from '@medicalos/types';
import { AppointmentStatusChip } from '@/components/appointment-status';
import { PageHeader } from '@/components/page-header';
import { Stat, StatGrid } from '@/components/stat';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { capitalize, doctorName, formatDateTime, formatLongDate, formatTime, todayIn, type Appointment } from '@/lib/agenda';
import { apiFetch } from '@/lib/api-client';
import { deadlineOf, type ArcoRequest } from '@/lib/arco';
import type { CashOverview, ChargeSummary } from '@/lib/billing';
import type { DraftEncounter, IncomeReport } from '@/lib/reports';
import { formatPrice } from '@/lib/services';
import { getMe } from '@/lib/session';

/** Solicitudes ARCO pendientes que ya vencieron o vencen pronto; solo para el administrador. */
async function arcoAlert(timeZone: string) {
  const pending = await apiFetch<ArcoRequest[]>('/arco-requests?status=PENDING');
  const today = todayIn(timeZone);
  const tones = pending.map((request) => deadlineOf(request.dueOn, today).tone);
  return { overdue: tones.filter((tone) => tone === 'overdue').length, soon: tones.filter((tone) => tone === 'soon').length };
}

const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;

/** Lo que hace cada rol al empezar el día; la primera es la principal. */
const ACTIONS: Record<UserRoleName, { href: string; label: string }[]> = {
  CLINIC_ADMIN: [{ href: '/agenda/citas/nueva', label: 'Agendar cita' }, { href: '/reportes', label: 'Ver reportes' }],
  DOCTOR:       [{ href: '/agenda', label: 'Ver agenda' }, { href: '/pacientes', label: 'Ver pacientes' }],
  RECEPTIONIST: [{ href: '/agenda/citas/nueva', label: 'Agendar cita' }, { href: '/pacientes/nuevo', label: 'Registrar paciente' }, { href: '/cobros/nuevo', label: 'Cobrar' }],
  ASSISTANT:    [{ href: '/agenda/citas/nueva', label: 'Agendar cita' }, { href: '/pacientes/nuevo', label: 'Registrar paciente' }],
  NURSE:        [{ href: '/agenda', label: 'Ver agenda' }, { href: '/pacientes', label: 'Ver pacientes' }],
  ACCOUNTANT:   [{ href: '/reportes', label: 'Ver reportes' }, { href: '/cobros', label: 'Ver cobros' }],
};

export default async function HomePage() {
  const { user, tenant } = await getMe();
  const { role } = user;
  const timeZone = tenant.timezone;
  const today = todayIn(timeZone);
  const usesAgenda = hasRole(role, AGENDA_ROLES);
  const usesCash   = hasRole(role, BILLING_WRITE_ROLES);
  // El médico ve lo suyo; un administrador que también consulta, la clínica completa
  const ownProvider = role === 'DOCTOR' ? user.providerId : null;

  const [arco, appointments, drafts, income, pending, cash] = await Promise.all([
    hasRole(role, ARCO_ROLES) ? arcoAlert(timeZone) : null,
    usesAgenda
      ? apiFetch<Appointment[]>(`/appointments?${new URLSearchParams({ from: today, to: today, ...(ownProvider ? { providerId: ownProvider } : {}) })}`)
      : [],
    user.providerId && hasRole(role, ENCOUNTER_WRITE_ROLES) ? apiFetch<DraftEncounter[]>('/encounters/drafts') : [],
    hasRole(role, INCOME_REPORT_ROLES)
      ? apiFetch<IncomeReport>(`/reports/income?${new URLSearchParams({ from: `${today.slice(0, 7)}-01`, to: today })}`) : null,
    role === 'RECEPTIONIST' ? apiFetch<ChargeSummary[]>('/charges?status=pending') : null,
    usesCash ? apiFetch<CashOverview>('/cash-sessions') : null,
  ]);

  const todays = appointments.filter(({ status }) => status !== 'CANCELLED');
  const count  = (status: Appointment['status']) => todays.filter((item) => item.status === status).length;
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

      {(usesAgenda || income || usesCash) && (
        <StatGrid>
          {usesAgenda && (
            <>
              <Stat label={ownProvider ? 'Mis citas de hoy' : 'Citas de hoy'} value={todays.length}
                hint={count('PENDING') > 0 ? `${count('PENDING')} por confirmar` : undefined} href="/agenda" />
              <Stat label="En espera" value={count('WAITING')} hint={count('IN_PROGRESS') > 0 ? `${count('IN_PROGRESS')} en consulta` : undefined} />
              <Stat label="Atendidas" value={count('COMPLETED')} hint={count('NO_SHOW') > 0 ? `${count('NO_SHOW')} no asistió` : undefined} />
            </>
          )}
          {income && (
            <>
              <Stat label="Ingresos de hoy" value={formatPrice(income.series.at(-1)?.amount ?? 0)} href="/reportes" />
              <Stat label="Ingresos del mes" value={formatPrice(income.total)} href="/reportes" />
            </>
          )}
          {owed !== undefined && <Stat label="Por cobrar" value={formatPrice(owed)} href="/cobros" />}
          {cash && (
            <Stat label="Caja" href="/cobros/caja"
              value={cash.branches.length > 1 ? `${openCash} de ${cash.branches.length} abiertas` : openCash > 0 ? 'Abierta' : 'Cerrada'} />
          )}
        </StatGrid>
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

      {usesAgenda && (
        <Card>
          <CardHeader><CardTitle>{ownProvider ? 'Mis citas de hoy' : 'Citas de hoy'}</CardTitle></CardHeader>
          <CardContent>
            {todays.length === 0 ? <p className="text-sm text-muted-foreground">No hay citas para hoy.</p> : (
              <ul className="flex flex-col divide-y">
                {todays.map((item) => (
                  <li key={item.id}>
                    <Link href={`/agenda/citas/${item.id}`} className="flex flex-wrap items-center gap-x-4 gap-y-1 py-2.5 text-sm hover:bg-muted/50">
                      <span className="w-12 font-medium tabular-nums">{formatTime(item.startsAt, timeZone)}</span>
                      <span className="min-w-0 flex-1">
                        {item.patient.firstName} {item.patient.lastName}
                        {!ownProvider && <span className="block text-muted-foreground">{doctorName(item.provider)}</span>}
                      </span>
                      <AppointmentStatusChip status={item.status} />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      )}
    </>
  );
}
