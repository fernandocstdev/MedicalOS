import { describe, expect, it } from 'vitest';
import {
  availabilityQuerySchema,
  availabilityRangeQuerySchema,
  createProviderSchema,
  createScheduleBlockSchema,
  weeklyScheduleSchema,
} from './agenda';

const USER_ID = '7d1f0c0e-2b4a-4c3e-9f3a-1a2b3c4d5e6f';
const BRANCH_ID = '3b9a1c2e-5d6f-4a7b-8c9d-0e1f2a3b4c5d';

describe('createProviderSchema', () => {
  it('acepta un perfil válido y convierte la duración de texto a número', () => {
    const parsed = createProviderSchema.parse({
      userId: USER_ID, specialty: ' Pediatría ', licenseNumber: '1234567', defaultDuration: '30',
    });
    expect(parsed).toEqual({ userId: USER_ID, specialty: 'Pediatría', licenseNumber: '1234567', defaultDuration: 30 });
  });

  it.each([['12345'], ['ABC12345'], ['123456789']])('rechaza la cédula "%s"', (licenseNumber) => {
    const result = createProviderSchema.safeParse({ userId: USER_ID, specialty: 'MG', licenseNumber, defaultDuration: 30 });
    expect(result.success).toBe(false);
  });

  it.each([[0], [3], [32], [300]])('rechaza la duración %s', (defaultDuration) => {
    const result = createProviderSchema.safeParse({ userId: USER_ID, specialty: 'MG', licenseNumber: '123456', defaultDuration });
    expect(result.success).toBe(false);
  });
});

describe('weeklyScheduleSchema', () => {
  it('acepta turnos partidos el mismo día y un horario vacío', () => {
    expect(weeklyScheduleSchema.safeParse({ intervals: [] }).success).toBe(true);
    expect(weeklyScheduleSchema.safeParse({
      intervals: [
        { dayOfWeek: 1, startTime: '09:00', endTime: '14:00', branchId: BRANCH_ID },
        { dayOfWeek: 1, startTime: '16:00', endTime: '20:00', branchId: BRANCH_ID },
        { dayOfWeek: 2, startTime: '09:00', endTime: '14:00', branchId: BRANCH_ID },
      ],
    }).success).toBe(true);
  });

  it('rechaza horarios empalmados el mismo día', () => {
    const result = weeklyScheduleSchema.safeParse({
      intervals: [
        { dayOfWeek: 1, startTime: '09:00', endTime: '14:00', branchId: BRANCH_ID },
        { dayOfWeek: 1, startTime: '13:30', endTime: '18:00', branchId: BRANCH_ID },
      ],
    });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.path).toEqual(['intervals', 1, 'startTime']);
  });

  it('exige sucursal y acepta consultorio opcional o nulo', () => {
    const base = { dayOfWeek: 1, startTime: '09:00', endTime: '14:00' };
    expect(weeklyScheduleSchema.safeParse({ intervals: [base] }).success).toBe(false);
    expect(weeklyScheduleSchema.safeParse({ intervals: [{ ...base, branchId: BRANCH_ID, roomId: null }] }).success).toBe(true);
    expect(weeklyScheduleSchema.safeParse({ intervals: [{ ...base, branchId: BRANCH_ID, roomId: BRANCH_ID }] }).success).toBe(true);
    expect(weeklyScheduleSchema.safeParse({ intervals: [{ ...base, branchId: 'x' }] }).success).toBe(false);
  });

  it('rechaza fin antes del inicio, horas inválidas y días fuera de rango', () => {
    for (const interval of [
      { dayOfWeek: 1, startTime: '14:00', endTime: '09:00', branchId: BRANCH_ID },
      { dayOfWeek: 1, startTime: '24:00', endTime: '25:00', branchId: BRANCH_ID },
      { dayOfWeek: 7, startTime: '09:00', endTime: '10:00', branchId: BRANCH_ID },
    ]) {
      expect(weeklyScheduleSchema.safeParse({ intervals: [interval] }).success).toBe(false);
    }
  });
});

describe('createScheduleBlockSchema', () => {
  it('acepta un bloqueo y vacía el motivo en blanco', () => {
    const parsed = createScheduleBlockSchema.parse({ startsAt: '2026-12-24T00:00', endsAt: '2026-12-26T00:00', reason: '  ' });
    expect(parsed.reason).toBeNull();
  });

  it('rechaza fin antes del inicio y bloqueos de más de un año', () => {
    expect(createScheduleBlockSchema.safeParse({ startsAt: '2026-12-24T10:00', endsAt: '2026-12-24T09:00' }).success).toBe(false);
    expect(createScheduleBlockSchema.safeParse({ startsAt: '2026-01-01T00:00', endsAt: '2027-06-01T00:00' }).success).toBe(false);
  });

  it('rechaza fechas que no existen', () => {
    expect(createScheduleBlockSchema.safeParse({ startsAt: '2026-02-30T10:00', endsAt: '2026-03-01T10:00' }).success).toBe(false);
  });
});

describe('availabilityQuerySchema', () => {
  it('lee la duración opcional de la query', () => {
    expect(availabilityQuerySchema.parse({ date: '2026-12-08', duration: '45' })).toEqual({ date: '2026-12-08', duration: 45 });
    expect(availabilityQuerySchema.parse({ date: '2026-12-08' })).toEqual({ date: '2026-12-08' });
  });
});

describe('availabilityRangeQuerySchema', () => {
  it('acepta de un día a una semana', () => {
    expect(availabilityRangeQuerySchema.safeParse({ from: '2026-12-07', to: '2026-12-07' }).success).toBe(true);
    expect(availabilityRangeQuerySchema.safeParse({ from: '2026-12-07', to: '2026-12-13', branchId: BRANCH_ID }).success).toBe(true);
  });

  it('rechaza más de siete días o un rango invertido', () => {
    expect(availabilityRangeQuerySchema.safeParse({ from: '2026-12-07', to: '2026-12-14' }).success).toBe(false);
    expect(availabilityRangeQuerySchema.safeParse({ from: '2026-12-08', to: '2026-12-07' }).success).toBe(false);
  });
});
