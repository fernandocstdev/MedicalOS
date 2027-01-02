'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { createAddendumSchema, createDentalEntrySchema, createVitalSignsSchema, noteTemplateSchema, updateEncounterSchema, VITAL_NAMES, type z } from '@medicalos/validations';
import { ApiError, apiFetch, apiSend, blockedMessage } from '@/lib/api-client';
import type { FormChanges } from '@/lib/specialty-form';
import { REQUIRED_LABELS, type Diagnosis, type Encounter, type EncounterNote, type NoteFieldName, type NoteTemplate } from '@/lib/encounters';

const MESSAGES: Record<string, string> = {
  APPOINTMENT_CLOSED:  'La cita está cancelada o el paciente no asistió.',
  SIGNED:              'La consulta ya está firmada. Recarga la página; las correcciones van en una adenda.',
  ENCOUNTER_CANCELLED: 'La consulta se canceló. Recarga la página.',
  HAS_DOCUMENTS:       'Ya emitiste documentos en esta consulta. Cancélalos primero, desde Documentos emitidos.',
  NOT_SIGNED:          'La consulta aún no está firmada: corrige la nota directamente.',
  NO_PROVIDER_PROFILE: 'Solo quien tiene perfil de médico puede iniciar una consulta.',
  NOT_YOUR_ENCOUNTER:  'Solo el profesional que atiende puede hacer esto.',
  ALREADY_RECORDED:    'Ya está registrado en el odontograma.',
  LATER_CHANGES:       'Algo registrado después en esa pieza lo reemplazó. Quita primero lo más reciente.',
  OTHER_ENCOUNTER:     'Se registró en otra consulta y ya no se puede deshacer desde esta.',
  NAME_TAKEN:          'Ya tienes una plantilla con ese nombre.',
  TEMPLATE_LIMIT:      'Ya tienes 50 plantillas. Elimina alguna para guardar otra.',
  CONFIDENTIAL:        'La especialidad es confidencial: solo la ven sus profesionales.',
};

/** Mensaje para un error esperado de la API; relanza los demás. */
function errorMessage(error: unknown): string {
  if (!(error instanceof ApiError)) throw error;
  const blocked = blockedMessage(error);
  if (blocked) return blocked;
  const body = error.body as { code?: string; missing?: string[]; teeth?: number[] } | undefined;
  if (body?.code === 'INCOMPLETE') return `Falta para completar la consulta: ${(body.missing ?? []).map((field) => REQUIRED_LABELS[field] ?? field).join(', ')}.`;
  if (body?.code === 'TOOTH_STATE') return `No aplica a ${body.teeth?.length === 1 ? 'la pieza' : 'las piezas'} ${(body.teeth ?? []).join(', ')} como está${body.teeth?.length === 1 ? '' : 'n'} en el odontograma.`;
  if (body?.code && MESSAGES[body.code]) return MESSAGES[body.code];
  if (error.status === 403) return 'Tu rol no puede hacer esto.';
  if (error.status === 404) return 'Ya no existe. Recarga la página.';
  if (error.status === 400) return 'Revisa los datos.';
  throw error;
}

const path = (id: string) => `/encounters/${encodeURIComponent(id)}`;

function refresh(encounter: Encounter) {
  revalidatePath(`/consultas/${encounter.id}`);
  revalidatePath(`/pacientes/${encounter.patient.id}`);
  revalidatePath('/agenda', 'layout');
}

/** Abre la consulta de una cita o de un paciente sin cita y va a ella. */
export async function openEncounter(input: { appointmentId: string } | { patientId: string }): Promise<string> {
  let encounter: Encounter;
  try {
    encounter = await apiSend<Encounter>('POST', '/encounters', input);
  } catch (error) {
    return errorMessage(error);
  }
  refresh(encounter);
  redirect(`/consultas/${encounter.id}`);
}

export type NoteChanges = Partial<Record<NoteFieldName, string>> & { diagnoses?: Diagnosis[]; form?: FormChanges };

export interface NoteResult {
  ok:           boolean;
  error?:       string;
  /** Por campo: `plan`, `diagnoses.0.cie10Code`, `form.waist_cm` */
  fieldErrors?: Record<string, string>;
}

/** Guarda solo lo que cambió, para que la bitácora registre exactamente qué campos se modificaron. */
export async function saveNote(id: string, changes: NoteChanges): Promise<NoteResult> {
  if (Object.keys(changes).length === 0) return { ok: true };
  const parsed = updateEncounterSchema.safeParse(changes);
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of parsed.error.issues) fieldErrors[issue.path.join('.') || '_'] ??= issue.message;
    return { ok: false, fieldErrors, error: fieldErrors._ ?? 'Revisa los campos marcados.' };
  }
  try {
    refresh(await apiSend<Encounter>('PATCH', path(id), parsed.data));
  } catch (error) {
    // El formulario de la especialidad lo valida la API, con la versión de la consulta
    const errors = error instanceof ApiError && error.status === 400 ? (error.body as { errors?: { path: string; message: string }[] } | undefined)?.errors : undefined;
    if (errors?.length) return { ok: false, fieldErrors: Object.fromEntries(errors.map((item) => [item.path, item.message])), error: 'Revisa los campos marcados.' };
    return { ok: false, error: errorMessage(error) };
  }
  return { ok: true };
}

/** Completa la consulta: firma la nota ya guardada. */
export async function completeEncounter(id: string): Promise<NoteResult> {
  try {
    refresh(await apiSend<Encounter>('POST', `${path(id)}/signature`));
  } catch (error) {
    return { ok: false, error: errorMessage(error) };
  }
  return { ok: true };
}

/** Cancela un borrador y regresa a su cita, o a la ficha si no tenía. Devuelve un mensaje si falla. */
export async function cancelEncounter(id: string, { appointmentId, patientId }: { appointmentId: string | null; patientId: string }): Promise<string> {
  try {
    refresh(await apiSend<Encounter>('POST', `${path(id)}/cancellation`));
  } catch (error) {
    return errorMessage(error);
  }
  redirect(appointmentId ? `/agenda/citas/${encodeURIComponent(appointmentId)}` : `/pacientes/${encodeURIComponent(patientId)}`);
}

/** La nota de otra consulta, para partir de ella. Se pide al abrirla: cada lectura queda en la bitácora. */
export async function loadNote(id: string): Promise<{ note?: EncounterNote; error?: string }> {
  try {
    const { note } = await apiFetch<Encounter>(path(id));
    return note ? { note } : { error: 'No tienes permiso para ver esa consulta.' };
  } catch (error) {
    return { error: errorMessage(error) };
  }
}

/** Guarda una plantilla, o reemplaza la de `id`. Devuelve un mensaje si falla. */
export async function saveTemplate(encounterId: string, input: z.input<typeof noteTemplateSchema>, id?: string): Promise<string | null> {
  const parsed = noteTemplateSchema.safeParse(input);
  if (!parsed.success) return `${parsed.error.issues[0].message}.`;
  try {
    await apiSend<NoteTemplate>(id ? 'PUT' : 'POST', id ? `/note-templates/${encodeURIComponent(id)}` : '/note-templates', parsed.data);
  } catch (error) {
    return errorMessage(error);
  }
  revalidatePath(`/consultas/${encounterId}`);
  return null;
}

export async function removeTemplate(encounterId: string, id: string): Promise<string | null> {
  try {
    await apiSend('DELETE', `/note-templates/${encodeURIComponent(id)}`);
  } catch (error) {
    return errorMessage(error);
  }
  revalidatePath(`/consultas/${encounterId}`);
  return null;
}

export interface EncounterFormState {
  values?:      Record<string, string>;
  fieldErrors?: Record<string, string>;
  formError?:   string;
  /** Se agregó: el formulario se vacía */
  added?:       number;
}

async function addItem(
  endpoint: string, fields: readonly string[], schema: typeof createVitalSignsSchema | typeof createAddendumSchema, formData: FormData,
): Promise<EncounterFormState> {
  const values = Object.fromEntries(fields.map((field) => [field, String(formData.get(field) ?? '')]));
  const parsed = schema.safeParse(values);
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of parsed.error.issues) fieldErrors[String(issue.path[0] ?? '_')] ??= issue.message;
    return { values, fieldErrors };
  }
  try {
    refresh(await apiSend<Encounter>('POST', endpoint, parsed.data));
  } catch (error) {
    return { values, formError: errorMessage(error) };
  }
  return { added: Date.now() };
}

export async function addVitalSigns(id: string, _prev: EncounterFormState, formData: FormData) {
  return addItem(`${path(id)}/vital-signs`, VITAL_NAMES, createVitalSignsSchema, formData);
}

export async function addAddendum(id: string, _prev: EncounterFormState, formData: FormData) {
  return addItem(`${path(id)}/addenda`, ['reason', 'content'], createAddendumSchema, formData);
}

/** Quita una toma de signos vitales. Devuelve un mensaje si falla. */
export async function removeVitalSigns(id: string, vitalSignsId: string): Promise<string | null> {
  try {
    refresh(await apiSend<Encounter>('DELETE', `${path(id)}/vital-signs/${encodeURIComponent(vitalSignsId)}`));
  } catch (error) {
    return errorMessage(error);
  }
  return null;
}

/** Registra algo en el odontograma. Devuelve un mensaje si falla. */
export async function addDentalEntry(id: string, input: z.input<typeof createDentalEntrySchema>): Promise<string | null> {
  const parsed = createDentalEntrySchema.safeParse(input);
  if (!parsed.success) return `${parsed.error.issues[0].message}.`;
  try {
    refresh(await apiSend<Encounter>('POST', `${path(id)}/dental-chart`, parsed.data));
  } catch (error) {
    return errorMessage(error);
  }
  return null;
}

/** `undo`: quitar lo de esta consulta · `close`: ya no aplica · `reopen`: deshacer ese cierre */
export type DentalChange = 'undo' | 'close' | 'reopen';

export async function changeDentalEntry(id: string, entryId: string, change: DentalChange): Promise<string | null> {
  const entry = `${path(id)}/dental-chart/${encodeURIComponent(entryId)}`;
  try {
    refresh(await apiSend<Encounter>(change === 'close' ? 'POST' : 'DELETE', change === 'undo' ? entry : `${entry}/closure`));
  } catch (error) {
    return errorMessage(error);
  }
  return null;
}
