import { addBusinessDays, arcoDueDate, businessDaysBetween, isBusinessDay, mexicanHolidays } from '@medicalos/types';

describe('días hábiles (plazo ARCO)', () => {
  it('reconoce los descansos obligatorios, incluidos los lunes móviles', () => {
    expect([...mexicanHolidays(2027)].sort()).toEqual([
      '2027-01-01', '2027-02-01', '2027-03-15', '2027-05-01', '2027-09-16', '2027-11-15', '2027-12-25',
    ]);
    expect(mexicanHolidays(2030).has('2030-10-01')).toBe(true);
    expect(mexicanHolidays(2027).has('2027-10-01')).toBe(false);
  });

  it('no cuenta fines de semana ni días festivos', () => {
    expect(isBusinessDay('2026-12-08')).toBe(true);  // martes
    expect(isBusinessDay('2026-12-12')).toBe(false); // sábado
    expect(isBusinessDay('2026-12-25')).toBe(false); // Navidad, viernes
  });

  it('suma días hábiles sin contar el día de partida', () => {
    expect(addBusinessDays('2026-12-11', 1)).toBe('2026-12-14'); // viernes + 1 = lunes
    expect(addBusinessDays('2026-12-24', 1)).toBe('2026-12-28'); // salta Navidad y el fin de semana
    expect(arcoDueDate('2026-12-08')).toBe('2027-01-07');
  });

  it('cuenta los días hábiles que quedan, negativos si ya venció', () => {
    expect(businessDaysBetween('2026-12-08', '2026-12-08')).toBe(0);
    expect(businessDaysBetween('2026-12-11', '2026-12-14')).toBe(1);
    expect(businessDaysBetween('2026-12-14', '2026-12-11')).toBe(-1);
    expect(businessDaysBetween('2026-12-08', arcoDueDate('2026-12-08'))).toBe(20);
  });
});
