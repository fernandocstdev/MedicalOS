import { ChevronLeftIcon, ChevronRightIcon, PlusIcon } from 'lucide-react';
import Link from 'next/link';
import { hasRole, PROVIDER_ADMIN_ROLES } from '@medicalos/types';
import { AppointmentStatusChip } from '@/components/appointment-status';
import { PageHeader } from '@/components/page-header';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  capitalize, doctorName, formatLongDate, formatShortDay, formatTime, localDateOf, shiftDate, todayIn, weekStart,
  type Appointment, type Availability, type Provider,
} from '@/lib/agenda';
import { apiFetch } from '@/lib/api-client';
import { getMe } from '@/lib/session';
import { cn } from '@/lib/utils';
import { CalendarGrid, type CalendarColumn } from './calendar-grid';
import { ProviderPicker } from './provider-picker';

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
type View = 'dia' | 'semana';

/**
 * Calendario de recepción.
 * - Día: un médico o todos (una columna por médico).
 * - Semana: un médico, una columna por día (sábado y domingo solo si consulta o tiene citas).
 */
export default async function CalendarPage(props: PageProps<'/agenda'>) {
  const params = await props.searchParams;
  const [me, providers] = await Promise.all([getMe(), apiFetch<Provider[]>('/providers')]);
  const timeZone = me.tenant.timezone;

  if (providers.length === 0) return <NoProviders isAdmin={hasRole(me.user.role, PROVIDER_ADMIN_ROLES)} />;

  const today = todayIn(timeZone);
  const date  = typeof params.fecha === 'string' && DATE_PATTERN.test(params.fecha) ? params.fecha : today;
  const view: View = params.vista === 'semana' ? 'semana' : 'dia';
  const own   = providers.find((provider) => provider.userId === me.user.id);
  const requested = providers.find((provider) => provider.id === params.medico);
  // Día: por omisión el propio médico; si quien entra no consulta (recepción), todos
  const showAll = view === 'dia' && (params.medico === 'todos' || (!requested && !own && providers.length > 1));
  const provider = requested ?? own ?? providers[0];

  const days = view === 'semana'
    ? Array.from({ length: 7 }, (_, i) => shiftDate(weekStart(date), i))
    : [date];
  const shown = showAll ? providers : [provider];

  const range = new URLSearchParams({ from: days[0], to: days.at(-1)! });
  if (!showAll) range.set('providerId', provider.id);
  const [appointments, ...availabilities] = await Promise.all([
    apiFetch<Appointment[]>(`/appointments?${range}`),
    ...shown.flatMap((item) => days.map((day) =>
      apiFetch<Availability>(`/providers/${item.id}/availability?${new URLSearchParams({ date: day })}`))),
  ]);

  const columns: CalendarColumn[] = availabilities.map((availability) => {
    const item = providers.find((p) => p.id === availability.providerId)!;
    return {
      key:          `${item.id}-${availability.date}`,
      title:        showAll ? doctorName(item) : formatShortDay(availability.date),
      subtitle:     showAll ? item.specialty : undefined,
      isToday:      availability.date === today && (view === 'semana' || !showAll),
      providerId:   item.id,
      providerName: doctorName(item),
      availability,
      appointments: appointments.filter((a) => a.provider.id === item.id && localDateOf(a.startsAt, timeZone) === availability.date),
    };
  }).filter((column, index) => {
    // Fin de semana sin horario ni citas: no ocupa columna
    if (view !== 'semana' || index < 5) return true;
    return column.availability.schedule.length > 0 || column.appointments.length > 0;
  });

  const step = view === 'semana' ? 7 : 1;
  const href = (changes: Record<string, string>) => {
    const next = new URLSearchParams({ vista: view, fecha: date, medico: showAll ? 'todos' : provider.id, ...changes });
    // En semana no hay "todos": se queda con el médico mostrado
    if (next.get('vista') === 'semana' && next.get('medico') === 'todos') next.set('medico', own?.id ?? providers[0].id);
    return `/agenda?${next}`;
  };
  const active = appointments.filter((a) => a.status !== 'CANCELLED').length;
  const title  = view === 'semana'
    ? `Semana del ${formatLongDate(days[0]).replace(/^\w+, /, '')}`
    : formatLongDate(date);
  const newHref = `/agenda/citas/nueva?${new URLSearchParams({ ...(showAll ? {} : { medico: provider.id }), fecha: date })}`;

  return (
    <>
      <PageHeader
        title={capitalize(title)}
        description={`${active} cita${active === 1 ? '' : 's'}${showAll ? ' · todos los médicos' : ` · ${doctorName(provider)}`}`}
        actions={<Button asChild><Link href={newHref}><PlusIcon /> Agendar cita</Link></Button>}
      />

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <nav aria-label="Vista" className="inline-flex rounded-full bg-muted p-1 text-sm">
          {(['dia', 'semana'] as const).map((option) => (
            <Link key={option} href={href({ vista: option })} aria-current={view === option ? 'page' : undefined}
              className={cn('rounded-full px-4 py-1 text-muted-foreground transition-colors hover:text-foreground',
                view === option && 'bg-card font-medium text-foreground shadow-xs')}>
              {option === 'dia' ? 'Día' : 'Semana'}
            </Link>
          ))}
        </nav>
        <div className="flex items-center gap-1">
          <Button asChild variant="outline" size="icon" aria-label={view === 'semana' ? 'Semana anterior' : 'Día anterior'}>
            <Link href={href({ fecha: shiftDate(date, -step) })}><ChevronLeftIcon /></Link>
          </Button>
          <Button asChild variant="outline">
            <Link href={href({ fecha: today })}>Hoy</Link>
          </Button>
          <Button asChild variant="outline" size="icon" aria-label={view === 'semana' ? 'Semana siguiente' : 'Día siguiente'}>
            <Link href={href({ fecha: shiftDate(date, step) })}><ChevronRightIcon /></Link>
          </Button>
        </div>
        <div className="w-full sm:ml-auto sm:w-auto">
          <ProviderPicker
            providers={providers.map((item) => ({ id: item.id, name: `${doctorName(item)} · ${item.specialty}` }))}
            value={showAll ? 'todos' : provider.id}
            allowAll={view === 'dia' && providers.length > 1}
          />
        </div>
      </div>

      <CalendarGrid columns={columns} timeZone={timeZone} now={new Date()} />

      <Card className="mt-4">
        <CardHeader><CardTitle>Citas {view === 'semana' ? 'de la semana' : 'del día'}</CardTitle></CardHeader>
        <CardContent>
          {appointments.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              Sin citas. Elige un espacio libre en el calendario para agendar.
            </p>
          ) : (
            <ul className="flex flex-col divide-y">
              {appointments.map((appointment) => (
                <li key={appointment.id}>
                  <Link href={`/agenda/citas/${appointment.id}`}
                    className={cn('flex flex-wrap items-center gap-x-4 gap-y-1 py-2.5 text-sm hover:bg-muted/50',
                      appointment.status === 'CANCELLED' && 'text-muted-foreground')}>
                    <span className="w-28 shrink-0 tabular-nums">
                      {view === 'semana' && <span className="mr-1 text-muted-foreground">{formatShortDay(localDateOf(appointment.startsAt, timeZone))}</span>}
                      {formatTime(appointment.startsAt, timeZone)}
                    </span>
                    <span className="min-w-40 flex-1 font-medium">{appointment.patient.firstName} {appointment.patient.lastName}</span>
                    {showAll && <span className="text-muted-foreground">{doctorName(appointment.provider)}</span>}
                    <AppointmentStatusChip status={appointment.status} />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </>
  );
}

function NoProviders({ isAdmin }: { isAdmin: boolean }) {
  return (
    <>
      <PageHeader title="Agenda" />
      <Card>
        <CardContent className="flex flex-col items-center gap-3 py-8 text-center">
          <p className="text-muted-foreground">
            {isAdmin
              ? 'Para usar la agenda, primero registra a los médicos y su horario.'
              : 'Aún no hay médicos registrados. Pide a un administrador que los dé de alta.'}
          </p>
          {isAdmin && <Button asChild><Link href="/agenda/medicos/nuevo">Agregar médico</Link></Button>}
        </CardContent>
      </Card>
    </>
  );
}
