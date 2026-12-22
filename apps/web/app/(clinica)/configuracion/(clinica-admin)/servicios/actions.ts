'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { createServiceSchema, updateServiceSchema } from '@medicalos/validations';
import { ApiError, apiSend, blockedMessage } from '@/lib/api-client';
import { setupHref } from '@/lib/onboarding';
import type { Service } from '@/lib/services';

export interface ServiceFormState {
  values?:      Record<string, string>;
  fieldErrors?: Record<string, string>;
  formError?:   string;
  saved?:       boolean;
}

const FIELDS = ['name', 'description', 'durationMinutes', 'price'] as const;

function firstErrorPerField(issues: { path: PropertyKey[]; message: string }[]) {
  const errors: Record<string, string> = {};
  for (const issue of issues) errors[String(issue.path[0] ?? '_')] ??= issue.message;
  return errors;
}

/** Campos del formulario; los médicos llegan como varias casillas `providerIds`. */
function readForm(formData: FormData) {
  const values = Object.fromEntries(FIELDS.map((field) => [field, String(formData.get(field) ?? '')]));
  const providerIds = formData.getAll('providerIds').map(String);
  return { values: { ...values, providerIds: providerIds.join(',') }, input: { ...values, providerIds } };
}

function errorState(error: unknown, values: Record<string, string>): ServiceFormState {
  if (!(error instanceof ApiError)) throw error;
  const blocked = blockedMessage(error);
  if (blocked) return { values, formError: blocked };
  if (error.status === 403) return { values, formError: 'Solo un administrador puede cambiar los servicios.' };
  if (error.status === 404) return { values, formError: 'El servicio ya no existe. Recarga la página.' };
  if (error.status === 409) return { values, fieldErrors: { name: 'Ya hay un servicio con ese nombre' } };
  if (error.status === 400) {
    const errors = (error.body as { errors?: { path: string; message: string }[] } | undefined)?.errors ?? [];
    return { values, fieldErrors: firstErrorPerField(errors.map((e) => ({ path: [e.path.split('.')[0]], message: e.message }))) };
  }
  throw error;
}

/** Crea el servicio: devuelve los errores para el formulario, o `null` si se creó. */
async function insertService(formData: FormData): Promise<ServiceFormState | null> {
  const { values, input } = readForm(formData);
  const parsed = createServiceSchema.safeParse(input);
  if (!parsed.success) return { values, fieldErrors: firstErrorPerField(parsed.error.issues) };

  try {
    await apiSend<Service>('POST', '/services', parsed.data);
  } catch (error) {
    return errorState(error, values);
  }
  revalidatePath('/', 'layout');
  return null;
}

export async function createService(_prev: ServiceFormState, formData: FormData): Promise<ServiceFormState> {
  const errors = await insertService(formData);
  if (errors) return errors;
  redirect('/configuracion/servicios');
}

/** Configuración inicial: se queda en el paso, por si hay más servicios que agregar. */
export async function createServiceInSetup(_prev: ServiceFormState, formData: FormData): Promise<ServiceFormState> {
  const errors = await insertService(formData);
  if (errors) return errors;
  redirect(setupHref('servicios'));
}

/** Envía solo lo que cambió, para que la bitácora registre exactamente qué se modificó. */
export async function updateService(
  id: string, original: Service, _prev: ServiceFormState, formData: FormData,
): Promise<ServiceFormState> {
  const { values, input } = readForm(formData);
  const parsed = createServiceSchema.safeParse(input);
  if (!parsed.success) return { values, fieldErrors: firstErrorPerField(parsed.error.issues) };

  const next = parsed.data;
  const changes: Record<string, unknown> = {};
  if (next.name !== original.name) changes.name = next.name;
  if ((next.description ?? null) !== original.description) changes.description = next.description ?? null;
  if (next.durationMinutes !== original.durationMinutes) changes.durationMinutes = next.durationMinutes;
  if (next.price.toFixed(2) !== original.price) changes.price = next.price;
  if ([...next.providerIds].sort().join() !== [...original.providerIds].sort().join()) changes.providerIds = next.providerIds;
  if (Object.keys(changes).length === 0) return { values, saved: true };

  try {
    await apiSend('PATCH', `/services/${id}`, updateServiceSchema.parse(changes));
  } catch (error) {
    return errorState(error, values);
  }
  revalidatePath('/', 'layout');
  return { values, saved: true };
}

export async function setServiceActive(id: string, isActive: boolean): Promise<{ error?: string }> {
  try {
    await apiSend('PATCH', `/services/${id}`, { isActive });
  } catch (error) {
    const state = errorState(error, {});
    return { error: state.formError ?? 'No se pudo guardar.' };
  }
  revalidatePath('/', 'layout');
  return {};
}
