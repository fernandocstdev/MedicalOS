import { PlusIcon } from 'lucide-react';
import Link from 'next/link';
import { APPOINTMENT_STATUS_LABELS } from '@medicalos/types';
import { APPOINTMENT_STATUS_STYLES, AppointmentStatusChip } from '@/components/appointment-status';
import { formatTime, minutesOf, minutesOfDay, type Appointment, type ScheduleBlock } from '@/lib/agenda';
import { cn } from '@/lib/utils';

/** Espacio libre con el médico que lo ofrece (en la vista por consultorio, una columna mezcla médicos). */
export interface CalendarSlot {
  startsAt:     string;
  endsAt:       string;
  providerId:   string;
  providerName: string;
}

export interface CalendarColumn {
  key:          string;
  title:        string;
  subtitle?:    string;
  isToday:      boolean;
  /** Fecha local `AAAA-MM-DD` de la columna */
  date:         string;
  /** Turnos (fondo blanco); fuera de ellos, gris */
  schedule:     { startTime: string; endTime: string }[];
  blocks:       ScheduleBlock[];
  slots:        CalendarSlot[];
  appointments: Appointment[];
  /** Varios médicos en la columna: los espacios libres dicen de quién son */
  mixedProviders?: boolean;
}

interface Props {
  columns:  CalendarColumn[];
  timeZone: string;
  now:      Date;
  /** Segunda línea de cada cita (consultorio, o médico en la vista por consultorio) */
  describe?: (appointment: Appointment) => string | undefined;
}

/** Alto de un minuto en px: una consulta de 30 min mide 42 px. */
const PX_PER_MINUTE = 1.4;
const DEFAULT_RANGE = { start: 8 * 60, end: 18 * 60 };

/** Rango de horas visible: lo que cubra horarios y citas de todas las columnas, en horas completas. */
function visibleRange(columns: CalendarColumn[], timeZone: string) {
  const starts: number[] = [];
  const ends:   number[] = [];
  for (const column of columns) {
    for (const window of column.schedule) { starts.push(minutesOf(window.startTime)); ends.push(minutesOf(window.endTime)); }
    for (const appointment of column.appointments) {
      starts.push(minutesOfDay(appointment.startsAt, timeZone));
      ends.push(minutesOfDay(appointment.startsAt, timeZone) + durationMinutes(appointment));
    }
  }
  if (starts.length === 0) return DEFAULT_RANGE;
  return {
    start: Math.floor(Math.min(...starts) / 60) * 60,
    end:   Math.min(24 * 60, Math.ceil(Math.max(...ends) / 60) * 60),
  };
}

const durationMinutes = (range: { startsAt: string; endsAt: string }) =>
  (Date.parse(range.endsAt) - Date.parse(range.startsAt)) / 60_000;

/**
 * Calendario por columnas (días de un médico, médicos de un día o consultorios de una sucursal) sobre una rejilla de horas.
 * Fuera de horario en gris; bloqueos rayados; espacios libres como enlaces para agendar;
 * citas con el color de su estado. Las canceladas no se dibujan (liberan el espacio).
 */
export function CalendarGrid({ columns, timeZone, now, describe }: Props) {
  const range  = visibleRange(columns, timeZone);
  const height = (range.end - range.start) * PX_PER_MINUTE;
  const hours  = Array.from({ length: (range.end - range.start) / 60 }, (_, i) => range.start + i * 60);
  const top    = (minutes: number) => (Math.max(minutes, range.start) - range.start) * PX_PER_MINUTE;
  const span   = (start: number, end: number) =>
    (Math.min(end, range.end) - Math.max(start, range.start)) * PX_PER_MINUTE;
  const nowMinutes = minutesOfDay(now.toISOString(), timeZone);

  /** Minutos locales de un rango que puede empezar o terminar en otro día (bloqueos largos). */
  const clamp = (iso: string, date: string, fallback: number) =>
    new Date(iso).toLocaleDateString('en-CA', { timeZone }) === date ? minutesOfDay(iso, timeZone) : fallback;

  return (
    <div className="overflow-x-auto rounded-xl border bg-card">
      <div className="grid min-w-fit" style={{ gridTemplateColumns: `3.5rem repeat(${columns.length}, minmax(9rem, 1fr))` }}>
        <div className="sticky left-0 z-20 border-b bg-card" />
        {columns.map((column) => (
          <div key={column.key} className="border-b border-l px-2 py-2 text-center">
            <div className={cn(
              'mx-auto inline-block rounded-full px-3 py-0.5 text-sm font-medium first-letter:uppercase',
              column.isToday && 'bg-foreground text-background',
            )}>
              {column.title}
            </div>
            {column.subtitle && <div className="truncate text-xs text-muted-foreground">{column.subtitle}</div>}
          </div>
        ))}

        <div className="sticky left-0 z-20 bg-card" style={{ height }}>
          {hours.map((minutes) => (
            <div key={minutes} className="absolute right-2 -translate-y-1/2 text-xs text-muted-foreground tabular-nums" style={{ top: top(minutes) }}>
              {minutes > range.start && `${String(minutes / 60).padStart(2, '0')}:00`}
            </div>
          ))}
        </div>

        {columns.map((column) => {
          const date = column.date;
          const active = column.appointments.filter((appointment) => appointment.status !== 'CANCELLED');
          return (
            <div key={column.key} className="relative border-l bg-muted/60" style={{ height }}>
              {column.schedule.map((window) => (
                <div key={`${window.startTime}-${window.endTime}`} className="absolute inset-x-0 bg-card"
                  style={{ top: top(minutesOf(window.startTime)), height: span(minutesOf(window.startTime), minutesOf(window.endTime)) }} />
              ))}

              {hours.slice(1).map((minutes) => (
                <div key={minutes} aria-hidden className="absolute inset-x-0 border-t border-border/70" style={{ top: top(minutes) }} />
              ))}

              {column.blocks.map((block) => {
                const start = clamp(block.startsAt, date, range.start);
                const end   = clamp(block.endsAt, date, range.end);
                if (end <= range.start || start >= range.end) return null;
                return (
                  <div key={block.id}
                    className="absolute inset-x-1 overflow-hidden rounded-lg border bg-muted px-2 py-1 text-xs text-muted-foreground [background-image:repeating-linear-gradient(135deg,var(--border)_0_1px,transparent_1px_8px)]"
                    style={{ top: top(start) + 1, height: Math.max(span(start, end) - 2, 18) }}>
                    Bloqueado{block.reason && ` · ${block.reason}`}
                  </div>
                );
              })}

              {column.slots.map((slot) => {
                const start = minutesOfDay(slot.startsAt, timeZone);
                const time  = formatTime(slot.startsAt, timeZone);
                const query = new URLSearchParams({ medico: slot.providerId, inicio: slot.startsAt });
                return (
                  <Link key={`${slot.providerId}-${slot.startsAt}`} href={`/agenda/citas/nueva?${query}`}
                    aria-label={`Agendar a las ${time} con ${slot.providerName}`}
                    className="group absolute inset-x-1 flex items-start gap-1 rounded-lg border border-dashed border-transparent px-2 py-1 text-xs text-subtle-foreground/70 transition-colors hover:border-primary/40 hover:bg-info-soft/60 hover:text-info focus-visible:border-primary focus-visible:outline-none"
                    style={{ top: top(start) + 1, height: span(start, start + durationMinutes(slot)) - 2 }}>
                    <PlusIcon aria-hidden className="size-3.5 shrink-0" strokeWidth={1.75} />
                    <span className="truncate tabular-nums">{time}{column.mixedProviders && ` · ${slot.providerName}`}</span>
                  </Link>
                );
              })}

              {active.map((appointment) => {
                const start  = minutesOfDay(appointment.startsAt, timeZone);
                const end    = start + durationMinutes(appointment);
                const blockH = span(start, end) - 2;
                const time   = `${formatTime(appointment.startsAt, timeZone)}–${formatTime(appointment.endsAt, timeZone)}`;
                const name   = `${appointment.patient.firstName} ${appointment.patient.lastName}`;
                const detail = describe?.(appointment);
                return (
                  <Link key={appointment.id} href={`/agenda/citas/${appointment.id}`}
                    aria-label={`${name}, ${time}, ${APPOINTMENT_STATUS_LABELS[appointment.status]}`}
                    className={cn(
                      'absolute inset-x-1 z-10 flex flex-col overflow-hidden rounded-lg border px-2 py-1 text-left transition-shadow hover:shadow-sm focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none',
                      APPOINTMENT_STATUS_STYLES[appointment.status].block,
                    )}
                    style={{ top: top(start) + 1, height: blockH }}>
                    <span className="truncate text-sm leading-5 font-medium">{name}</span>
                    {blockH >= 38 && <span className="truncate text-xs text-muted-foreground tabular-nums">{time}</span>}
                    {detail && blockH >= 56 && <span className="truncate text-xs text-muted-foreground">{detail}</span>}
                    {blockH >= (detail ? 80 : 62) && <AppointmentStatusChip status={appointment.status} className="mt-1 self-start" />}
                  </Link>
                );
              })}

              {column.isToday && nowMinutes >= range.start && nowMinutes <= range.end && (
                <div aria-hidden className="pointer-events-none absolute inset-x-0 z-20 h-px bg-foreground" style={{ top: top(nowMinutes) }}>
                  <span className="absolute -top-1 -left-1 size-2 rounded-full bg-foreground" />
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
