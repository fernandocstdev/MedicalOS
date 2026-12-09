import { describe, expect, it } from 'vitest';
import { createAllergySchema, createMedicationSchema, updateMedicalHistorySchema } from './medical-history';
import { updatePatientSchema } from './patient';

describe('updateMedicalHistorySchema', () => {
  it('convierte vacíos en null y números de formulario en enteros', () => {
    expect(updateMedicalHistorySchema.parse({ bloodType: '', familyHistory: '  ', pregnancies: '2', menarcheAge: '' }))
      .toEqual({ bloodType: null, familyHistory: null, pregnancies: 2, menarcheAge: null });
  });

  it('valida rangos gineco-obstétricos y catálogos', () => {
    const result = updateMedicalHistorySchema.safeParse({ menarcheAge: '3', pregnancies: '-1', bloodType: 'C_POS' });
    expect(result.error?.issues.map((issue) => issue.message)).toEqual([
      'Selecciona una opción', 'Menarca: mínimo 6', 'Gestas: mínimo 0',
    ]);
  });

  it('rechaza un cuerpo vacío o campos desconocidos', () => {
    expect(updateMedicalHistorySchema.safeParse({}).success).toBe(false);
    expect(updateMedicalHistorySchema.safeParse({ patientId: 'x' }).success).toBe(false);
  });
});

describe('alergias y medicamentos', () => {
  it('exige sustancia y tipo; reacción y gravedad son opcionales', () => {
    expect(createAllergySchema.parse({ substance: ' Penicilina ', category: 'MEDICATION', reaction: '', severity: '' }))
      .toEqual({ substance: 'Penicilina', category: 'MEDICATION', reaction: null, severity: null });
    expect(createAllergySchema.safeParse({ substance: '', category: 'X' }).error?.issues.map((issue) => issue.message))
      .toEqual(['Escribe a qué es alérgico', 'Selecciona el tipo']);
  });

  it('exige el nombre del medicamento', () => {
    expect(createMedicationSchema.parse({ name: 'Metformina', dosage: '850 mg cada 12 h' })).toEqual({ name: 'Metformina', dosage: '850 mg cada 12 h' });
    expect(createMedicationSchema.safeParse({ name: ' ' }).success).toBe(false);
  });
});

describe('datos personales ampliados del paciente', () => {
  it('normaliza el teléfono de emergencia y guarda vacíos como null', () => {
    expect(updatePatientSchema.parse({ emergencyContactPhone: '+52 55 1234 5678', occupation: '', maritalStatus: 'MARRIED' }))
      .toEqual({ emergencyContactPhone: '5512345678', occupation: null, maritalStatus: 'MARRIED' });
  });
});
