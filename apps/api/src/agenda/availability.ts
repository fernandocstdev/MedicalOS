import { zonedToUtc } from './zoned-time';

export interface TimeRange { startsAt: Date; endsAt: Date }

export interface SlotInput {
  /** Fecha local de la clínica, `AAAA-MM-DD` */
  date:            string;
  timeZone:        string;
  /** Horarios del médico para ese día de la semana, en hora local */
  windows:         { startTime: string; endTime: string }[];
  /** Bloqueos y citas que ocupan tiempo ese día */
  busy:            TimeRange[];
  durationMinutes: number;
  /** Los espacios que ya empezaron no se ofrecen */
  now:             Date;
}

/**
 * Espacios libres de un día: cada horario se divide en bloques de `durationMinutes` contados desde
 * su inicio (09:00, 09:30, 10:00…), y se descartan los que ya pasaron o tocan un bloqueo o una cita.
 * La rejilla fija hace que recepción ofrezca siempre las mismas horas, aunque una cita se haya
 * agendado fuera de ella.
 */
export function computeSlots({ date, timeZone, windows, busy, durationMinutes, now }: SlotInput): TimeRange[] {
  const step  = durationMinutes * 60_000;
  const slots: TimeRange[] = [];

  for (const window of windows) {
    const windowStart = zonedToUtc(date, window.startTime, timeZone).getTime();
    const windowEnd   = zonedToUtc(date, window.endTime, timeZone).getTime();

    for (let start = windowStart; start + step <= windowEnd; start += step) {
      const end = start + step;
      if (start < now.getTime()) continue;
      const taken = busy.some((range) => range.startsAt.getTime() < end && range.endsAt.getTime() > start);
      if (!taken) slots.push({ startsAt: new Date(start), endsAt: new Date(end) });
    }
  }

  return slots.sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime());
}
