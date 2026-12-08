import { describe, expect, it } from 'vitest';
import { createArcoRequestSchema, listArcoRequestsQuerySchema, resolveArcoRequestSchema } from './arco';
import { createPatientSchema, updatePatientSchema } from './patient';

const PATIENT = '11111111-2b4a-4c3e-9f3a-1a2b3c4d5e6f';

describe('createArcoRequestSchema', () => {
  it('acepta una solicitud y recorta la descripción', () => {
    const parsed = createArcoRequestSchema.parse({
      patientId: PATIENT, type: 'ACCESS', receivedOn: '2026-12-08', description: '  Copia de mis datos  ',
    });
    expect(parsed.description).toBe('Copia de mis datos');
  });

  it('explica cada campo que falta', () => {
    const result = createArcoRequestSchema.safeParse({ patientId: '', type: '', receivedOn: '2026-02-30', description: ' ' });
    expect(result.error?.issues.map((issue) => [issue.path[0], issue.message])).toEqual([
      ['patientId', 'Selecciona un paciente'],
      ['type', 'Selecciona el derecho que ejerce'],
      ['receivedOn', 'Fecha inválida'],
      ['description', 'Describe lo que solicita'],
    ]);
  });
});

describe('resolveArcoRequestSchema', () => {
  it('pide la respuesta y no permite volver a pendiente', () => {
    expect(resolveArcoRequestSchema.safeParse({ status: 'DENIED', response: 'No se acreditó la identidad' }).success).toBe(true);
    expect(resolveArcoRequestSchema.safeParse({ status: 'COMPLETED', response: ' ' }).success).toBe(false);
    expect(resolveArcoRequestSchema.safeParse({ status: 'PENDING', response: 'x' }).success).toBe(false);
  });
});

describe('listArcoRequestsQuerySchema', () => {
  it('acepta filtros por estado y paciente, y nada más', () => {
    expect(listArcoRequestsQuerySchema.safeParse({ status: 'PENDING', patientId: PATIENT }).success).toBe(true);
    expect(listArcoRequestsQuerySchema.safeParse({ page: '2' }).success).toBe(false);
  });
});

describe('oposición a recordatorios en el paciente', () => {
  const base = {
    firstName: 'Ana', lastName: 'Pérez', dateOfBirth: '1990-05-17', sex: 'FEMALE', phone: '5512345678', privacyConsent: true,
  };

  it('es opcional al registrar y se puede cambiar al editar', () => {
    expect(createPatientSchema.parse(base).remindersOptOut).toBeUndefined();
    expect(createPatientSchema.parse({ ...base, remindersOptOut: true }).remindersOptOut).toBe(true);
    expect(updatePatientSchema.parse({ remindersOptOut: false })).toEqual({ remindersOptOut: false });
  });
});
