'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { createBranchSchema, createRoomSchema, updateBranchSchema, updateRoomSchema } from '@medicalos/validations';
import type { Branch, Room } from '@/lib/branches';
import { ApiError, apiSend, blockedMessage } from '@/lib/api-client';

export interface BranchFormState {
  values?:      Record<string, string>;
  fieldErrors?: Record<string, string>;
  formError?:   string;
  saved?:       boolean;
  /** Marca de cada alta exitosa, para vaciar el formulario aunque se agreguen dos seguidas */
  savedAt?:     number;
}

type Issue = { path: PropertyKey[]; message: string };
type ConflictBody = { code?: string; message?: string; schedules?: number; appointments?: number };

const BRANCH_FIELDS = ['name', 'address', 'phone'] as const;

function firstErrorPerField(issues: Issue[]) {
  const errors: Record<string, string> = {};
  for (const issue of issues) errors[String(issue.path[0] ?? '_')] ??= issue.message;
  return errors;
}

const plural = (count: number, singular: string, many: string) => `${count} ${count === 1 ? singular : many}`;

/** Mensaje para los errores de la API de sucursales; `null` si no es uno esperado. */
function errorMessage(error: unknown, kind: 'branch' | 'room'): { field?: string; message: string } | null {
  if (!(error instanceof ApiError)) return null;
  const body = (error.body ?? {}) as ConflictBody;
  const blocked = blockedMessage(error);
  if (blocked) return { message: blocked };
  if (error.status === 403) {
    return body.code === 'PLAN_LIMIT'
      ? { message: 'Llegaste al número de sucursales activas de tu plan. Cambia de plan o desactiva otra sucursal.' }
      : { message: 'Solo un administrador puede cambiar las sucursales.' };
  }
  if (error.status === 404) return { message: 'Ya no existe. Recarga la página.' };
  if (error.status === 409) {
    switch (body.code) {
      case 'NAME_TAKEN':
        return { field: 'name', message: kind === 'branch' ? 'Ya hay una sucursal con ese nombre' : 'Ya hay un consultorio con ese nombre en esta sucursal' };
      case 'LAST_BRANCH':
        return { message: 'Es la única sucursal activa y la clínica necesita al menos una.' };
      case 'IN_USE': {
        const uses = [
          body.schedules ? plural(body.schedules, 'turno en el horario de los médicos', 'turnos en el horario de los médicos') : null,
          body.appointments ? plural(body.appointments, 'cita próxima', 'citas próximas') : null,
        ].filter(Boolean).join(' y ');
        return { message: `Todavía tiene ${uses}. Cámbialos a otro lugar antes de desactivar${kind === 'branch' ? 'la' : 'lo'}.` };
      }
    }
  }
  if (error.status === 400) {
    const errors = (error.body as { errors?: { path: string; message: string }[] } | undefined)?.errors ?? [];
    return { field: errors[0]?.path, message: errors[0]?.message ?? 'Revisa los datos' };
  }
  return null;
}

function toState(error: unknown, kind: 'branch' | 'room', values?: Record<string, string>): BranchFormState {
  const known = errorMessage(error, kind);
  if (!known) throw error;
  return known.field ? { values, fieldErrors: { [known.field]: known.message } } : { values, formError: known.message };
}

const readBranch = (formData: FormData) =>
  Object.fromEntries(BRANCH_FIELDS.map((field) => [field, String(formData.get(field) ?? '')]));

export async function createBranch(_prev: BranchFormState, formData: FormData): Promise<BranchFormState> {
  const values = readBranch(formData);
  const parsed = createBranchSchema.safeParse(values);
  if (!parsed.success) return { values, fieldErrors: firstErrorPerField(parsed.error.issues) };

  let branch: Branch;
  try {
    branch = await apiSend<Branch>('POST', '/branches', parsed.data);
  } catch (error) {
    return toState(error, 'branch', values);
  }
  revalidatePath('/', 'layout');
  redirect(`/configuracion/sucursales/${branch.id}`);
}

export async function updateBranch(id: string, _prev: BranchFormState, formData: FormData): Promise<BranchFormState> {
  const values = readBranch(formData);
  const parsed = updateBranchSchema.safeParse(values);
  if (!parsed.success) return { values, fieldErrors: firstErrorPerField(parsed.error.issues) };

  try {
    await apiSend('PATCH', `/branches/${id}`, parsed.data);
  } catch (error) {
    return toState(error, 'branch', values);
  }
  revalidatePath('/', 'layout');
  return { values, saved: true };
}

/** Desactivar o reactivar; devuelve el motivo si la API lo impide. */
export async function setBranchActive(id: string, isActive: boolean): Promise<{ error?: string }> {
  try {
    await apiSend('PATCH', `/branches/${id}`, { isActive });
  } catch (error) {
    const known = errorMessage(error, 'branch');
    if (!known) throw error;
    return { error: known.message };
  }
  revalidatePath('/', 'layout');
  return {};
}

export async function createRoom(branchId: string, _prev: BranchFormState, formData: FormData): Promise<BranchFormState> {
  const values = { name: String(formData.get('name') ?? '') };
  const parsed = createRoomSchema.safeParse(values);
  if (!parsed.success) return { values, fieldErrors: firstErrorPerField(parsed.error.issues) };

  try {
    await apiSend<Room>('POST', `/branches/${branchId}/rooms`, parsed.data);
  } catch (error) {
    return toState(error, 'room', values);
  }
  revalidatePath('/', 'layout');
  return { savedAt: Date.now() };
}

/** Renombrar, desactivar o reactivar un consultorio. */
export async function updateRoom(
  branchId: string, roomId: string, patch: { name?: string; isActive?: boolean },
): Promise<{ error?: string }> {
  const parsed = updateRoomSchema.safeParse(patch);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? 'Revisa los datos' };
  try {
    await apiSend('PATCH', `/branches/${branchId}/rooms/${roomId}`, parsed.data);
  } catch (error) {
    const known = errorMessage(error, 'room');
    if (!known) throw error;
    return { error: known.message };
  }
  revalidatePath('/', 'layout');
  return {};
}
