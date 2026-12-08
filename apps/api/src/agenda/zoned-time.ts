/**
 * Conversión entre hora local de la clínica y UTC con `Intl` (sin dependencias).
 * La base de datos guarda instantes en UTC; horarios y bloqueos se capturan en hora local.
 */

const formatters = new Map<string, Intl.DateTimeFormat>();

function formatterFor(timeZone: string): Intl.DateTimeFormat {
  let formatter = formatters.get(timeZone);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat('en-US', {
      timeZone, hourCycle: 'h23',
      year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit',
    });
    formatters.set(timeZone, formatter);
  }
  return formatter;
}

interface WallClock { year: number; month: number; day: number; hour: number; minute: number; second: number }

function wallClockAt(instant: number, timeZone: string): WallClock {
  const parts = Object.fromEntries(
    formatterFor(timeZone).formatToParts(new Date(instant)).map((part) => [part.type, part.value]),
  );
  return {
    year: Number(parts.year), month: Number(parts.month), day: Number(parts.day),
    hour: Number(parts.hour) % 24, minute: Number(parts.minute), second: Number(parts.second),
  };
}

/** Diferencia (ms) entre la hora local de `timeZone` y UTC en ese instante. */
function offsetAt(instant: number, timeZone: string): number {
  const wall = wallClockAt(instant, timeZone);
  const asUtc = Date.UTC(wall.year, wall.month - 1, wall.day, wall.hour, wall.minute, wall.second);
  return asUtc - Math.floor(instant / 1000) * 1000;
}

/**
 * Instante UTC de una fecha y hora locales (`2026-12-08`, `09:30`) en `timeZone`.
 * Dos pasadas para acertar el offset en días con cambio de horario; una hora local que no existe
 * (el salto de primavera) se recorre hacia adelante.
 */
export function zonedToUtc(date: string, time: string, timeZone: string): Date {
  const [year, month, day] = date.split('-').map(Number);
  const [hour, minute]     = time.split(':').map(Number);
  const wall  = Date.UTC(year, month - 1, day, hour, minute);
  const first = wall - offsetAt(wall, timeZone);
  return new Date(wall - offsetAt(first, timeZone));
}

/** `2026-12-08T09:30` (hora local) → instante UTC. */
export function localDateTimeToUtc(value: string, timeZone: string): Date {
  return zonedToUtc(value.slice(0, 10), value.slice(11, 16), timeZone);
}

/** Instante UTC → fecha `AAAA-MM-DD` y hora `HH:mm` locales. */
export function utcToZoned(instant: Date, timeZone: string): { date: string; time: string } {
  const wall = wallClockAt(instant.getTime(), timeZone);
  const pad  = (value: number) => String(value).padStart(2, '0');
  return {
    date: `${wall.year}-${pad(wall.month)}-${pad(wall.day)}`,
    time: `${pad(wall.hour)}:${pad(wall.minute)}`,
  };
}

/** Día de la semana de una fecha de calendario: 0 = domingo … 6 = sábado. */
export function dayOfWeekOf(date: string): number {
  return new Date(`${date}T12:00:00Z`).getUTCDay();
}

/** Fecha de calendario siguiente: `2026-12-31` → `2027-01-01`. */
export function nextDate(date: string): string {
  const next = new Date(`${date}T12:00:00Z`);
  next.setUTCDate(next.getUTCDate() + 1);
  return next.toISOString().slice(0, 10);
}
