import { computeSlots } from './availability';

const TZ   = 'America/Mexico_City';
const DATE = '2026-12-08';
const BEFORE = new Date('2026-12-01T00:00:00Z');
const at = (time: string) => new Date(`${DATE}T${time}:00-06:00`);
const times = (slots: { startsAt: Date }[]) =>
  slots.map(({ startsAt }) => startsAt.toLocaleTimeString('es-MX', { timeZone: TZ, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }));

describe('computeSlots', () => {
  it('divide cada horario en espacios de la duración de la consulta', () => {
    const slots = computeSlots({
      date: DATE, timeZone: TZ, durationMinutes: 30, now: BEFORE, busy: [],
      windows: [{ startTime: '16:00', endTime: '17:00' }, { startTime: '09:00', endTime: '10:45' }],
    });
    // 10:30–11:00 no cabe antes de las 10:45; el resultado sale ordenado
    expect(times(slots)).toEqual(['09:00', '09:30', '10:00', '16:00', '16:30']);
    expect(slots[0]).toEqual({ startsAt: new Date('2026-12-08T15:00:00Z'), endsAt: new Date('2026-12-08T15:30:00Z') });
  });

  it('descarta espacios que tocan bloqueos o citas, aunque estén fuera de la rejilla', () => {
    const slots = computeSlots({
      date: DATE, timeZone: TZ, durationMinutes: 30, now: BEFORE,
      windows: [{ startTime: '09:00', endTime: '12:00' }],
      busy: [
        { startsAt: at('09:30'), endsAt: at('10:00') },  // cita exacta
        { startsAt: at('10:45'), endsAt: at('11:15') },  // cita desfasada: ocupa 10:30 y 11:00
      ],
    });
    expect(times(slots)).toEqual(['09:00', '10:00', '11:30']);
  });

  it('una cita que termina justo cuando empieza un espacio no lo ocupa', () => {
    const slots = computeSlots({
      date: DATE, timeZone: TZ, durationMinutes: 60, now: BEFORE,
      windows: [{ startTime: '09:00', endTime: '11:00' }],
      busy: [{ startsAt: at('08:00'), endsAt: at('09:00') }],
    });
    expect(times(slots)).toEqual(['09:00', '10:00']);
  });

  it('no ofrece espacios que ya empezaron', () => {
    const slots = computeSlots({
      date: DATE, timeZone: TZ, durationMinutes: 30, now: at('09:10'), busy: [],
      windows: [{ startTime: '09:00', endTime: '10:30' }],
    });
    expect(times(slots)).toEqual(['09:30', '10:00']);
  });

  it('un bloqueo de todo el día deja la agenda vacía', () => {
    const slots = computeSlots({
      date: DATE, timeZone: TZ, durationMinutes: 30, now: BEFORE,
      windows: [{ startTime: '09:00', endTime: '14:00' }],
      busy: [{ startsAt: new Date('2026-12-07T06:00:00Z'), endsAt: new Date('2026-12-10T06:00:00Z') }],
    });
    expect(slots).toEqual([]);
  });
});
