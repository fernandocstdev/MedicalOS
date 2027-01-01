'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { createArcoRequestSchema, resolveArcoRequestSchema } from '@medicalos/validations';
import { ApiError, apiSend, blockedMessage } from '@/lib/api-client';
import type { ArcoRequest } from '@/lib/arco';

export interface ArcoFormState {
  values?:      Record<string, string>;
  fieldErrors?: Record<string, string>;
  formError?:   string;
}

function firstErrorPerField(issues: { path: PropertyKey[]; message: string }[]) {
  const errors: Record<string, string> = {};
  for (const issue of issues) errors[String(issue.path[0] ?? '_')] ??= issue.message;
  return errors;
}

/** Errores comunes de la API en ambos formularios; `null` si hay que propagarlo. */
function apiErrorState(error: unknown, values: Record<string, string>, notFound: string): ArcoFormState | null {
  const blocked = blockedMessage(error);
  if (blocked) return { values, formError: blocked };
  if (!(error instanceof ApiError)) return null;
  if (error.status === 403) return { values, formError: 'Solo un administrador puede gestionar solicitudes ARCO.' };
  if (error.status === 404) return { values, formError: notFound };
  if (error.status === 409) return { values, formError: 'Otra persona ya resolvió esta solicitud. Recarga la página.' };
  if (error.status === 400) {
    const body = error.body as { errors?: { path: string; message: string }[] } | undefined;
    if (body?.errors?.length) {
      return { values, fieldErrors: firstErrorPerField(body.errors.map((e) => ({ path: [e.path], message: e.message }))) };
    }
    return { values, formError: 'Revisa los datos e intenta de nuevo.' };
  }
  return null;
}

export async function createArcoRequest(_prev: ArcoFormState, formData: FormData): Promise<ArcoFormState> {
  const values = Object.fromEntries(
    ['patientId', 'type', 'receivedOn', 'description'].map((field) => [field, String(formData.get(field) ?? '')]),
  );
  const parsed = createArcoRequestSchema.safeParse(values);
  if (!parsed.success) return { values, fieldErrors: firstErrorPerField(parsed.error.issues) };

  let request: ArcoRequest;
  try {
    request = await apiSend<ArcoRequest>('POST', '/arco-requests', parsed.data);
  } catch (error) {
    // El único 400 sin errores de campo es una fecha posterior a hoy en la zona de la clínica
    if (error instanceof ApiError && error.status === 400 && !(error.body as { errors?: unknown })?.errors) {
      return { values, fieldErrors: { receivedOn: 'La fecha de recepción no puede ser posterior a hoy.' } };
    }
    const state = apiErrorState(error, values, 'El paciente ya no existe.');
    if (state) return state;
    throw error;
  }
  revalidatePath('/solicitudes-arco', 'layout');
  revalidatePath(`/pacientes/${request.patient.id}`);
  revalidatePath('/');
  redirect(`/solicitudes-arco/${request.id}`);
}

export async function resolveArcoRequest(id: string, _prev: ArcoFormState, formData: FormData): Promise<ArcoFormState> {
  const values = { status: String(formData.get('status') ?? ''), response: String(formData.get('response') ?? '') };
  const parsed = resolveArcoRequestSchema.safeParse(values);
  if (!parsed.success) return { values, fieldErrors: firstErrorPerField(parsed.error.issues) };

  let request: ArcoRequest;
  try {
    request = await apiSend<ArcoRequest>('PATCH', `/arco-requests/${encodeURIComponent(id)}/resolution`, parsed.data);
  } catch (error) {
    const state = apiErrorState(error, values, 'La solicitud ya no existe.');
    if (state) return state;
    throw error;
  }
  revalidatePath('/solicitudes-arco', 'layout');
  revalidatePath(`/pacientes/${request.patient.id}`);
  revalidatePath('/');
  return {};
}
