import { z } from 'zod';
import { optionalText } from './patient';

const optionalEnum = <T extends [string, ...string[]]>(values: T) =>
  z.preprocess((value) => (value === '' ? null : value), z.enum(values, {
    errorMap: () => ({ message: 'Selecciona una opción' }),
  }).nullable().optional());

const count = (label: string, min: number, max: number) => z.preprocess(
  (value) => (value === '' ? null : value),
  z.coerce.number({ invalid_type_error: `${label}: escribe un número` })
    .int(`${label}: número entero`).min(min, `${label}: mínimo ${min}`).max(max, `${label}: máximo ${max}`)
    .nullable().optional(),
);

export const BLOOD_TYPES = ['A_POS', 'A_NEG', 'B_POS', 'B_NEG', 'AB_POS', 'AB_NEG', 'O_POS', 'O_NEG'] as const;
export const SUBSTANCE_USES = ['NEVER', 'FORMER', 'OCCASIONAL', 'CURRENT'] as const;
export const ALLERGY_CATEGORIES = ['MEDICATION', 'FOOD', 'ENVIRONMENTAL', 'OTHER'] as const;
export const ALLERGY_SEVERITIES = ['MILD', 'MODERATE', 'SEVERE'] as const;

/**
 * Antecedentes e información médica general de la ficha (NOM-004). Todo opcional: se guarda lo que
 * se envía y lo demás no cambia. `null` borra un dato.
 */
export const updateMedicalHistorySchema = z.object({
  bloodType:            optionalEnum([...BLOOD_TYPES]),
  /** El paciente niega alergias; no se acepta si ya tiene alergias registradas */
  noKnownAllergies:     z.boolean().optional(),
  /** No toma medicamentos; no se acepta si ya tiene medicamentos registrados */
  noCurrentMedications: z.boolean().optional(),
  familyHistory:        optionalText(2000),
  chronicConditions:    optionalText(2000),
  surgicalHistory:      optionalText(2000),
  otherPathological:    optionalText(2000),
  smoking:              optionalEnum([...SUBSTANCE_USES]),
  alcohol:              optionalEnum([...SUBSTANCE_USES]),
  nonPathological:      optionalText(2000),
  menarcheAge:          count('Menarca', 6, 25),
  pregnancies:          count('Gestas', 0, 30),
  births:               count('Partos', 0, 30),
  cesareans:            count('Cesáreas', 0, 30),
  abortions:            count('Abortos', 0, 30),
  gynecoObstetricNotes: optionalText(2000),
  notes:                optionalText(2000),
}).strict().refine((value) => Object.keys(value).length > 0, 'Sin cambios');

export const createAllergySchema = z.object({
  substance: z.string().trim().min(1, 'Escribe a qué es alérgico').max(200, 'Máximo 200 caracteres'),
  category:  z.enum(ALLERGY_CATEGORIES, { errorMap: () => ({ message: 'Selecciona el tipo' }) }),
  reaction:  optionalText(300),
  severity:  optionalEnum([...ALLERGY_SEVERITIES]),
}).strict();

export const createMedicationSchema = z.object({
  name:   z.string().trim().min(1, 'Escribe el medicamento').max(200, 'Máximo 200 caracteres'),
  dosage: optionalText(200),
}).strict();

export type UpdateMedicalHistoryInput = z.infer<typeof updateMedicalHistorySchema>;
export type CreateAllergyInput        = z.infer<typeof createAllergySchema>;
export type CreateMedicationInput     = z.infer<typeof createMedicationSchema>;
