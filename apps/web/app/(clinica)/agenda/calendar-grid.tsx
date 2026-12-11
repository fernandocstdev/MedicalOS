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
  /** Resalta el título de la columna */
  isToday:      boolean;
  /** Dibuja la línea de la hora actual */
  showNow:      boolean;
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
/** Alto mínimo de una cita o espacio libre para que se lea y se pueda tocar. */
const MIN_BLOCK_PX = 21;
/** Las medidas se calculan en px y se pintan en rem, para que crezcan con el tamaño de letra del navegador. */
const rem = (px: number) => `${px / 16}rem`;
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

/** Con citas o espacios de menos de 15 min la escala crece hasta que el más corto sea legible. */
function pxPerMinute(columns: CalendarColumn[]) {
  const durations = columns
    .flatMap((column) => [...column.slots, ...column.appointments.filter((appointment) => appointment.status !== 'CANCELLED')])
    .map(durationMinutes)
    .filter((minutes) => minutes > 0);
  return Math.max(PX_PER_MINUTE, ...durations.map((minutes) => MIN_BLOCK_PX / minutes));
}

/**
 * Calendario por columnas (días de un médico, médicos de un día o consultorios de una sucursal) sobre una rejilla de horas.
 * Fuera de horario en gris; bloqueos rayados; espacios libres como enlaces para agendar;
 * citas con el color de su estado. Las canceladas no se dibujan (liberan el espacio).
 */
export function CalendarGrid({ columns, timeZone, now, describe }: Props) {
  const range  = visibleRange(columns, timeZone);
  const scale  = pxPerMinute(columns);
  const height = rem((range.end - range.start) * scale);
  const hours  = Array.from({ length: (range.end - range.start) / 60 }, (_, i) => range.start + i * 60);
  const top    = (minutes: number) => (Math.max(minutes, range.start) - range.start) * scale;
  const span   = (start: number, end: number) =>
    (Math.min(end, range.end) - Math.max(start, range.start)) * scale;
  const nowMinutes = minutesOfDay(now.toISOString(), timeZone);

  /** Minutos locales de un rango que puede empezar o terminar en otro día (bloqueos largos). */
  const clamp = (iso: string, date: string, fallback: number) =>
    new Date(iso).toLocaleDateString('en-CA', { timeZone }) === date ? minutesOfDay(iso, timeZone) : fallback;

  return (
    // Se desplaza por dentro para que los títulos de las columnas y las horas queden siempre a la vista
    <div className="max-h-[85svh] scroll-pt-20 scroll-pl-14 overflow-auto rounded-xl border bg-card">
      <div className="grid min-w-fit" style={{ gridTemplateColumns: `3.5rem repeat(${columns.length}, minmax(9rem, 1fr))` }}>
        <div className="sticky top-0 left-0 z-40 border-b bg-card" />
        {columns.map((column) => (
          <div key={column.key} title={column.subtitle ? `${column.title} · ${column.subtitle}` : column.title}
            className="sticky top-0 z-30 border-b border-l bg-card px-2 py-2 text-center">
            <div className={cn(
              'mx-auto w-fit max-w-full rounded-md px-3 py-0.5 text-sm font-medium',
              column.isToday && 'bg-foreground text-background',
            )}>
              <span className="line-clamp-2 wrap-anywhere">{column.title}</span>
            </div>
            {column.subtitle && <div className="truncate text-xs text-muted-foreground">{column.subtitle}</div>}
          </div>
        ))}

        <div className="sticky left-0 z-30 bg-card" style={{ height }}>
          {hours.map((minutes) => (
            <div key={minutes} className="absolute right-2 -translate-y-1/2 text-xs text-muted-foreground tabular-nums" style={{ top: rem(top(minutes)) }}>
              {minutes > range.start && `${String(minutes / 60).padStart(2, '0')}:00`}
            </div>
          ))}
        </div>

        {columns.map((column) => {
          const date = column.date;
          const active = column.appointments.filter((appointment) => appointment.status !== 'CANCELLED');
          return (
            <div key={column.key} className="relative border-l bg-muted/60" style={{ height }}>
              {column.schedule.map((window, index) => (
                <div key={`${window.startTime}-${index}`} className="absolute inset-x-0 bg-card"
                  style={{ top: rem(top(minutesOf(window.startTime))), height: rem(span(minutesOf(window.startTime), minutesOf(window.endTime))) }} />
              ))}

              {hours.slice(1).map((minutes) => (
                <div key={minutes} aria-hidden className="absolute inset-x-0 border-t border-border/70" style={{ top: rem(top(minutes)) }} />
              ))}

              {column.blocks.map((block) => {
                const start = clamp(block.startsAt, date, range.start);
                const end   = clamp(block.endsAt, date, range.end);
                if (end <= range.start || start >= range.end) return null;
                const blockH = Math.max(span(start, end) - 2, 18);
                const label  = block.reason ? `Bloqueado · ${block.reason}` : 'Bloqueado';
                return (
                  <div key={block.id} title={label}
                    className={cn(
                      'absolute inset-x-1 overflow-hidden rounded-lg border bg-muted px-2 text-xs text-muted-foreground [background-image:repeating-linear-gradient(135deg,var(--border)_0_1px,transparent_1px_8px)]',
                      blockH >= 42 ? 'py-1 wrap-anywhere' : 'flex items-center',
                    )}
                    style={{ top: rem(top(start) + 1), height: rem(blockH) }}>
                    {blockH >= 42 ? label : <span className="truncate">{label}</span>}
                  </div>
                );
              })}

              {column.slots.map((slot) => {
                const start = minutesOfDay(slot.startsAt, timeZone);
                const time  = formatTime(slot.startsAt, timeZone);
                const slotH = span(start, start + durationMinutes(slot)) - 2;
                const query = new URLSearchParams({ medico: slot.providerId, inicio: slot.startsAt });
                return (
                  <Link key={`${slot.providerId}-${slot.startsAt}`} href={`/agenda/citas/nueva?${query}`}
                    aria-label={`Agendar a las ${time} con ${slot.providerName}`}
                    className={cn(
                      'group absolute inset-x-1 flex gap-1 overflow-hidden rounded-lg border border-dashed border-transparent px-2 text-xs text-subtle-foreground/70 transition-colors hover:border-primary/40 hover:bg-info-soft/60 hover:text-info focus-visible:border-primary focus-visible:outline-none',
                      slotH >= 26 ? 'items-start py-1' : 'items-center',
                    )}
                    style={{ top: rem(top(start) + 1), height: rem(slotH) }}>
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
                    title={[name, time, APPOINTMENT_STATUS_LABELS[appointment.status], detail].filter(Boolean).join(' · ')}
                    aria-label={`${name}, ${time}, ${APPOINTMENT_STATUS_LABELS[appointment.status]}`}
                    className={cn(
                      'absolute inset-x-1 z-10 flex flex-col overflow-hidden rounded-lg border px-2 text-left transition-shadow hover:shadow-xs focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none',
                      blockH >= 56 ? 'py-1' : 'justify-center',
                      APPOINTMENT_STATUS_STYLES[appointment.status].block,
                    )}
                    style={{ top: rem(top(start) + 1), height: rem(blockH) }}>
                    {/* shrink-0: en un bloque bajo, flex encogería el renglón y cortaría el nombre */}
                    <span className={cn('shrink-0 truncate font-medium', blockH >= 24 ? 'text-sm leading-[1.125rem]' : 'text-xs leading-4')}>{name}</span>
                    {blockH >= 38 && <span className="shrink-0 truncate text-xs text-muted-foreground tabular-nums">{time}</span>}
                    {detail && blockH >= 60 && <span className="shrink-0 truncate text-xs text-muted-foreground">{detail}</span>}
                    {blockH >= (detail ? 80 : 66) && <AppointmentStatusChip status={appointment.status} className="mt-1 shrink-0 self-start" />}
                  </Link>
                );
              })}

              {column.showNow && nowMinutes >= range.start && nowMinutes <= range.end && (
                <div aria-hidden className="pointer-events-none absolute inset-x-0 z-20 h-px bg-foreground" style={{ top: rem(top(nowMinutes)) }}>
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
