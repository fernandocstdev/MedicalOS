'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { createPatientSchema, updatePatientSchema } from '@medicalos/validations';
import { ApiError, apiFetch, apiSend, blockedMessage } from '@/lib/api-client';
import { canSearchPatients, patientDetail, type Patient, type PatientPage, type PatientRef, type PatientSummary } from '@/lib/patients';
import { loadPatientList, type PatientList } from './load-list';

export interface PatientFormState {
  /** Valores enviados, para no perder lo capturado si hay errores */
  values?:      Record<string, string>;
  fieldErrors?: Record<string, string>;
  formError?:   string;
  /** Pacientes parecidos al que se quiere registrar, para revisarlos antes */
  duplicates?:  PatientSummary[];
  /** Los que ya se revisaron en este registro y no son la misma persona */
  ignored?:     string[];
  /** Ya quedó registrado; falta subir su fotografía */
  createdId?:   string;
  /** Por qué no se guardó la fotografía de `createdId` */
  photoError?:  string;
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

function firstErrorPerField(issues: { path: PropertyKey[]; message: string }[]) {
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
    const blocked = blockedMessage(error);
    if (blocked) return { values, formError: blocked };
    if (error.status === 409) {
      const { code, patients } = (error.body ?? {}) as { code?: string; patients?: PatientSummary[] };
      if (code === 'POSSIBLE_DUPLICATE' && patients) return { values, duplicates: patients };
      if (code === 'CURP_TAKEN') return { values, fieldErrors: { curp: 'Ya existe un paciente con esta CURP' } };
    }
    if (error.status === 403) return { values, formError: 'Tu rol no puede registrar pacientes.' };
    if (error.status === 400) {
      const errors = (error.body as { errors?: { path: string; message: string }[] } | undefined)?.errors ?? [];
      return { values, fieldErrors: firstErrorPerField(errors.map((e) => ({ path: [e.path], message: e.message }))) };
    }
  }
  throw error;
}

/** Con `withPhoto` no abre la ficha: devuelve `createdId` para que el navegador suba antes la fotografía. */
export async function createPatient(_prev: PatientFormState, formData: FormData): Promise<PatientFormState> {
  const { values, consent } = readForm(formData);
  // Lo manda el botón "Registrar de todos modos"
  const ignored = String(formData.get('ignoreDuplicates') ?? '').split(',').filter(Boolean);
  const parsed = createPatientSchema.safeParse({ ...withOptOut(values), privacyConsent: consent, ...(ignored.length > 0 ? { ignoreDuplicates: ignored } : {}) });
  if (!parsed.success) return { values, fieldErrors: firstErrorPerField(parsed.error.issues) };

  let patient: Patient;
  try {
    patient = await apiSend<Patient>('POST', '/patients', parsed.data);
  } catch (error) {
    return { ...apiErrorState(error, values), ignored };
  }
  revalidatePath('/pacientes', 'layout');
  if (formData.get('withPhoto') === 'on') return { values, createdId: patient.id };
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
  const record = `/pacientes/${id}?vista=datos`;
  if (Object.keys(changed).length === 0) redirect(record);

  const parsed = updatePatientSchema.safeParse(withOptOut(changed));
  if (!parsed.success) return { values, fieldErrors: firstErrorPerField(parsed.error.issues) };

  try {
    await apiSend<Patient>('PATCH', `/patients/${id}`, parsed.data);
  } catch (error) {
    return apiErrorState(error, values);
  }
  revalidatePath('/pacientes', 'layout');
  redirect(record);
}

/** Reemplaza las etiquetas del paciente; devuelve el motivo si no se pudo. */
export async function setPatientTags(id: string, tagIds: string[]): Promise<{ error?: string }> {
  const parsed = updatePatientSchema.safeParse({ tagIds });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? 'Revisa las etiquetas' };
  try {
    await apiSend('PATCH', `/patients/${encodeURIComponent(id)}`, parsed.data);
  } catch (error) {
    if (!(error instanceof ApiError)) throw error;
    const blocked = blockedMessage(error);
    if (blocked) return { error: blocked };
    if (error.status === 409) return { error: 'Alguna etiqueta ya no existe. Recarga la página.' };
    if (error.status === 404) return { error: 'Este paciente ya no está disponible.' };
    throw error;
  }
  revalidatePath('/pacientes', 'layout');
  return {};
}

/** Da de baja y regresa a la lista; devuelve el motivo si no se pudo. */
export async function deletePatient(id: string): Promise<{ error?: string }> {
  try {
    await apiSend('DELETE', `/patients/${id}`);
  } catch (error) {
    const blocked = blockedMessage(error);
    if (blocked) return { error: blocked };
    throw error;
  }
  revalidatePath('/pacientes', 'layout');
  redirect('/pacientes');
}

/** Lista de pacientes con el texto y los filtros de la dirección, para actualizarla sin volver a cargar la ficha abierta. */
export async function listPatients(query: string): Promise<PatientList> {
  return loadPatientList(query);
}

/** Búsqueda de pacientes activos para los selectores (mismos criterios que la lista). Al navegador solo llega lo que muestran. */
export async function searchPatients(q: string): Promise<PatientRef[]> {
  const query = q.trim();
  if (!canSearchPatients(query)) return [];
  const page = await apiFetch<PatientPage>(`/patients?${new URLSearchParams({ q: query.slice(0, 100), pageSize: '8' })}`);
  return page.items.map((item) => ({ id: item.id, firstName: item.firstName, lastName: item.lastName, phone: item.phone, detail: patientDetail(item) }));
}
