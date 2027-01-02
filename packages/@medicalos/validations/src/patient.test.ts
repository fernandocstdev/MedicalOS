import { PATIENT_TAG_COLORS } from '@medicalos/types';
import { describe, expect, it } from 'vitest';
import { createPatientSchema, listPatientsQuerySchema, patientTagSchema, updatePatientSchema, updatePatientTagSchema } from './patient';

const valid = {
  firstName: '  Ana ', lastName: 'Pérez', dateOfBirth: '1990-05-17', sex: 'FEMALE',
  curp: 'peha900517mdfrrn09', phone: '+52 55-1234-5678', email: 'ANA@Correo.mx', privacyConsent: true,
};

describe('createPatientSchema', () => {
  it('normaliza nombre, CURP, teléfono y correo', () => {
    expect(createPatientSchema.parse(valid)).toEqual({
      ...valid, firstName: 'Ana', curp: 'PEHA900517MDFRRN09', phone: '5512345678', email: 'ana@correo.mx',
    });
  });

  it('acepta CURP y correo vacíos como null', () => {
    const parsed = createPatientSchema.parse({ ...valid, curp: '', email: '' });
    expect(parsed.curp).toBeNull();
    expect(parsed.email).toBeNull();
  });

  it('exige el consentimiento de privacidad', () => {
    expect(createPatientSchema.safeParse({ ...valid, privacyConsent: false }).success).toBe(false);
    const { privacyConsent: _omit, ...without } = valid;
    expect(createPatientSchema.safeParse(without).success).toBe(false);
  });

  it.each([
    ['CURP mal formada', { curp: 'ABC' }],
    ['teléfono corto', { phone: '55 1234' }],
    ['fecha futura', { dateOfBirth: '2999-01-01' }],
    ['fecha inexistente', { dateOfBirth: '2023-02-30' }],
    ['campo desconocido', { deletedAt: '2020-01-01' }],
  ])('rechaza %s', (_label, override) => {
    expect(createPatientSchema.safeParse({ ...valid, ...override }).success).toBe(false);
  });
});

describe('updatePatientSchema', () => {
  it('permite cambios parciales y rechaza un cuerpo vacío', () => {
    expect(updatePatientSchema.parse({ phone: '55 8765 4321' })).toEqual({ phone: '5587654321' });
    expect(updatePatientSchema.safeParse({}).success).toBe(false);
  });
});

describe('listPatientsQuerySchema', () => {
  it('convierte la paginación desde query strings y limita pageSize', () => {
    expect(listPatientsQuerySchema.parse({ page: '2' })).toEqual({ page: 2, pageSize: 20 });
    expect(listPatientsQuerySchema.safeParse({ pageSize: '500' }).success).toBe(false);
  });

  it('acepta un periodo de registro abierto o cerrado, pero no invertido', () => {
    expect(listPatientsQuerySchema.parse({ registeredFrom: '2026-12-01' }).registeredFrom).toBe('2026-12-01');
    expect(listPatientsQuerySchema.safeParse({ registeredFrom: '2026-12-01', registeredTo: '2026-12-01' }).success).toBe(true);
    expect(listPatientsQuerySchema.safeParse({ registeredFrom: '2026-12-02', registeredTo: '2026-12-01' }).success).toBe(false);
  });
});

describe('patientTagSchema', () => {
  it('junta los espacios y rechaza un nombre vacío o largo', () => {
    expect(patientTagSchema.parse({ name: '  Seguro   empresa ' })).toEqual({ name: 'Seguro empresa', color: 'GRAY' });
    expect(patientTagSchema.safeParse({ name: '   ' }).success).toBe(false);
    expect(patientTagSchema.safeParse({ name: 'x'.repeat(41) }).success).toBe(false);
  });

  it('acepta los colores de @medicalos/types; al cambiarla, solo lo enviado', () => {
    expect(updatePatientTagSchema.shape.color.unwrap().options).toEqual(PATIENT_TAG_COLORS);
    expect(patientTagSchema.safeParse({ name: 'VIP', color: 'FUCSIA' }).error?.issues[0].message).toBe('Elige un color');
    expect(updatePatientTagSchema.parse({ color: 'BLUE' })).toEqual({ color: 'BLUE' });
    expect(updatePatientTagSchema.parse({ name: ' VIP ' })).toEqual({ name: 'VIP' });
  });
});

describe('mensajes en español', () => {
  it('campos vacíos dicen "Requerido" y el sexo pide elegir una opción', () => {
    const result = createPatientSchema.safeParse({ ...valid, dateOfBirth: '', phone: '', sex: '' });
    // El formulario muestra el primer error de cada campo
    const messages: Record<string, string> = {};
    for (const i of result.error!.issues) messages[String(i.path[0])] ??= i.message;
    expect(messages).toMatchObject({ dateOfBirth: 'Requerido', phone: 'Requerido', sex: 'Selecciona una opción' });
  });
});
