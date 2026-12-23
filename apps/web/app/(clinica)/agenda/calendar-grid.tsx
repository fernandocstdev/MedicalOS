import { PlusIcon } from 'lucide-react';
import Link from 'next/link';
import { APPOINTMENT_STATUS_LABELS } from '@medicalos/types';
import { APPOINTMENT_STATUS_STYLES, AppointmentStatusChip } from '@/components/appointment-status';
import { formatTime, minutesOf, minutesOfDay, type Appointment, type ScheduleBlock } from '@/lib/agenda';
import { cn } from '@/lib/utils';
import { NowLine } from './now-line';
import { AppointmentLink } from './appointment-sheet';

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
  /** Vista de semana: número del día, grande y con enlace a su vista */
  day?:         { number: number; href: string };
  /** Resalta el día en la vista de semana */
  isToday:      boolean;
  /** Es de hoy: el calendario dibuja la línea de la hora actual */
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
 * Sin divisiones verticales: solo las horas. Fuera de horario en gris; bloqueos rayados; espacios libres como enlaces para agendar;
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

  /** Minutos locales de un rango que puede empezar o terminar en otro día (bloqueos largos). */
  const clamp = (iso: string, date: string, fallback: number) =>
    new Date(iso).toLocaleDateString('en-CA', { timeZone }) === date ? minutesOfDay(iso, timeZone) : fallback;

  // Todo lleva su celda explícita: la línea de la hora actual cruza la fila completa por encima
  return (
    // Se desplaza por dentro para que los títulos de las columnas y las horas queden siempre a la vista
    <div data-calendar-scroll className="relative max-h-[85svh] min-w-0 scroll-pt-20 scroll-pl-14 overflow-auto">
      <div className="grid min-w-fit" style={{ gridTemplateColumns: `3.5rem repeat(${columns.length}, minmax(${columns[0]?.day ? '7rem' : '9rem'}, 1fr))` }}>
        <div className="sticky top-0 left-0 z-40 border-b border-border/70 bg-panel" style={{ gridArea: '1 / 1' }} />
        {columns.map((column, index) => (
          <div key={column.key} data-today={(column.day && column.isToday) || undefined} title={column.subtitle ? `${column.title} · ${column.subtitle}` : column.title} style={{ gridArea: `1 / ${index + 2}` }}
            className={cn('sticky top-0 z-30 flex flex-col justify-center border-b border-border/70 bg-panel px-2 py-2.5 text-center', column.day && column.isToday && 'shadow-[inset_0_-2px_0_var(--foreground)]')}>
            {column.day ? (
              <Link href={column.day.href} aria-label={`Ver ${column.title}`} aria-current={column.isToday ? 'date' : undefined}
                className={cn('mx-auto flex flex-col items-center rounded-lg px-3 outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring', !column.isToday && 'text-muted-foreground')}>
                <span className="text-[22px] leading-7 font-medium tracking-[-0.03em] tabular-nums">{column.day.number}</span>
                <span className="text-xs">{column.title.split(' ')[0]}</span>
              </Link>
            ) : (
              <span className="line-clamp-2 text-sm font-medium wrap-anywhere">{column.title}</span>
            )}
            {column.subtitle && <div className="truncate text-xs text-muted-foreground">{column.subtitle}</div>}
          </div>
        ))}

        <div className="sticky left-0 z-30 bg-panel" style={{ height, gridArea: '2 / 1' }}>
          {hours.map((minutes) => (
            <div key={minutes} className="absolute right-2 -translate-y-1/2 text-xs text-muted-foreground tabular-nums" style={{ top: rem(top(minutes)) }}>
              {minutes > range.start && `${String(minutes / 60).padStart(2, '0')}:00`}
            </div>
          ))}
        </div>

        {columns.map((column, index) => {
          const date = column.date;
          const active = column.appointments.filter((appointment) => appointment.status !== 'CANCELLED');
          return (
            <div key={column.key} className="relative bg-muted/50" style={{ height, gridArea: `2 / ${index + 2}` }}>
              {/* -left-px: tapa la rendija que deja el redondeo entre columnas */}
              {column.schedule.map((window, index) => (
                <div key={`${window.startTime}-${index}`} className="absolute right-0 -left-px bg-panel"
                  style={{ top: rem(top(minutesOf(window.startTime))), height: rem(span(minutesOf(window.startTime), minutesOf(window.endTime))) }} />
              ))}

              {hours.slice(1).map((minutes) => (
                <div key={minutes} aria-hidden className="absolute right-0 -left-px border-t border-border/60" style={{ top: rem(top(minutes)) }} />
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
                      'absolute inset-x-1 overflow-hidden rounded-lg bg-muted px-2 text-xs text-muted-foreground [background-image:repeating-linear-gradient(135deg,var(--border)_0_1px,transparent_1px_8px)]',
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
                      'absolute inset-x-1 flex gap-1 overflow-hidden rounded-lg bg-info-soft/60 px-2 text-xs text-info opacity-0 transition-opacity duration-150 outline-none hover:opacity-100 focus-visible:ring-2 focus-visible:ring-ring focus-visible:opacity-100',
                      // Con el dedo no hay hover: se ven siempre, discretos
                      'pointer-coarse:bg-transparent pointer-coarse:text-subtle-foreground pointer-coarse:opacity-100',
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
                const { icon: StatusIcon, block } = APPOINTMENT_STATUS_STYLES[appointment.status];
                const showChip = blockH >= (detail ? 80 : 66);
                return (
                  <AppointmentLink key={appointment.id} appointment={appointment}
                    title={[name, time, APPOINTMENT_STATUS_LABELS[appointment.status], detail].filter(Boolean).join(' · ')}
                    aria-label={`${name}, ${time}, ${APPOINTMENT_STATUS_LABELS[appointment.status]}`}
                    className={cn(
                      'absolute inset-x-1 z-10 flex flex-col overflow-hidden rounded-lg px-2.5 text-left transition-[filter] duration-150 outline-none hover:brightness-110 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-panel data-selected:ring-2 data-selected:ring-primary data-selected:ring-offset-2 data-selected:ring-offset-panel',
                      blockH >= 56 ? 'py-1.5' : 'justify-center',
                      block,
                    )}
                    style={{ top: rem(top(start) + 1), height: rem(blockH) }}>
                    {/* shrink-0: en un bloque bajo, flex encogería el renglón y cortaría el nombre */}
                    <span className={cn('flex shrink-0 items-center gap-1 font-medium', blockH >= 24 ? 'text-sm leading-[1.125rem]' : 'text-xs leading-4')}>
                      <span className="min-w-0 flex-1 truncate">{name}</span>
                      {!showChip && <StatusIcon aria-hidden className="size-3.5 shrink-0" strokeWidth={1.75} />}
                    </span>
                    {blockH >= 38 && <span className="shrink-0 truncate text-xs tabular-nums">{time}</span>}
                    {detail && blockH >= 60 && <span className="shrink-0 truncate text-xs">{detail}</span>}
                    {showChip && <AppointmentStatusChip status={appointment.status} className="-ml-2 shrink-0 self-start bg-transparent text-inherit" />}
                  </AppointmentLink>
                );
              })}
            </div>
          );
        })}

        {columns.some((column) => column.showNow) && (
          <div className="pointer-events-none relative" style={{ gridRow: 2, gridColumn: '1 / -1' }}>
            <NowLine now={now.toISOString()} timeZone={timeZone} start={range.start} end={range.end} pxPerMinute={scale} />
          </div>
        )}
      </div>
    </div>
  );
}
