'use server';

import { apiFetch } from '@/lib/api-client';
import { STATUS_TEXT, type MedicalRecord } from '@/lib/medical-record';
import { ageText, SEX_LABELS, type Patient } from '@/lib/patients';

export interface PatientBackground { age: string; allergies: string[]; noAllergies: string; medications: string; conditions: string }

/**
 * Lo que conviene saber antes de atender, para el panel del inicio. Se pide con un botón y no al cargar: cada lectura
 * queda en la bitácora a nombre de quien mira, y el inicio se actualiza solo. `null`: no se pudo leer.
 */
export async function loadBackground(patientId: string): Promise<PatientBackground | null> {
  const path = `/patients/${encodeURIComponent(patientId)}`;
  try {
    const [patient, medical] = await Promise.all([apiFetch<Patient>(path), apiFetch<MedicalRecord>(`${path}/medical`)]);
    const unlessListed = (kind: 'allergies' | 'medications', status: MedicalRecord['allergyStatus']) => STATUS_TEXT[kind][status === 'NONE' ? 'NONE' : 'UNKNOWN'];
    return {
      age:         `${ageText(patient.dateOfBirth)}, ${SEX_LABELS[patient.sex].toLowerCase()}`,
      allergies:   medical.allergies.map(({ substance }) => substance),
      noAllergies: unlessListed('allergies', medical.allergyStatus),
      medications: medical.medications.map(({ name, dosage }) => [name, dosage].filter(Boolean).join(' ')).join(', ') || unlessListed('medications', medical.medicationStatus),
      conditions:  medical.history?.chronicConditions || 'Sin registro',
    };
  } catch {
    return null;
  }
}
