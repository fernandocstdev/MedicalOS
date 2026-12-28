import { describe, expect, it } from 'vitest';
import { createAppointmentSchema, listAppointmentsQuerySchema, updateAppointmentSchema, updateAppointmentStatusSchema } from './appointment';

const PROVIDER = '7d1f0c0e-2b4a-4c3e-9f3a-1a2b3c4d5e6f';
const PATIENT  = '11111111-2b4a-4c3e-9f3a-1a2b3c4d5e6f';

describe('createAppointmentSchema', () => {
  it('acepta una cita con instante ISO y motivo vacío como null', () => {
    const parsed = createAppointmentSchema.parse({
      providerId: PROVIDER, patientId: PATIENT, startsAt: '2026-12-14T15:00:00.000Z', reason: ' ',
    });
    expect(parsed.reason).toBeNull();
    expect(parsed.durationMinutes).toBeUndefined();
  });

  it('acepta instantes con offset y rechaza fechas sin zona', () => {
    const base = { providerId: PROVIDER, patientId: PATIENT };
    expect(createAppointmentSchema.safeParse({ ...base, startsAt: '2026-12-14T09:00:00-06:00' }).success).toBe(true);
    expect(createAppointmentSchema.safeParse({ ...base, startsAt: '2026-12-14T09:00' }).success).toBe(false);
  });

  it('pide médico y paciente', () => {
    const result = createAppointmentSchema.safeParse({ providerId: '', patientId: '', startsAt: '2026-12-14T15:00:00Z' });
    expect(result.error?.issues.map((issue) => issue.message)).toEqual(['Selecciona un médico', 'Selecciona un paciente']);
  });
});

describe('updateAppointmentSchema', () => {
  it('acepta solo lo que cambia; vacío quita el servicio o el motivo', () => {
    expect(updateAppointmentSchema.parse({ startsAt: '2026-12-14T15:00:00Z' })).toEqual({ startsAt: '2026-12-14T15:00:00Z' });
    expect(updateAppointmentSchema.parse({ serviceId: '', reason: ' ' })).toEqual({ serviceId: null, reason: null });
  });

  it('rechaza un cambio vacío y campos que no se editan aquí', () => {
    expect(updateAppointmentSchema.safeParse({}).success).toBe(false);
    expect(updateAppointmentSchema.safeParse({ patientId: PATIENT }).success).toBe(false);
  });
});

describe('updateAppointmentStatusSchema', () => {
  it('no permite volver a "Programada"', () => {
    expect(updateAppointmentStatusSchema.safeParse({ status: 'PENDING' }).success).toBe(false);
    expect(updateAppointmentStatusSchema.parse({ status: 'CANCELLED', cancellationReason: 'Viaje' }))
      .toEqual({ status: 'CANCELLED', cancellationReason: 'Viaje' });
  });
});

describe('listAppointmentsQuerySchema', () => {
  it('pide rango salvo que se filtre por paciente', () => {
    expect(listAppointmentsQuerySchema.safeParse({}).success).toBe(false);
    expect(listAppointmentsQuerySchema.safeParse({ patientId: PATIENT }).success).toBe(true);
    expect(listAppointmentsQuerySchema.safeParse({ from: '2026-12-14', to: '2026-12-20' }).success).toBe(true);
  });

  it('rechaza rangos invertidos, incompletos o de más de 6 semanas', () => {
    expect(listAppointmentsQuerySchema.safeParse({ from: '2026-12-20', to: '2026-12-14' }).success).toBe(false);
    expect(listAppointmentsQuerySchema.safeParse({ from: '2026-12-14', patientId: PATIENT }).success).toBe(false);
    expect(listAppointmentsQuerySchema.safeParse({ from: '2026-12-01', to: '2027-01-20' }).success).toBe(false);
  });
});
