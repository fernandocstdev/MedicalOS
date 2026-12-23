import { ChevronLeftIcon, ChevronRightIcon, PlusIcon } from 'lucide-react';
import Link from 'next/link';
import { hasRole, PROVIDER_ADMIN_ROLES } from '@medicalos/types';
import { calendarDateSchema } from '@medicalos/validations';
import { AppointmentStatusChip } from '@/components/appointment-status';
import { PageHeader } from '@/components/page-header';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  capitalize, doctorName, formatLongDate, formatMonth, formatShortDay, formatTime, formatWeek, localDateOf, monthDays, shiftDate, shiftMonth, todayIn, weekStart,
  type Appointment, type Availability, type DayCount, type Provider,
} from '@/lib/agenda';
import { apiFetch } from '@/lib/api-client';
import { activeBranches, placeLabel, usesPlaces, type Branch, type Room } from '@/lib/branches';
import { getMe } from '@/lib/session';
import { cn } from '@/lib/utils';
import { CalendarGrid, type CalendarColumn } from './calendar-grid';
import { MiniCalendar } from './mini-calendar';
import { MonthGrid } from './month-grid';
import { SelectedAppointment, SelectionProvider } from './selection';
import { UrlSelect } from './url-select';

const MONTH_PATTERN = /^\d{4}-(0[1-9]|1[0-2])$/;
/** Citas que se listan bajo el calendario antes de "Ver todas" */
const LIST_LIMIT = 50;
type View = 'dia' | 'semana' | 'mes' | 'consultorios';
const PERIOD_LABELS: Record<View, [previous: string, next: string]> = {
  dia: ['Día anterior', 'Día siguiente'], semana: ['Semana anterior', 'Semana siguiente'], mes: ['Mes anterior', 'Mes siguiente'], consultorios: ['Día anterior', 'Día siguiente'],
};
const VIEW_LABELS: Record<View, string> = { dia: 'Día', semana: 'Semana', mes: 'Mes', consultorios: 'Consultorios' };

/**
 * Calendario de recepción.
 * - Día: un médico o todos (una columna por médico).
 * - Semana: un médico, una columna por día (sábado y domingo solo si consulta o tiene citas).
 * - Mes: un médico o todos; cada día con sus primeras citas y cuántas son.
 * - Consultorios: los consultorios de una sucursal en un día, con los médicos que consultan en cada uno.
 * En escritorio, junto al día y la semana van un mes para saltar de fecha (`mes`) y el detalle de la cita elegida.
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
  const date  = calendarDateSchema.safeParse(params.fecha).data ?? today;
  const view: View = params.vista === 'semana' || params.vista === 'mes' ? params.vista : params.vista === 'consultorios' && canRoomView ? 'consultorios' : 'dia';
  const byRoom = view === 'consultorios';
  const filterBranch = byRoom ? roomBranch : branch;

  const own   = providers.find((provider) => provider.userId === me.user.id);
  const requested = providers.find((provider) => provider.id === params.medico);
  // Día y mes: por omisión el propio médico; si quien entra no consulta (recepción), todos
  const showAll = byRoom || (view !== 'semana' && (params.medico === 'todos' || (!requested && !own && providers.length > 1)));
  const provider = requested ?? own ?? providers[0];

  const days = view === 'semana'
    ? Array.from({ length: 7 }, (_, i) => shiftDate(weekStart(date), i))
    : view === 'mes' ? monthDays(date.slice(0, 7)) : [date];
  const miniMonth = typeof params.mes === 'string' && MONTH_PATTERN.test(params.mes) ? params.mes : date.slice(0, 7);

  const rangeOf = (range: string[]) => new URLSearchParams({
    from: range[0], to: range.at(-1)!,
    ...(showAll ? {} : { providerId: provider.id }),
    ...(filterBranch ? { branchId: filterBranch.id } : {}),
  });
  const [appointments, availabilities, dayCounts] = await Promise.all([
    apiFetch<Appointment[]>(`/appointments?${rangeOf(days)}`),
    // Una sola consulta para todos los médicos y días, en el orden de `providers`. El mes no dibuja horarios
    view === 'mes' ? [] : apiFetch<Availability[]>(`/providers/availability?${rangeOf(days)}`),
    view === 'mes' ? [] : apiFetch<DayCount[]>(`/appointments/days?${rangeOf(monthDays(miniMonth))}`),
  ]);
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
  const nameOf = (providerId: string) => doctorName(providers.find((p) => p.id === providerId)!);

  const columns: CalendarColumn[] = byRoom
    ? roomColumns(allBranches.find((item) => item.id === roomBranch!.id)!.rooms, availabilities, appointments, nameOf, date === today)
    : availabilities.map((availability) => {
        const item = providers.find((p) => p.id === availability.providerId)!;
        return {
          key:          `${item.id}-${availability.date}`,
          title:        showAll ? doctorName(item) : capitalize(formatShortDay(availability.date)),
          subtitle:     showAll ? item.specialty : undefined,
          day:          view === 'semana' ? { number: Number(availability.date.slice(8)), href: href({ vista: 'dia', fecha: availability.date }) } : undefined,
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

  const shift = (steps: number) => (view === 'mes' ? shiftMonth(date, steps) : shiftDate(date, steps * (view === 'semana' ? 7 : 1)));
  // El mes trae también los días vecinos que completan sus semanas
  const active = appointments.filter((a) => a.status !== 'CANCELLED' && (view !== 'mes' || localDateOf(a.startsAt, timeZone).startsWith(date.slice(0, 7)))).length;
  const now  = new Date();
  // La siguiente por atender: la primera que no ha terminado
  const next = appointments.find((a) => Date.parse(a.endsAt) > now.getTime() && !['CANCELLED', 'COMPLETED', 'NO_SHOW'].includes(a.status));
  const listed = params.lista === 'todas' ? appointments : appointments.slice(0, LIST_LIMIT);
  const title  = view === 'semana' ? formatWeek(days[0], days.at(-1)!) : view === 'mes' ? formatMonth(date.slice(0, 7)) : formatLongDate(date);
  const scope = byRoom
    ? `consultorios de ${roomBranch!.name}`
    : `${showAll ? 'todos los médicos' : doctorName(provider)}${filterBranch && branches.length > 1 ? ` · ${filterBranch.name}` : ''}`;
  const newHref = `/agenda/citas/nueva?${new URLSearchParams({ ...(showAll ? {} : { medico: provider.id }), fecha: date })}`;
  const views: View[] = canRoomView ? ['dia', 'semana', 'mes', 'consultorios'] : ['dia', 'semana', 'mes'];

  return (
    <SelectionProvider enabled={view !== 'mes'}>
      <PageHeader
        media={<DateTile date={date} month={view === 'mes'} />}
        title={capitalize(title)}
        description={`${active.toLocaleString('es-MX')} cita${active === 1 ? '' : 's'} · ${scope}`}
        actions={<Button asChild><Link href={newHref}><PlusIcon /> Agendar cita</Link></Button>}
      />

      <div className="overflow-hidden rounded-xl border bg-card">
        <div className="flex flex-wrap items-center gap-2 border-b p-3">
          <div className="inline-flex h-10 items-center divide-x rounded-lg border">
            <Button asChild variant="ghost" size="icon" aria-label={PERIOD_LABELS[view][0]} className="rounded-r-none">
              <Link href={href({ fecha: shift(-1) })} scroll={false}><ChevronLeftIcon /></Link>
            </Button>
            <Button asChild variant="ghost" className="rounded-none text-foreground">
              <Link href={href({ fecha: today })} scroll={false}>Hoy</Link>
            </Button>
            <Button asChild variant="ghost" size="icon" aria-label={PERIOD_LABELS[view][1]} className="rounded-l-none">
              <Link href={href({ fecha: shift(1) })} scroll={false}><ChevronRightIcon /></Link>
            </Button>
          </div>
          <nav aria-label="Vista" className="inline-flex h-10 items-center gap-0.5 rounded-lg bg-muted p-1 text-sm">
            {views.map((option) => (
              <Link key={option} href={href({ vista: option })} scroll={false} aria-current={view === option ? 'page' : undefined}
                className={cn('flex h-8 items-center rounded-md px-3 text-muted-foreground transition-colors duration-150 outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring',
                  view === option && 'bg-card font-medium text-foreground shadow-xs dark:bg-input')}>
                {VIEW_LABELS[option]}
              </Link>
            ))}
          </nav>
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
                  ...(view !== 'semana' && providers.length > 1 ? [{ value: 'todos', label: 'Todos los médicos' }] : []),
                  ...providers.map((item) => ({ value: item.id, label: `${doctorName(item)} · ${item.specialty}` })),
                ]}
              />
            )}
          </div>
        </div>

        {view === 'mes' ? (
          <MonthGrid month={date.slice(0, 7)} today={today} appointments={appointments} timeZone={timeZone} dayHref={(day) => href({ vista: 'dia', fecha: day })} />
        ) : (
          <div className="xl:grid xl:grid-cols-[17rem_minmax(0,1fr)]">
            <aside className="hidden max-h-[85svh] divide-y overflow-y-auto border-r xl:block">
              <MiniCalendar month={miniMonth} today={today} visible={days} selected={date} hrefOf={href}
                counts={new Map(dayCounts.map((item) => [item.date, item.count]))} />
              <SelectedAppointment appointments={appointments} nextId={next?.id} timeZone={timeZone} now={now.toISOString()} user={me.user} branches={showPlaces ? allBranches : null} />
            </aside>
            {columns.length === 0
              ? <p className="px-4 py-16 text-center text-sm text-muted-foreground">{byRoom ? 'Sin consultorios activos en esta sucursal.' : 'Ningún médico consulta en esta sucursal ese día.'}</p>
              : <CalendarGrid columns={columns} timeZone={timeZone} now={now} describe={describe} />}
          </div>
        )}
      </div>

      {view !== 'mes' && (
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
      )}
    </SelectionProvider>
  );
}

/** Hoja de calendario con la fecha que se ve; decorativa, el título ya la dice. */
function DateTile({ date, month }: { date: string; month: boolean }) {
  const short = new Date(`${date}T12:00:00Z`).toLocaleDateString('es-MX', { month: 'short', timeZone: 'UTC' }).replace('.', '');
  return (
    <div aria-hidden className="w-14 shrink-0 overflow-hidden rounded-lg border bg-card text-center max-sm:hidden">
      <div className="bg-foreground py-0.5 text-xs font-medium text-background">{month ? date.slice(0, 4) : capitalize(short)}</div>
      <div className={cn('leading-9 font-medium tracking-[-0.03em] tabular-nums', month ? 'text-lg' : 'text-[22px]')}>{month ? capitalize(short) : Number(date.slice(8))}</div>
    </div>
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
