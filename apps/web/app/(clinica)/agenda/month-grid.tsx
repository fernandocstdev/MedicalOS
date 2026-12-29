import Link from 'next/link';
import { APPOINTMENT_STATUS_LABELS } from '@medicalos/types';
import { APPOINTMENT_STATUS_STYLES } from '@/components/appointment-status';
import { STATUS_TONES } from '@/components/status-chip';
import { capitalize, doctorName, formatLongDate, formatTime, localDateOf, monthDays, WEEK_DAYS, type Appointment } from '@/lib/agenda';
import { cn } from '@/lib/utils';
import { AppointmentLink } from './appointment-sheet';

/** Citas que se leen en cada día; el resto se cuenta en "+N más". */
const PER_DAY = 3;

interface Props {
  month:        string;
  today:        string;
  appointments: Appointment[];
  timeZone:     string;
  /** Vista de día de una fecha */
  dayHref:      (date: string) => string;
}

/**
 * El mes completo: cada día lleva a su vista y muestra sus primeras citas, sin las canceladas.
 * En tablet se omite la hora; en móvil no caben los nombres y queda cuántas citas hay.
 */
export function MonthGrid({ month, today, appointments, timeZone, dayHref }: Props) {
  const byDay = new Map<string, Appointment[]>();
  for (const appointment of appointments) {
    if (appointment.status === 'CANCELLED') continue;
    const day = localDateOf(appointment.startsAt, timeZone);
    byDay.set(day, [...(byDay.get(day) ?? []), appointment]);
  }
  return (
    <div>
      <div aria-hidden className="grid grid-cols-7 text-center text-xs text-muted-foreground">
        {WEEK_DAYS.map((day) => <span key={day.label} className="py-2.5"><span className="md:hidden">{day.short}</span><span className="max-md:hidden">{day.label}</span></span>)}
      </div>
      <ol className="grid grid-cols-7">
        {monthDays(month).map((day) => {
          const list = byDay.get(day) ?? [];
          // Con una sola de más, se muestra en lugar de "+1 más"
          const shown = list.length === PER_DAY + 1 ? list : list.slice(0, PER_DAY);
          const outside = day.slice(0, 7) !== month;
          const total = `${list.length} cita${list.length === 1 ? '' : 's'}`;
          return (
            <li key={day} className="relative flex min-h-16 min-w-0 flex-col gap-1 border-t border-border/70 p-1 transition-colors duration-150 hover:bg-muted/50 md:min-h-32 md:py-1.5">
              <div className="flex items-center justify-between gap-1 max-md:flex-col">
                {/* El enlace del día cubre toda la celda; las citas van encima */}
                <Link href={dayHref(day)} aria-label={`${capitalize(formatLongDate(day))}, ${list.length > 0 ? total : 'sin citas'}`} aria-current={day === today ? 'date' : undefined}
                  className="outline-none after:absolute after:inset-0 focus-visible:after:ring-2 focus-visible:after:ring-ring focus-visible:after:ring-inset">
                  <span className={cn('flex size-7 items-center justify-center rounded-full text-sm tabular-nums', outside && 'text-subtle-foreground', day === today && 'bg-primary font-medium text-primary-foreground')}>
                    {Number(day.slice(8))}
                  </span>
                </Link>
                {list.length > 0 && (
                  <span aria-hidden className="text-xs text-muted-foreground tabular-nums max-md:rounded-md max-md:bg-secondary max-md:px-1.5 max-md:text-secondary-foreground md:pr-1">
                    {list.length}<span className="max-lg:hidden"> cita{list.length !== 1 && 's'}</span>
                  </span>
                )}
              </div>
              {shown.length > 0 && (
                <ul className="flex flex-col gap-0.5 max-md:hidden">
                  {shown.map((appointment) => {
                    const { icon: Icon, tone } = APPOINTMENT_STATUS_STYLES[appointment.status];
                    const name = `${appointment.patient.firstName} ${appointment.patient.lastName}`;
                    const time = formatTime(appointment.startsAt, timeZone);
                    const label = [name, time, APPOINTMENT_STATUS_LABELS[appointment.status], doctorName(appointment.provider)].join(' · ');
                    return (
                      <li key={appointment.id} className="relative z-10">
                        <AppointmentLink appointment={appointment} title={label} aria-label={label}
                          className={cn('flex h-6 items-center gap-1.5 rounded-md px-1.5 text-xs transition-[filter] duration-150 outline-none hover:brightness-[0.97] focus-visible:ring-2 focus-visible:ring-ring data-selected:ring-2 data-selected:ring-foreground dark:hover:brightness-125', STATUS_TONES[tone])}>
                          <Icon aria-hidden className="size-3.5 shrink-0" strokeWidth={2} />
                          <span className="shrink-0 tabular-nums max-lg:hidden">{time}</span>
                          <span className={cn('truncate', !outside && 'font-medium')}>{name}</span>
                        </AppointmentLink>
                      </li>
                    );
                  })}
                </ul>
              )}
              {shown.length < list.length && <span aria-hidden className="px-1.5 text-xs text-muted-foreground max-md:hidden">+{(list.length - shown.length).toLocaleString('es-MX')} más</span>}
            </li>
          );
        })}
      </ol>
    </div>
  );
}
