'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import {
  createProviderSchema,
  createScheduleBlockSchema,
  updateProviderSchema,
  weeklyScheduleSchema,
} from '@medicalos/validations';
import { doctorName, type Provider, type ScheduleInterval } from '@/lib/agenda';
import { setupHref } from '@/lib/onboarding';
import { getMe } from '@/lib/session';
import { ApiError, apiFetch, apiSend, blockedMessage } from '@/lib/api-client';

export interface FormState {
  values?:      Record<string, string>;
  fieldErrors?: Record<string, string>;
  formError?:   string;
  saved?:       boolean;
  /** Marca de cada guardado exitoso, para reiniciar el formulario aunque se guarde dos veces seguidas */
  savedAt?:     number;
}

type Issue = { path: PropertyKey[]; message: string };

/** Primer error de cada campo; `depth` 2 conserva el índice de un arreglo (`intervals.3`). */
function firstErrorPerField(issues: Issue[], depth = 1) {
  const errors: Record<string, string> = {};
  for (const issue of issues) errors[issue.path.slice(0, depth).join('.') || '_'] ??= issue.message;
  return errors;
}

function apiIssues(error: ApiError): Issue[] {
  const errors = (error.body as { errors?: { path: string; message: string }[] } | undefined)?.errors ?? [];
  return errors.map((e) => ({ path: e.path.split('.'), message: e.message }));
}

const readValues = (formData: FormData, fields: readonly string[]) =>
  Object.fromEntries(fields.map((field) => [field, String(formData.get(field) ?? '')]));

/** Traduce los errores de la API de médicos a mensajes del formulario. */
function providerErrorState(error: unknown, values: Record<string, string>): FormState {
  if (error instanceof ApiError) {
    const blocked = blockedMessage(error);
    if (blocked) return { values, formError: blocked };
    if (error.status === 409) {
      const message = String((error.body as { message?: string } | undefined)?.message ?? '');
      return message.includes('license')
        ? { values, fieldErrors: { licenseNumber: 'Ya hay un médico con esta cédula' } }
        : { values, fieldErrors: { userId: 'Este usuario ya tiene perfil de médico' } };
    }
    if (error.status === 403) return { values, formError: 'No tienes permiso o llegaste al número de médicos de tu plan. Puedes cambiarlo en Configuración → Plan.' };
    if (error.status === 404) return { values, fieldErrors: { userId: 'El usuario ya no está activo' } };
    if (error.status === 400) return { values, fieldErrors: firstErrorPerField(apiIssues(error)) };
  }
  throw error;
}

const PROFILE_FIELDS = ['specialty', 'licenseNumber', 'degreeInstitution', 'defaultDuration'] as const;

/** Da de alta el perfil: devuelve su id, o los errores para el formulario. */
async function insertProvider(values: Record<string, string>): Promise<{ id: string } | FormState> {
  const parsed = createProviderSchema.safeParse(values);
  if (!parsed.success) return { values, fieldErrors: firstErrorPerField(parsed.error.issues) };

  try {
    const { id } = await apiSend<{ id: string }>('POST', '/providers', parsed.data);
    revalidatePath('/agenda', 'layout');
    return { id };
  } catch (error) {
    return providerErrorState(error, values);
  }
}

export async function createProvider(_prev: FormState, formData: FormData): Promise<FormState> {
  const result = await insertProvider(readValues(formData, ['userId', ...PROFILE_FIELDS]));
  if (!('id' in result)) return result;
  redirect(`/agenda/medicos/${result.id}`);
}

/** Configuración inicial: quien registró la clínica también da consulta. */
export async function createOwnProvider(_prev: FormState, formData: FormData): Promise<FormState> {
  const { user } = await getMe();
  const result = await insertProvider({ ...readValues(formData, PROFILE_FIELDS), userId: user.id });
  if (!('id' in result)) {
    // Aquí no hay selector de usuario donde mostrar ese error
    return result.fieldErrors?.userId ? { ...result, formError: result.fieldErrors.userId } : result;
  }
  redirect(setupHref('horario'));
}

/** Envía solo lo que cambió, para que la bitácora registre exactamente qué se modificó. */
export async function updateProvider(
  id: string,
  original: Record<string, string>,
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const values  = readValues(formData, PROFILE_FIELDS);
  const changed = Object.fromEntries(Object.entries(values).filter(([field, value]) => value.trim() !== original[field]));
  if (Object.keys(changed).length === 0) return { values, saved: true };

  const parsed = updateProviderSchema.safeParse(changed);
  if (!parsed.success) return { values, fieldErrors: firstErrorPerField(parsed.error.issues) };

  try {
    await apiSend('PATCH', `/providers/${id}`, parsed.data);
  } catch (error) {
    return providerErrorState(error, values);
  }
  revalidatePath('/agenda', 'layout');
  return { values, saved: true };
}

export interface ScheduleState {
  /** Errores por renglón: `intervals.3` → mensaje */
  fieldErrors?: Record<string, string>;
  formError?:   string;
  saved?:       boolean;
}

export async function saveSchedule(id: string, intervals: ScheduleInterval[]): Promise<ScheduleState> {
  const parsed = weeklyScheduleSchema.safeParse({ intervals });
  if (!parsed.success) return { fieldErrors: firstErrorPerField(parsed.error.issues, 2) };

  try {
    await apiSend('PUT', `/providers/${id}/schedule`, parsed.data);
  } catch (error) {
    const blocked = blockedMessage(error);
    if (blocked) return { formError: blocked };
    if (error instanceof ApiError && error.status === 403) return { formError: 'No tienes permiso para editar este horario.' };
    if (error instanceof ApiError && error.status === 400) return { fieldErrors: firstErrorPerField(apiIssues(error), 2) };
    if (error instanceof ApiError && error.status === 409) return roomTakenState(error);
    throw error;
  }
  revalidatePath('/agenda', 'layout');
  return { saved: true };
}

type RoomConflict = { index: number; providerId: string; startTime: string; endTime: string };

/** Consultorio ocupado por otro médico: el error va en cada turno que choca, con quién y a qué hora. */
async function roomTakenState(error: ApiError): Promise<ScheduleState> {
  const conflicts = (error.body as { conflicts?: RoomConflict[] } | undefined)?.conflicts ?? [];
  if (conflicts.length === 0) {
    return { formError: 'Otro médico acaba de ocupar uno de esos consultorios a esa hora. Revisa el horario y vuelve a guardar.' };
  }
  const providers = await apiFetch<Provider[]>('/providers');
  const fieldErrors: Record<string, string> = {};
  for (const { index, providerId, startTime, endTime } of conflicts) {
    const other = providers.find((provider) => provider.id === providerId);
    fieldErrors[`intervals.${index}`] ??=
      `El consultorio lo ocupa ${other ? doctorName(other) : 'otro médico'} de ${startTime} a ${endTime}.`;
  }
  return { fieldErrors };
}

export async function addBlock(id: string, _prev: FormState, formData: FormData): Promise<FormState> {
  const values = readValues(formData, ['startsAt', 'endsAt', 'reason']);
  const parsed = createScheduleBlockSchema.safeParse(values);
  if (!parsed.success) return { values, fieldErrors: firstErrorPerField(parsed.error.issues) };

  try {
    await apiSend('POST', `/providers/${id}/blocks`, parsed.data);
  } catch (error) {
    const blocked = blockedMessage(error);
    if (blocked) return { values, formError: blocked };
    if (error instanceof ApiError && error.status === 403) return { values, formError: 'No tienes permiso para bloquear esta agenda.' };
    if (error instanceof ApiError && error.status === 400) return { values, fieldErrors: firstErrorPerField(apiIssues(error)) };
    throw error;
  }
  revalidatePath('/agenda', 'layout');
  return { saved: true, savedAt: Date.now() };
}

export async function deleteBlock(id: string, blockId: string): Promise<{ error?: string }> {
  try {
    await apiSend('DELETE', `/providers/${id}/blocks/${blockId}`);
  } catch (error) {
    const blocked = blockedMessage(error);
    if (blocked) return { error: blocked };
    throw error;
  }
  revalidatePath('/agenda', 'layout');
  return {};
}
