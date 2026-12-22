'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { clinicSettingsSchema, updateBranchSchema } from '@medicalos/validations';
import { ApiError, apiSend, blockedMessage } from '@/lib/api-client';
import { setupHref } from '@/lib/onboarding';

export interface ClinicStepState {
  values?:      Record<string, string>;
  fieldErrors?: Record<string, string>;
  formError?:   string;
}

const FIELDS = ['address', 'phone', 'timezone'] as const;

/** Domicilio y teléfono de la sucursal principal, y la zona horaria de la clínica. */
export async function saveClinicStep(
  branchId: string, currentTimezone: string, _prev: ClinicStepState, formData: FormData,
): Promise<ClinicStepState> {
  const values = Object.fromEntries(FIELDS.map((field) => [field, String(formData.get(field) ?? '')]));
  const branch = updateBranchSchema.safeParse({ address: values.address, phone: values.phone });
  // Sin cambio de zona no se valida contra la lista: una clínica dada de alta con el script puede tener otra
  const settings = values.timezone === currentTimezone ? null : clinicSettingsSchema.safeParse({ timezone: values.timezone });

  const fieldErrors: Record<string, string> = {};
  // En Sucursales es opcional; aquí es lo que da por terminado el paso (que también se puede saltar)
  if (!values.address.trim()) fieldErrors.address = 'Escribe el domicilio';
  for (const issue of [...(branch.error?.issues ?? []), ...(settings?.error?.issues ?? [])]) {
    fieldErrors[String(issue.path[0])] ??= issue.message;
  }
  if (!branch.success || Object.keys(fieldErrors).length > 0) return { values, fieldErrors };

  try {
    if (settings?.success) await apiSend('PATCH', '/clinic/settings', settings.data);
    await apiSend('PATCH', `/branches/${branchId}`, branch.data);
  } catch (error) {
    if (!(error instanceof ApiError)) throw error;
    const blocked = blockedMessage(error);
    if (blocked) return { values, formError: blocked };
    if (error.status === 403) return { values, formError: 'Solo un administrador puede cambiar estos datos.' };
    if (error.status === 404) return { values, formError: 'La sucursal ya no existe. Recarga la página.' };
    if (error.status === 409) return { values, fieldErrors: { timezone: 'Ya hay citas agendadas: cambiar la zona las movería de hora' } };
    throw error;
  }
  revalidatePath('/', 'layout');
  redirect(setupHref('consulta'));
}

/** Termina el asistente o lo deja para después; lo que falte queda en "Primeros pasos". */
export async function finishSetup(formData: FormData): Promise<void> {
  await apiSend('POST', '/clinic/onboarding/completion');
  redirect(formData.get('destino') === 'equipo' ? '/configuracion/usuarios/nuevo' : '/');
}

export async function hideSetupList(): Promise<void> {
  await apiSend('POST', '/clinic/onboarding/hidden-list');
  revalidatePath('/');
}
