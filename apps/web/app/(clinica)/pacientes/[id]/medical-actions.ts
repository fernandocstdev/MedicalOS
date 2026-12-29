'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { createAllergySchema, createMedicationSchema, updateMedicalHistorySchema } from '@medicalos/validations';
import { ApiError, apiSend, blockedMessage } from '@/lib/api-client';
import { HISTORY_FIELDS } from '@/lib/medical-record';

export interface MedicalFormState {
  values?:      Record<string, string>;
  fieldErrors?: Record<string, string>;
  formError?:   string;
  /** Se agregó: el formulario se vacía */
  added?:       number;
}

const CONFLICTS: Record<string, string> = {
  HAS_ALLERGIES:   'Tiene alergias registradas: quítalas antes de marcar que niega alergias.',
  HAS_MEDICATIONS: 'Tiene medicamentos registrados: quítalos antes de marcar que no toma ninguno.',
};

function firstErrorPerField(issues: { path: PropertyKey[]; message: string }[]) {
  const errors: Record<string, string> = {};
  for (const issue of issues) errors[String(issue.path[0] ?? '_')] ??= issue.message;
  return errors;
}

/** Mensaje para un error esperado de la API; relanza los demás. */
function errorMessage(error: unknown): string {
  if (!(error instanceof ApiError)) throw error;
  const blocked = blockedMessage(error);
  if (blocked) return blocked;
  if (error.status === 403) return 'Solo Médico, Enfermería o Administrador pueden editar la información médica.';
  if (error.status === 404) return 'Ya no existe. Recarga la página.';
  if (error.status === 409) return CONFLICTS[(error.body as { code?: string } | undefined)?.code ?? ''] ?? 'No se pudo guardar.';
  if (error.status === 400) return 'Revisa los datos.';
  throw error;
}

const read = (formData: FormData, fields: readonly string[]) =>
  Object.fromEntries(fields.map((field) => [field, String(formData.get(field) ?? '')]));

const path = (patientId: string) => `/patients/${encodeURIComponent(patientId)}/medical`;

async function addItem(
  patientId: string, kind: 'allergies' | 'medications', fields: readonly string[],
  schema: typeof createAllergySchema | typeof createMedicationSchema, formData: FormData,
): Promise<MedicalFormState> {
  const values = read(formData, fields);
  const parsed = schema.safeParse(values);
  if (!parsed.success) return { values, fieldErrors: firstErrorPerField(parsed.error.issues) };
  try {
    await apiSend('POST', `${path(patientId)}/${kind}`, parsed.data);
  } catch (error) {
    return { values, formError: errorMessage(error) };
  }
  revalidatePath(`/pacientes/${patientId}`);
  return { added: Date.now() };
}

export async function addAllergy(patientId: string, _prev: MedicalFormState, formData: FormData) {
  return addItem(patientId, 'allergies', ['substance', 'category', 'reaction', 'severity'], createAllergySchema, formData);
}

export async function addMedication(patientId: string, _prev: MedicalFormState, formData: FormData) {
  return addItem(patientId, 'medications', ['name', 'dosage'], createMedicationSchema, formData);
}

/** Quita una alergia o un medicamento (queda en el historial). Devuelve un mensaje si falla. */
export async function removeItem(patientId: string, kind: 'allergies' | 'medications', itemId: string): Promise<string | null> {
  try {
    await apiSend('DELETE', `${path(patientId)}/${kind}/${encodeURIComponent(itemId)}`);
  } catch (error) {
    return errorMessage(error);
  }
  revalidatePath(`/pacientes/${patientId}`);
  return null;
}

/** Marca o quita "niega alergias" / "no toma medicamentos". */
export async function setDenied(patientId: string, field: 'noKnownAllergies' | 'noCurrentMedications', value: boolean): Promise<string | null> {
  try {
    await apiSend('PATCH', `${path(patientId)}/history`, { [field]: value });
  } catch (error) {
    return errorMessage(error);
  }
  revalidatePath(`/pacientes/${patientId}`);
  return null;
}

/** Guarda los antecedentes; envía solo lo que cambió, para que la bitácora registre exactamente qué se modificó. */
export async function updateHistory(
  patientId: string, original: Record<string, string>, _prev: MedicalFormState, formData: FormData,
): Promise<MedicalFormState> {
  const values  = read(formData, HISTORY_FIELDS);
  const changed = Object.fromEntries(Object.entries(values).filter(([field, value]) => value.trim() !== (original[field] ?? '').trim()));
  if (Object.keys(changed).length === 0) redirect(`/pacientes/${patientId}?vista=datos`);

  const parsed = updateMedicalHistorySchema.safeParse(changed);
  if (!parsed.success) return { values, fieldErrors: firstErrorPerField(parsed.error.issues) };
  try {
    await apiSend('PATCH', `${path(patientId)}/history`, parsed.data);
  } catch (error) {
    return { values, formError: errorMessage(error) };
  }
  revalidatePath(`/pacientes/${patientId}`);
  redirect(`/pacientes/${patientId}?vista=datos`);
}
