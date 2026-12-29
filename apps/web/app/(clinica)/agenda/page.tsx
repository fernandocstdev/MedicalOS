import { ChevronLeftIcon, ChevronRightIcon, PlusIcon, StethoscopeIcon } from 'lucide-react';
import Link from 'next/link';
import { hasRole, MEDICAL_INFO_ROLES, PROVIDER_ADMIN_ROLES } from '@medicalos/types';
import { calendarDateSchema } from '@medicalos/validations';
import { AppointmentStatusChip } from '@/components/appointment-status';
import { Button } from '@/components/ui/button';
import {
  capitalize, doctorName, formatDay, formatMonth, formatShortDay, formatTime, formatWeek, localDateOf, monthDays, shiftDate, shiftMonth, todayIn, weekStart,
  type Appointment, type Availability, type Provider,
} from '@/lib/agenda';
import { apiFetch } from '@/lib/api-client';
import { activeBranches, placeLabel, usesPlaces, type Branch, type Room } from '@/lib/branches';
import { getMe } from '@/lib/session';
import { cn } from '@/lib/utils';
import { AgendaProvider, AppointmentAside, AppointmentLink, DayScroll } from './appointment-panel';
import { CalendarGrid, type CalendarColumn } from './calendar-grid';
import { MonthGrid } from './month-grid';
import { UrlSelect } from './url-select';

/** `medicos` y `consultorios` son otros acomodos del día: una columna por médico o por consultorio. */
const VIEWS = ['dia', 'medicos', 'consultorios', 'semana', 'mes'] as const;
type View = (typeof VIEWS)[number];
const TABS = [
  { view: 'dia', label: 'Día', previous: 'Día anterior', next: 'Día siguiente' },
  { view: 'semana', label: 'Semana', previous: 'Semana anterior', next: 'Semana siguiente' },
  { view: 'mes', label: 'Mes', previous: 'Mes anterior', next: 'Mes siguiente' },
] as const;

/** La cita que se muestra al abrir: de hoy, quien espera, quien sigue o quien está en consulta; si no, la primera por atender. */
function initialAppointment(appointments: Appointment[], today: string, timeZone: string, now: number): Appointment | undefined {
  const active  = appointments.filter(({ status }) => status !== 'CANCELLED');
  const ofToday = active.filter(({ startsAt }) => localDateOf(startsAt, timeZone) === today);
  const isOpen  = ({ status, endsAt }: Appointment) => (status === 'PENDING' || status === 'CONFIRMED') && Date.parse(endsAt) > now;
  return ofToday.find(({ status }) => status === 'WAITING') ?? ofToday.find(isOpen) ?? ofToday.find(({ status }) => status === 'IN_PROGRESS')
    ?? active.find(isOpen) ?? ofToday.at(-1) ?? active[0];
}

/**
 * Agenda, de borde a borde del panel: encabezado, vista y, desde 1280 px, el detalle de la cita elegida a la derecha.
 * - Día (la inicial): la lista de citas de un médico o de todos, con la ficha para atender al lado.
 * - Semana: un médico, una columna por día (sábado y domingo solo si consulta o tiene citas).
 * - Mes: cuántas citas hay cada día.
 * Con varios médicos o consultorios, el día también se puede ver por columnas.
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
  const asked = VIEWS.find((option) => option === params.vista) ?? 'dia';
  const view: View = asked === 'consultorios' && !canRoomView ? 'dia' : asked;
  const byRoom = view === 'consultorios';
  const isDay  = view !== 'semana' && view !== 'mes';
  const filterBranch = byRoom ? roomBranch : branch;

  const own   = providers.find((provider) => provider.userId === me.user.id);
  const requested = providers.find((provider) => provider.id === params.medico);
  // Día y mes: por omisión el propio médico; si quien entra no consulta (recepción), todos
  const showAll = byRoom || view === 'medicos' || (view !== 'semana' && (params.medico === 'todos' || (!requested && !own && providers.length > 1)));
  const provider = requested ?? own ?? providers[0];

  const days = view === 'semana'
    ? Array.from({ length: 7 }, (_, i) => shiftDate(weekStart(date), i))
    : view === 'mes' ? monthDays(date.slice(0, 7)) : [date];

  const rangeOf = (range: string[]) => new URLSearchParams({
    from: range[0], to: range.at(-1)!,
    ...(showAll ? {} : { providerId: provider.id }),
    ...(filterBranch ? { branchId: filterBranch.id } : {}),
  });
  const [appointments, availabilities] = await Promise.all([
    apiFetch<Appointment[]>(`/appointments?${rangeOf(days)}`),
    // Una sola consulta para todos los médicos y días, en el orden de `providers`. La lista y el mes no dibujan horarios
    view === 'mes' || view === 'dia' ? [] : apiFetch<Availability[]>(`/providers/availability?${rangeOf(days)}`),
  ]);
  const href = (changes: Record<string, string>) => `/agenda?${new URLSearchParams({
    vista: view, fecha: date,
    // Solo el médico que se eligió: cada vista tiene el suyo por omisión
    ...(requested || params.medico === 'todos' ? { medico: requested?.id ?? 'todos' } : {}),
    ...(filterBranch && branches.length > 1 ? { sucursal: filterBranch.id } : {}),
    ...changes,
  })}`;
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
  const now   = new Date();
  const dates = columns.map((column) => column.date);
  const title = view === 'semana' ? formatWeek(dates[0], dates.at(-1)!) : view === 'mes' ? formatMonth(date.slice(0, 7)) : formatDay(date);
  const tab   = TABS.find((option) => option.view === view) ?? TABS[0];
  const newHref = `/agenda/citas/nueva?${new URLSearchParams({ ...(showAll ? {} : { medico: provider.id }), fecha: date })}`;
  const layouts = [
    { value: 'dia', label: 'Lista' },
    ...(providers.length > 1 ? [{ value: 'medicos', label: 'Por médico' }] : []),
    ...(canRoomView ? [{ value: 'consultorios', label: 'Por consultorio' }] : []),
  ];
  const picksLayout   = isDay && layouts.length > 1;
  const picksProvider = !byRoom && view !== 'medicos' && providers.length > 1;
  const hasFilters    = picksLayout || picksProvider || branches.length > 1;

  return (
    <AgendaProvider
      value={{ timeZone, now: now.toISOString(), user: { role: me.user.role, providerId: me.user.providerId }, seesHistory: hasRole(me.user.role, MEDICAL_INFO_ROLES), branches: showPlaces ? allBranches : null }}
      appointments={appointments} initial={initialAppointment(appointments, today, timeZone, now.getTime())?.id}
    >
      {/* Se sale del relleno del panel (clinic-shell.tsx). En escritorio mide lo que la ventana y cada zona se desplaza por dentro */}
      <div className={cn('-mx-4 -mt-5 -mb-8 grid min-w-0 grid-cols-1 overflow-clip rounded-t-2xl text-sm sm:-mx-6 md:-mx-8 md:-my-7 md:rounded-2xl xl:h-[calc(100svh-1.25rem)] xl:min-h-120',
        view === 'dia' ? 'xl:grid-cols-[minmax(min(45rem,60%),6fr)_minmax(0,5fr)]' : 'xl:grid-cols-[minmax(0,1fr)_18rem]')}>
        <section aria-label="Calendario" className="flex min-h-0 min-w-0 flex-col">
          <header className="flex flex-wrap items-center justify-between gap-x-3 gap-y-3 border-b px-4 py-4 sm:px-5">
            <div className="flex items-center gap-1">
              <h1 className="mr-2 text-lg font-semibold tracking-[-0.01em]">{capitalize(title)}</h1>
              <Button asChild variant="ghost" size="icon" className="text-foreground" aria-label={tab.previous}>
                <Link href={href({ fecha: shift(-1) })} scroll={false}><ChevronLeftIcon /></Link>
              </Button>
              <Button asChild variant="ghost" size="icon" className="text-foreground" aria-label={tab.next}>
                <Link href={href({ fecha: shift(1) })} scroll={false}><ChevronRightIcon /></Link>
              </Button>
              {!(view === 'mes' ? today.startsWith(date.slice(0, 7)) : days.includes(today)) && (
                <Button asChild variant="ghost" className="px-2.5 text-foreground"><Link href={href({ fecha: today })} scroll={false}>Hoy</Link></Button>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {!hasFilters && <Button asChild variant="ghost" size="icon" aria-label="Médicos" title="Médicos"><Link href="/agenda/medicos"><StethoscopeIcon strokeWidth={1.75} /></Link></Button>}
              <nav aria-label="Vista" className="flex gap-0.5 rounded-lg bg-secondary p-0.5">
                {TABS.map((option) => (
                  <Link key={option.view} href={href({ vista: option.view })} scroll={false} aria-current={tab === option ? 'page' : undefined}
                    className={cn('flex h-7 items-center rounded-md px-2.5 font-medium sm:px-3 transition-colors duration-150 outline-none focus-visible:ring-2 focus-visible:ring-ring pointer-coarse:h-9',
                      tab === option ? 'bg-card shadow-xs dark:bg-input' : 'text-muted-foreground hover:text-foreground')}>
                    {option.label}
                  </Link>
                ))}
              </nav>
              <Button asChild><Link href={newHref}><PlusIcon /> Agendar cita</Link></Button>
            </div>
          </header>

          {hasFilters && (
            <div className="grid grid-cols-2 gap-2 border-b px-4 py-2 sm:flex sm:flex-wrap sm:items-center sm:px-5">
              {picksProvider && (
                <UrlSelect
                  param="medico" label="Médico" value={showAll ? 'todos' : provider.id}
                  options={[
                    ...(view !== 'semana' ? [{ value: 'todos', label: 'Todos los médicos' }] : []),
                    ...providers.map((item) => ({ value: item.id, label: `${doctorName(item)} · ${item.specialty}` })),
                  ]}
                />
              )}
              {branches.length > 1 && (
                <UrlSelect
                  param="sucursal" label="Sucursal" value={filterBranch?.id ?? 'todas'}
                  options={[
                    ...(byRoom ? [] : [{ value: 'todas', label: 'Todas las sucursales' }]),
                    ...branches.filter((item) => !byRoom || item.rooms.length > 0).map((item) => ({ value: item.id, label: item.name })),
                  ]}
                />
              )}
              {picksLayout && <UrlSelect param="vista" label="Acomodo del día" value={view} options={layouts} />}
              <Button asChild variant="ghost" className="max-sm:justify-self-start sm:ml-auto"><Link href="/agenda/medicos"><StethoscopeIcon strokeWidth={1.75} />Médicos</Link></Button>
            </div>
          )}

          {view === 'mes' ? (
            <MonthGrid month={date.slice(0, 7)} today={today} appointments={appointments} timeZone={timeZone} dayHref={(day) => href({ vista: 'dia', fecha: day })} />
          ) : view === 'dia' ? (
            appointments.length === 0 ? <p className="px-5 py-8 text-muted-foreground">No hay citas este día.</p> : (
              <DayScroll key={date}>
                <ul className="flex flex-col gap-0.5">
                  {appointments.map((appointment) => (
                    <li key={appointment.id}>
                      <AppointmentLink appointment={appointment}
                        className={cn('flex gap-3 rounded-xl px-2.5 py-2 transition-colors duration-150 outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring xl:data-selected:bg-secondary',
                          appointment.status === 'CANCELLED' && 'text-muted-foreground')}>
                        <span className="w-10 shrink-0 text-muted-foreground tabular-nums">{formatTime(appointment.startsAt, timeZone)}</span>
                        <span className="min-w-0 flex-1">
                          <span className="line-clamp-2 font-medium wrap-anywhere">{appointment.patient.firstName} {appointment.patient.lastName}</span>
                          <span className="flex text-xs text-muted-foreground">
                            <span className="truncate">{appointment.reason ?? 'Sin motivo registrado'}</span>
                            {/* El médico siempre se lee, aunque el motivo sea largo */}
                            {showAll && providers.length > 1 && <span className="max-w-1/2 shrink-0 truncate whitespace-pre"> · {doctorName(appointment.provider)}</span>}
                          </span>
                        </span>
                        <AppointmentStatusChip status={appointment.status} className="self-start" />
                      </AppointmentLink>
                    </li>
                  ))}
                </ul>
              </DayScroll>
            )
          ) : columns.length === 0 ? (
            <p className="px-5 py-8 text-muted-foreground">{byRoom ? 'Sin consultorios activos en esta sucursal.' : 'Ningún médico consulta en esta sucursal ese día.'}</p>
          ) : <CalendarGrid columns={columns} timeZone={timeZone} now={now} describe={describe} />}
        </section>
        <AppointmentAside full={view === 'dia'} />
      </div>
    </AgendaProvider>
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
      <h1 className="text-lg font-semibold tracking-[-0.01em]">Agenda</h1>
      <p className="mt-1 mb-4 text-sm text-muted-foreground">
        {isAdmin
          ? 'Para usar la agenda, primero registra a los médicos y su horario.'
          : 'Aún no hay médicos registrados. Pide a un administrador que los dé de alta.'}
      </p>
      {isAdmin && <Button asChild><Link href="/agenda/medicos/nuevo">Agregar médico</Link></Button>}
    </>
  );
}
