import type { RecordStatus } from './patients';

export type BloodType = 'A_POS' | 'A_NEG' | 'B_POS' | 'B_NEG' | 'AB_POS' | 'AB_NEG' | 'O_POS' | 'O_NEG';
export type SubstanceUse = 'NEVER' | 'FORMER' | 'OCCASIONAL' | 'CURRENT';
export type AllergyCategory = 'MEDICATION' | 'FOOD' | 'ENVIRONMENTAL' | 'OTHER';
export type AllergySeverity = 'MILD' | 'MODERATE' | 'SEVERE';

type PersonName = { firstName: string; lastName: string } | null;

export interface MedicalHistory {
  bloodType:            BloodType | null;
  noKnownAllergies:     boolean;
  noCurrentMedications: boolean;
  familyHistory:        string | null;
  chronicConditions:    string | null;
  surgicalHistory:      string | null;
  otherPathological:    string | null;
  smoking:              SubstanceUse | null;
  alcohol:              SubstanceUse | null;
  nonPathological:      string | null;
  menarcheAge:          number | null;
  pregnancies:          number | null;
  births:               number | null;
  cesareans:            number | null;
  abortions:            number | null;
  gynecoObstetricNotes: string | null;
  notes:                string | null;
  updatedAt:            string;
  updatedBy:            PersonName;
}

export interface Allergy {
  id:        string;
  substance: string;
  category:  AllergyCategory;
  reaction:  string | null;
  severity:  AllergySeverity | null;
  createdAt: string;
  createdBy: PersonName;
  removedAt?: string | null;
}

export interface Medication {
  id:        string;
  name:      string;
  dosage:    string | null;
  createdAt: string;
  createdBy: PersonName;
  removedAt?: string | null;
}

/** `GET /patients/:id/medical` (solo Médico, Enfermería y Administrador). */
export interface MedicalRecord {
  history:          MedicalHistory | null;
  allergyStatus:    RecordStatus;
  medicationStatus: RecordStatus;
  allergies:        Allergy[];
  medications:      Medication[];
}

export const BLOOD_TYPE_LABELS: Record<BloodType, string> = {
  A_POS: 'A+', A_NEG: 'A−', B_POS: 'B+', B_NEG: 'B−', AB_POS: 'AB+', AB_NEG: 'AB−', O_POS: 'O+', O_NEG: 'O−',
};

export const SUBSTANCE_USE_LABELS: Record<SubstanceUse, string> = {
  NEVER: 'Nunca', FORMER: 'Lo dejó', OCCASIONAL: 'Ocasional', CURRENT: 'Actual',
};

export const ALLERGY_CATEGORY_LABELS: Record<AllergyCategory, string> = {
  MEDICATION: 'Medicamento', FOOD: 'Alimento', ENVIRONMENTAL: 'Ambiental', OTHER: 'Otro',
};

export const ALLERGY_SEVERITY_LABELS: Record<AllergySeverity, string> = {
  MILD: 'Leve', MODERATE: 'Moderada', SEVERE: 'Grave',
};

/** Campos de texto de los antecedentes, en el orden de la historia clínica (NOM-004). */
export const HISTORY_TEXT_FIELDS = [
  ['familyHistory', 'Heredofamiliares', 'Diabetes, hipertensión, cáncer, cardiopatías en la familia…'],
  ['chronicConditions', 'Enfermedades crónicas', 'Diabetes, hipertensión, asma, tiroides…'],
  ['surgicalHistory', 'Cirugías', 'Procedimiento y año'],
  ['otherPathological', 'Hospitalizaciones, traumatismos y transfusiones', ''],
  ['nonPathological', 'Hábitos y estilo de vida', 'Alimentación, actividad física, otras sustancias, vivienda…'],
] as const;

export const OBSTETRIC_FIELDS = [
  ['menarcheAge', 'Menarca (edad)', 6, 25],
  ['pregnancies', 'Gestas', 0, 30],
  ['births', 'Partos', 0, 30],
  ['cesareans', 'Cesáreas', 0, 30],
  ['abortions', 'Abortos', 0, 30],
] as const;

/** Resumen de una lista con su estado: "Niega alergias", "No se ha preguntado"… */
export const STATUS_TEXT = {
  allergies:   { NONE: 'Niega alergias', UNKNOWN: 'No se ha preguntado' },
  medications: { NONE: 'No toma medicamentos', UNKNOWN: 'No se ha preguntado' },
} as const;

/** Campos del formulario de antecedentes (los envía `updateHistory`). */
export const HISTORY_FIELDS = [
  'bloodType', 'familyHistory', 'chronicConditions', 'surgicalHistory', 'otherPathological', 'smoking', 'alcohol',
  'nonPathological', 'menarcheAge', 'pregnancies', 'births', 'cesareans', 'abortions', 'gynecoObstetricNotes', 'notes',
] as const;

/** Antecedentes como texto, para el formulario y para comparar qué cambió. */
export function historyFormValues(history: MedicalHistory | null): Record<string, string> {
  return Object.fromEntries(HISTORY_FIELDS.map((field) => {
    const value = history?.[field];
    return [field, value === null || value === undefined ? '' : String(value)];
  }));
}
