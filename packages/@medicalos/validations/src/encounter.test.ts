import { describe, expect, it } from 'vitest';
import { createVitalSignsSchema, openEncounterSchema, updateEncounterSchema, noteTemplateSchema } from './encounter';

const id = '7d1f0c0e-2b4a-4c3e-9f3a-1a2b3c4d5e6f';
const issues = (value: unknown) => createVitalSignsSchema.safeParse(value).error?.issues.map((i) => `${String(i.path[0])}: ${i.message}`);

describe('openEncounterSchema', () => {
  it('acepta cita o paciente, no ambos', () => {
    expect(openEncounterSchema.safeParse({ appointmentId: id }).success).toBe(true);
    expect(openEncounterSchema.safeParse({ patientId: id }).success).toBe(true);
    expect(openEncounterSchema.safeParse({ patientId: id, appointmentId: id }).success).toBe(false);
    expect(openEncounterSchema.safeParse({}).success).toBe(false);
  });
});

describe('createVitalSignsSchema', () => {
  it('convierte texto del formulario, con coma o punto decimal, y deja vacío como null', () => {
    expect(createVitalSignsSchema.parse({ weightKg: '72,35', heightCm: ' 170.5 ', glucose: '' }))
      .toEqual({ weightKg: 72.35, heightCm: 170.5, glucose: null });
  });
  it('rechaza fuera de rango, texto y decimales de más', () => {
    expect(issues({ weightKg: '900' })).toEqual(['weightKg: Entre 0.3 y 500 kg']);
    expect(issues({ spo2: 'abc' })).toEqual(['spo2: Escribe un número']);
    expect(issues({ heartRate: '70.5' })).toEqual(['heartRate: Número entero']);
  });
  it('pide al menos un dato y la presión completa', () => {
    expect(issues({ weightKg: '' })).toEqual(['weightKg: Captura al menos un dato']);
    expect(issues({ systolic: '120' })).toEqual(['diastolic: Falta la diastólica']);
    expect(issues({ systolic: '70', diastolic: '80' })).toEqual(['systolic: Debe ser mayor que la diastólica']);
    expect(issues({ systolic: '120', diastolic: '80' })).toBeUndefined();
  });
});

describe('updateEncounterSchema', () => {
  it('normaliza el código CIE-10', () => {
    const parse = (cie10Code: string) => updateEncounterSchema.safeParse({ diagnoses: [{ cie10Code, description: 'x', isPrimary: true }] });
    expect(parse('j069').data?.diagnoses?.[0].cie10Code).toBe('J06.9');
    expect(parse('I10').data?.diagnoses?.[0].cie10Code).toBe('I10');
    expect(parse('').data?.diagnoses?.[0].cie10Code).toBeNull();
    expect(parse('hola').success).toBe(false);
  });
  it('rechaza dos diagnósticos principales y un cuerpo vacío', () => {
    const item = { description: 'x', isPrimary: true };
    expect(updateEncounterSchema.safeParse({ diagnoses: [item, item] }).success).toBe(false);
    expect(updateEncounterSchema.safeParse({}).success).toBe(false);
  });
});

describe('noteTemplateSchema', () => {
  it('pide nombre y al menos un texto; el motivo no va en la plantilla', () => {
    expect(noteTemplateSchema.parse({ name: '  Control   sano ', plan: ' Reposo ', prognosis: '' })).toEqual({ name: 'Control sano', plan: 'Reposo', prognosis: null });
    for (const value of [{ name: 'x' }, { name: 'x', plan: '  ' }, { name: ' ', plan: 'a' }, { name: 'x', plan: 'a', reason: 'b' }]) {
      expect(noteTemplateSchema.safeParse(value).success).toBe(false);
    }
  });
});
