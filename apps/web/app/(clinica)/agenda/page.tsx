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
import { activeBranches, placeLabel, usesPlaces, type Branch, type Room } from '@/lib/branches';
import { getMe } from '@/lib/session';
import { cn } from '@/lib/utils';
import { CalendarGrid, type CalendarColumn } from './calendar-grid';
import { UrlSelect } from './url-select';

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
/** Citas que se listan bajo el calendario antes de "Ver todas" */
const LIST_LIMIT = 50;
type View = 'dia' | 'semana' | 'consultorios';
const VIEW_LABELS: Record<View, string> = { dia: 'Día', semana: 'Semana', consultorios: 'Consultorios' };

/**
 * Calendario de recepción.
 * - Día: un médico o todos (una columna por médico).
 * - Semana: un médico, una columna por día (sábado y domingo solo si consulta o tiene citas).
 * - Consultorios: los consultorios de una sucursal en un día, con los médicos que consultan en cada uno.
 * Con varias sucursales se puede filtrar por una (`sucursal`); la vista por consultorio siempre es de una.
 */
export default async function CalendarPage(props: PageProps<'/agenda'>) {
  const params = await props.searchParams;
  const [me, providers, allBranches] = await Promise.all([
    getMe(), apiFetch<Provider[]>('/providers'), apiFetch<Branch[]>('/branches'),
  ]);
  const timeZone = me.tenant.timezone;

  if (providers.length === 0) return <NoProviders isAdmin={hasRole(me.user.role, PROVIDER_ADMIN_ROLES)} />;

  const branches   = activeBranches(allBranches);
  const showPlaces = usesPlaces(branches);
  const branch     = branches.length === 1 ? branches[0] : branches.find((item) => item.id === params.sucursal);
  // Sucursal de la vista por consultorio: la elegida, o la primera que tenga consultorios
  const roomBranch = branch ?? branches.find((item) => item.rooms.length > 0);
  const canRoomView = Boolean(roomBranch && roomBranch.rooms.length > 0);

  const today = todayIn(timeZone);
  const date  = typeof params.fecha === 'string' && DATE_PATTERN.test(params.fecha) ? params.fecha : today;
  const view: View = params.vista === 'semana' ? 'semana' : params.vista === 'consultorios' && canRoomView ? 'consultorios' : 'dia';
  const byRoom = view === 'consultorios';
  const filterBranch = byRoom ? roomBranch : branch;

  const own   = providers.find((provider) => provider.userId === me.user.id);
  const requested = providers.find((provider) => provider.id === params.medico);
  // Día: por omisión el propio médico; si quien entra no consulta (recepción), todos
  const showAll = byRoom || (view === 'dia' && (params.medico === 'todos' || (!requested && !own && providers.length > 1)));
  const provider = requested ?? own ?? providers[0];

  const days = view === 'semana'
    ? Array.from({ length: 7 }, (_, i) => shiftDate(weekStart(date), i))
    : [date];

  const range = new URLSearchParams({ from: days[0], to: days.at(-1)! });
  if (!showAll) range.set('providerId', provider.id);
  if (filterBranch) range.set('branchId', filterBranch.id);
  const [appointments, availabilities] = await Promise.all([
    apiFetch<Appointment[]>(`/appointments?${range}`),
    // Una sola consulta para todos los médicos y días, en el orden de `providers`
    apiFetch<Availability[]>(`/providers/availability?${range}`),
  ]);
  const nameOf = (providerId: string) => doctorName(providers.find((p) => p.id === providerId)!);

  const columns: CalendarColumn[] = byRoom
    ? roomColumns(allBranches.find((item) => item.id === roomBranch!.id)!.rooms, availabilities, appointments, nameOf, date === today)
    : availabilities.map((availability) => {
        const item = providers.find((p) => p.id === availability.providerId)!;
        return {
          key:          `${item.id}-${availability.date}`,
          title:        showAll ? doctorName(item) : capitalize(formatShortDay(availability.date)),
          subtitle:     showAll ? item.specialty : undefined,
          isToday:      availability.date === today && (view === 'semana' || !showAll),
          showNow:      availability.date === today,
          date:         availability.date,
          schedule:     availability.schedule,
          blocks:       availability.blocks,
          slots:        availability.slots.map((slot) => ({ ...slot, providerId: item.id, providerName: doctorName(item) })),
          appointments: appointments.filter((a) => a.provider.id === item.id && localDateOf(a.startsAt, timeZone) === availability.date),
        };
      }).filter((column, index) => {
        const used = column.schedule.length > 0 || column.appointments.length > 0;
        // Todos los médicos en una sucursal: solo los que consultan ahí ese día
        if (showAll && filterBranch && branches.length > 1) return used;
        // Fin de semana sin horario ni citas: no ocupa columna
        return view !== 'semana' || index < 5 || used;
      });

  const where = (appointment: Appointment) =>
    placeLabel(allBranches, { branchId: appointment.branch.id, roomId: appointment.room?.id ?? null });
  const describe = byRoom
    ? (appointment: Appointment) => doctorName(appointment.provider)
    : showPlaces ? where : undefined;

  const step = view === 'semana' ? 7 : 1;
  const href = (changes: Record<string, string>) => {
    const next = new URLSearchParams({
      vista: view, fecha: date, medico: showAll && !byRoom ? 'todos' : provider.id,
      ...(filterBranch && branches.length > 1 ? { sucursal: filterBranch.id } : {}),
      ...changes,
    });
    // En semana no hay "todos": se queda con el médico mostrado
    if (next.get('vista') === 'semana' && next.get('medico') === 'todos') next.set('medico', own?.id ?? providers[0].id);
    return `/agenda?${next}`;
  };
  const active = appointments.filter((a) => a.status !== 'CANCELLED').length;
  const listed = params.lista === 'todas' ? appointments : appointments.slice(0, LIST_LIMIT);
  const title  = view === 'semana'
    ? `Semana del ${formatLongDate(days[0]).replace(/^\w+, /, '')}`
    : formatLongDate(date);
  const scope = byRoom
    ? `consultorios de ${roomBranch!.name}`
    : `${showAll ? 'todos los médicos' : doctorName(provider)}${filterBranch && branches.length > 1 ? ` · ${filterBranch.name}` : ''}`;
  const newHref = `/agenda/citas/nueva?${new URLSearchParams({ ...(showAll ? {} : { medico: provider.id }), fecha: date })}`;
  const views: View[] = canRoomView ? ['dia', 'semana', 'consultorios'] : ['dia', 'semana'];

  return (
    <>
      <PageHeader
        title={capitalize(title)}
        description={`${active.toLocaleString('es-MX')} cita${active === 1 ? '' : 's'} · ${scope}`}
        actions={<Button asChild><Link href={newHref}><PlusIcon /> Agendar cita</Link></Button>}
      />

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <nav aria-label="Vista" className="inline-flex gap-1 text-sm">
          {views.map((option) => (
            <Link key={option} href={href({ vista: option })} aria-current={view === option ? 'page' : undefined}
              className={cn('rounded-lg px-4 py-1 text-muted-foreground transition-colors hover:text-foreground',
                view === option && 'bg-sidebar-accent font-medium text-foreground')}>
              {VIEW_LABELS[option]}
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
        <div className="flex w-full flex-col gap-2 sm:ml-auto sm:w-auto sm:flex-row">
          {branches.length > 1 && (
            <UrlSelect
              param="sucursal" label="Sucursal" value={filterBranch?.id ?? 'todas'}
              options={[
                ...(byRoom ? [] : [{ value: 'todas', label: 'Todas las sucursales' }]),
                ...branches.filter((item) => !byRoom || item.rooms.length > 0).map((item) => ({ value: item.id, label: item.name })),
              ]}
            />
          )}
          {!byRoom && (
            <UrlSelect
              param="medico" label="Médico" value={showAll ? 'todos' : provider.id}
              options={[
                ...(view === 'dia' && providers.length > 1 ? [{ value: 'todos', label: 'Todos los médicos' }] : []),
                ...providers.map((item) => ({ value: item.id, label: `${doctorName(item)} · ${item.specialty}` })),
              ]}
            />
          )}
        </div>
      </div>

      {columns.length === 0
        ? <Card><CardContent className="py-8 text-center text-sm text-muted-foreground">{byRoom ? 'Sin consultorios activos en esta sucursal.' : 'Ningún médico consulta en esta sucursal ese día.'}</CardContent></Card>
        : <CalendarGrid columns={columns} timeZone={timeZone} now={new Date()} describe={describe} />}

      <Card className="mt-4">
        <CardHeader><CardTitle>Citas {view === 'semana' ? 'de la semana' : 'del día'}</CardTitle></CardHeader>
        <CardContent>
          {appointments.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              Sin citas. Elige un espacio libre en el calendario para agendar.
            </p>
          ) : (
            <>
              <ul className="flex flex-col divide-y">
                {listed.map((appointment) => (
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
                      {showPlaces && <span className="text-muted-foreground">{where(appointment)}</span>}
                      <AppointmentStatusChip status={appointment.status} />
                    </Link>
                  </li>
                ))}
              </ul>
              {listed.length < appointments.length && (
                <Button asChild variant="outline" className="mt-3 w-full">
                  <Link href={href({ lista: 'todas' })} scroll={false}>Ver las {appointments.length.toLocaleString('es-MX')} citas</Link>
                </Button>
              )}
            </>
          )}
        </CardContent>
      </Card>
    </>
  );
}

/**
 * Una columna por consultorio de la sucursal: los turnos, espacios libres y bloqueos de cada médico
 * que consulta ahí ese día, y las citas agendadas en él. Los turnos sin consultorio van en una columna aparte.
 */
function roomColumns(
  branchRooms: Room[],
  availabilities: Availability[],
  appointments: Appointment[],
  nameOf: (providerId: string) => string,
  isToday: boolean,
): CalendarColumn[] {
  const column = (key: string, title: string, roomId: string | null): CalendarColumn => {
    const here = availabilities.filter((availability) => availability.schedule.some((window) => window.roomId === roomId));
    const providerIds = [...new Set([
      ...here.map((availability) => availability.providerId),
      ...appointments.filter((a) => (a.room?.id ?? null) === roomId).map((a) => a.provider.id),
    ])];
    return {
      key, title, isToday,
      showNow:      isToday,
      subtitle:     providerIds.length > 0 ? providerIds.map(nameOf).join(', ') : 'Libre',
      date:         availabilities[0]?.date ?? '',
      schedule:     here.flatMap((availability) => availability.schedule.filter((window) => window.roomId === roomId)),
      blocks:       here.flatMap((availability) => availability.blocks),
      slots:        here.flatMap((availability) => availability.slots
        .filter((slot) => slot.roomId === roomId)
        .map((slot) => ({ ...slot, providerId: availability.providerId, providerName: nameOf(availability.providerId) }))),
      appointments: appointments.filter((a) => (a.room?.id ?? null) === roomId),
      mixedProviders: true,
    };
  };
  // Consultorios activos, y los ya desactivados solo si tienen citas ese día
  const columns = branchRooms
    .filter((room) => room.isActive || appointments.some((a) => a.room?.id === room.id))
    .map((room) => column(room.id, room.name, room.id));
  const unassigned = column('sin-consultorio', 'Sin consultorio', null);
  if (unassigned.schedule.length > 0 || unassigned.appointments.length > 0) columns.push(unassigned);
  return columns;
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
