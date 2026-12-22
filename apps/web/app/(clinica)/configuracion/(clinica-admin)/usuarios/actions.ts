'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { inviteUserSchema, updateUserSchema } from '@medicalos/validations';
import { ApiError, apiSend, blockedMessage } from '@/lib/api-client';
import type { StaffMember } from '@/lib/users';

export interface UserFormState {
  values?:      Record<string, string>;
  fieldErrors?: Record<string, string>;
  formError?:   string;
  saved?:       boolean;
}

type Issue = { path: PropertyKey[]; message: string };

const CONFLICTS: Record<string, { field?: string; message: string }> = {
  EMAIL_TAKEN:          { field: 'email', message: 'Ya hay una persona con ese correo en la clínica' },
  ALREADY_MEMBER:       { field: 'email', message: 'Ese correo ya pertenece a la clínica en Clerk' },
  INVITATION_PENDING:   { field: 'email', message: 'Ese correo ya tiene una invitación pendiente' },
  SELF_CHANGE:          { message: 'No puedes cambiar tu propio rol ni desactivarte. Pídeselo a otro administrador.' },
  LAST_ADMIN:           { message: 'La clínica necesita al menos un administrador activo.' },
  HAS_PROVIDER_PROFILE: { message: 'Tiene perfil de médico: solo puede ser Médico o Administrador, y su invitación no se puede cancelar.' },
  NOT_PENDING:          { message: 'Ya aceptó la invitación. Recarga la página.' },
  PENDING_INVITATION:   { message: 'Todavía no acepta la invitación: cancélala en lugar de desactivar.' },
};

function firstErrorPerField(issues: Issue[]) {
  const errors: Record<string, string> = {};
  for (const issue of issues) errors[String(issue.path[0] ?? '_')] ??= issue.message;
  return errors;
}

/** Mensaje para los errores esperados de la API de usuarios; `null` si no es uno esperado. */
function errorMessage(error: unknown): { field?: string; message: string } | null {
  if (!(error instanceof ApiError)) return null;
  const blocked = blockedMessage(error);
  if (blocked) return { message: blocked };
  if (error.status === 403 && (error.body as { code?: string } | undefined)?.code === 'PLAN_LIMIT') {
    return { message: 'Llegaste al número de médicos de tu plan. Cambia de plan o desactiva a otro médico.' };
  }
  if (error.status === 403) return { message: 'Solo un administrador puede administrar al personal.' };
  if (error.status === 404) return { message: 'Esa persona ya no existe. Recarga la página.' };
  if (error.status === 502) return { message: 'No se pudo enviar la invitación. Intenta de nuevo en unos minutos.' };
  if (error.status === 409) {
    const code = (error.body as { code?: string } | undefined)?.code ?? '';
    return CONFLICTS[code] ?? { message: 'No se pudo guardar. Recarga la página e intenta de nuevo.' };
  }
  if (error.status === 400) {
    const errors = (error.body as { errors?: { path: string; message: string }[] } | undefined)?.errors ?? [];
    return { field: errors[0]?.path, message: errors[0]?.message ?? 'Revisa los datos' };
  }
  return null;
}

function toState(error: unknown, values: Record<string, string>): UserFormState {
  const known = errorMessage(error);
  if (!known) throw error;
  return known.field ? { values, fieldErrors: { [known.field]: known.message } } : { values, formError: known.message };
}

const read = (formData: FormData, fields: readonly string[]) =>
  Object.fromEntries(fields.map((field) => [field, String(formData.get(field) ?? '')]));

export async function inviteUser(_prev: UserFormState, formData: FormData): Promise<UserFormState> {
  const values = read(formData, ['firstName', 'lastName', 'email', 'role']);
  const parsed = inviteUserSchema.safeParse(values);
  if (!parsed.success) return { values, fieldErrors: firstErrorPerField(parsed.error.issues) };

  let user: StaffMember;
  try {
    user = await apiSend<StaffMember>('POST', '/users', parsed.data);
  } catch (error) {
    return toState(error, values);
  }
  revalidatePath('/', 'layout');
  redirect(`/configuracion/usuarios/${user.id}`);
}

/** Nombre, apellidos y rol; solo se envía lo que cambió. */
export async function updateUser(
  id: string, original: Record<string, string>, _prev: UserFormState, formData: FormData,
): Promise<UserFormState> {
  const values = read(formData, ['firstName', 'lastName', 'role']);
  const changed = Object.fromEntries(Object.entries(values).filter(([key, value]) => value !== original[key]));
  if (Object.keys(changed).length === 0) return { values, saved: true };

  const parsed = updateUserSchema.safeParse(changed);
  if (!parsed.success) return { values, fieldErrors: firstErrorPerField(parsed.error.issues) };
  try {
    await apiSend('PATCH', `/users/${id}`, parsed.data);
  } catch (error) {
    return toState(error, values);
  }
  revalidatePath('/', 'layout');
  return { values, saved: true };
}

type Result = { error?: string };

async function run(send: () => Promise<unknown>): Promise<Result> {
  try {
    await send();
  } catch (error) {
    const known = errorMessage(error);
    if (!known) throw error;
    return { error: known.message };
  }
  revalidatePath('/', 'layout');
  return {};
}

export async function setUserActive(id: string, isActive: boolean): Promise<Result> {
  return run(() => apiSend('PATCH', `/users/${id}`, { isActive }));
}

export async function resendInvitation(id: string): Promise<Result> {
  return run(() => apiSend('POST', `/users/${id}/invitation`));
}

export async function cancelInvitation(id: string): Promise<Result> {
  const result = await run(() => apiSend('DELETE', `/users/${id}/invitation`));
  if (result.error) return result;
  redirect('/configuracion/usuarios');
}
