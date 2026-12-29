'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { publishFormSchema, type PublishFormInput } from '@medicalos/validations';
import { ApiError, apiSend, blockedMessage } from '@/lib/api-client';

type Issues = { path: PropertyKey[]; message: string }[];
/** `issues`: errores por campo; `error`: lo demás */
export interface FormResult { issues?: Issues; error?: string }

/** Ejecuta el cambio y devuelve el motivo si la API lo rechaza. */
async function attempt(run: () => Promise<unknown>): Promise<FormResult> {
  try {
    await run();
  } catch (error) {
    if (!(error instanceof ApiError)) throw error;
    const blocked = blockedMessage(error);
    if (blocked) return { error: blocked };
    const errors = (error.body as { errors?: { path: string; message: string }[] } | undefined)?.errors;
    if (error.status === 400 && errors) return { issues: errors.map(({ path, message }) => ({ path: path.split('.'), message })) };
    if (error.status === 403) return { error: 'Solo un administrador puede cambiar los formularios.' };
    if (error.status === 404) return { error: 'Ya no existe. Recarga la página.' };
    if (error.status === 409) return { error: 'Otra persona cambió este formulario mientras lo editabas. No se guardó: ábrelo de nuevo para partir de su versión.' };
    throw error;
  }
  revalidatePath('/', 'layout');
  return {};
}

const pathOf = (id: string) => `/forms/${encodeURIComponent(id)}`;

export async function publishForm(id: string, input: PublishFormInput): Promise<FormResult> {
  const parsed = publishFormSchema.safeParse(input);
  if (!parsed.success) return { issues: parsed.error.issues.map(({ path, message }) => ({ path, message })) };
  const result = await attempt(() => apiSend('PUT', pathOf(id), parsed.data));
  if (result.issues || result.error) return result;
  redirect(`/configuracion/formularios/${encodeURIComponent(id)}`);
}

export async function restoreForm(id: string): Promise<FormResult> {
  return attempt(() => apiSend('POST', `${pathOf(id)}/base`));
}

export async function setFormActive(id: string, active: boolean): Promise<FormResult> {
  return attempt(() => apiSend('PATCH', pathOf(id), { active }));
}
