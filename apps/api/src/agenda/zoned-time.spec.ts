import { dayOfWeekOf, localDateTimeToUtc, nextDate, utcToZoned, zonedToUtc } from './zoned-time';

describe('zoned-time', () => {
  it('convierte hora de la Ciudad de México (UTC-6, sin horario de verano) a UTC', () => {
    expect(zonedToUtc('2026-12-08', '09:00', 'America/Mexico_City').toISOString()).toBe('2026-12-08T15:00:00.000Z');
    expect(zonedToUtc('2026-07-08', '09:00', 'America/Mexico_City').toISOString()).toBe('2026-07-08T15:00:00.000Z');
  });

  it('respeta el horario de verano de Tijuana', () => {
    expect(zonedToUtc('2026-01-15', '09:00', 'America/Tijuana').toISOString()).toBe('2026-01-15T17:00:00.000Z');
    expect(zonedToUtc('2026-07-15', '09:00', 'America/Tijuana').toISOString()).toBe('2026-07-15T16:00:00.000Z');
  });

  it('cruza la medianoche al convertir a UTC', () => {
    expect(localDateTimeToUtc('2026-12-08T20:30', 'America/Mexico_City').toISOString()).toBe('2026-12-09T02:30:00.000Z');
  });

  it('regresa de UTC a fecha y hora locales', () => {
    expect(utcToZoned(new Date('2026-12-09T02:30:00Z'), 'America/Mexico_City')).toEqual({ date: '2026-12-08', time: '20:30' });
    expect(utcToZoned(new Date('2026-12-08T06:00:00Z'), 'America/Cancun')).toEqual({ date: '2026-12-08', time: '01:00' });
  });

  it('calcula día de la semana y día siguiente', () => {
    expect(dayOfWeekOf('2026-12-06')).toBe(0); // domingo
    expect(dayOfWeekOf('2026-12-08')).toBe(2); // martes
    expect(nextDate('2026-12-31')).toBe('2027-01-01');
    expect(nextDate('2028-02-28')).toBe('2028-02-29');
  });
});
