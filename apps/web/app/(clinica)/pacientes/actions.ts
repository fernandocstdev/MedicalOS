'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { createPatientSchema, updatePatientSchema } from '@medicalos/validations';
import { ApiError, apiFetch, apiSend, RATE_LIMITED_MESSAGE } from '@/lib/api-client';
import type { Patient, PatientPage, PatientSummary } from '@/lib/patients';

export interface PatientFormState {
  /** Valores enviados, para no perder lo capturado si hay errores */
  values?:      Record<string, string>;
  fieldErrors?: Record<string, string>;
  formError?:   string;
}

const FIELDS = [
  'firstName', 'lastName', 'dateOfBirth', 'sex', 'curp', 'phone', 'email',
  'address', 'occupation', 'maritalStatus', 'emergencyContactName', 'emergencyContactRelationship', 'emergencyContactPhone',
] as const;

/** La casilla de oposición viaja como texto (`'on'` o `''`) para conservarla y compararla como los demás campos. */
function readForm(formData: FormData) {
  const values: Record<string, string> = Object.fromEntries(FIELDS.map((field) => [field, String(formData.get(field) ?? '')]));
  values.remindersOptOut = formData.get('remindersOptOut') === 'on' ? 'on' : '';
  return { values, consent: formData.get('privacyConsent') === 'on' };
}

/** Pasa la casilla de oposición de texto a booleano para la validación. */
function withOptOut(values: Record<string, string>) {
  const { remindersOptOut, ...rest } = values;
  return remindersOptOut === undefined ? rest : { ...rest, remindersOptOut: remindersOptOut === 'on' };
}

function firstErrorPerField(issues: { path: (string | number)[]; message: string }[]) {
  const errors: Record<string, string> = {};
  for (const issue of issues) {
    const key = String(issue.path[0] ?? '_');
    errors[key] ??= issue.message;
  }
  return errors;
}

/** Traduce errores de la API a mensajes del formulario. */
function apiErrorState(error: unknown, values: Record<string, string>): PatientFormState {
  if (error instanceof ApiError) {
    if (error.status === 429) return { values, formError: RATE_LIMITED_MESSAGE };
    if (error.status === 409) return { values, fieldErrors: { curp: 'Ya existe un paciente con esta CURP' } };
    if (error.status === 403) return { values, formError: 'No tienes permiso o se alcanzó el límite de pacientes de tu plan.' };
    if (error.status === 400) {
      const errors = (error.body as { errors?: { path: string; message: string }[] } | undefined)?.errors ?? [];
      return { values, fieldErrors: firstErrorPerField(errors.map((e) => ({ path: [e.path], message: e.message }))) };
    }
  }
  throw error;
}

export async function createPatient(_prev: PatientFormState, formData: FormData): Promise<PatientFormState> {
  const { values, consent } = readForm(formData);
  const parsed = createPatientSchema.safeParse({ ...withOptOut(values), privacyConsent: consent });
  if (!parsed.success) return { values, fieldErrors: firstErrorPerField(parsed.error.issues) };

  let patient: Patient;
  try {
    patient = await apiSend<Patient>('POST', '/patients', parsed.data);
  } catch (error) {
    return apiErrorState(error, values);
  }
  revalidatePath('/pacientes');
  redirect(`/pacientes/${patient.id}`);
}

/**
 * Envía solo los campos que cambiaron respecto a `original`, para que la bitácora registre
 * exactamente qué se modificó.
 */
export async function updatePatient(
  id: string,
  original: Record<string, string>,
  _prev: PatientFormState,
  formData: FormData,
): Promise<PatientFormState> {
  const { values } = readForm(formData);
  const changed = Object.fromEntries(
    Object.entries(values).filter(([field, value]) => value.trim() !== (original[field] ?? '').trim()),
  );
  if (Object.keys(changed).length === 0) redirect(`/pacientes/${id}`);

  const parsed = updatePatientSchema.safeParse(withOptOut(changed));
  if (!parsed.success) return { values, fieldErrors: firstErrorPerField(parsed.error.issues) };

  try {
    await apiSend<Patient>('PATCH', `/patients/${id}`, parsed.data);
  } catch (error) {
    return apiErrorState(error, values);
  }
  revalidatePath('/pacientes');
  redirect(`/pacientes/${id}`);
}

export async function deletePatient(id: string): Promise<void> {
  await apiSend('DELETE', `/patients/${id}`);
  revalidatePath('/pacientes');
  redirect('/pacientes');
}

/** Búsqueda de pacientes activos para los selectores (mismos criterios que la lista). */
export async function searchPatients(q: string): Promise<PatientSummary[]> {
  const query = q.trim();
  if (query.length < 2) return [];
  const page = await apiFetch<PatientPage>(`/patients?${new URLSearchParams({ q: query.slice(0, 100), pageSize: '8' })}`);
  return page.items;
}
