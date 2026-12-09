'use server';

import { signupClinicSchema, signupSlugSchema } from '@medicalos/validations';
import { accountFetch, accountSend, ApiError, RATE_LIMITED_MESSAGE } from '@/lib/api-client';
import type { CreatedClinic, SlugAvailability } from '@/lib/account';

export interface SignupFormState {
  values?:      Record<string, string>;
  fieldErrors?: Record<string, string>;
  formError?:   string;
  /** Clínica creada: el cliente activa su organización y abre su portal */
  created?:     CreatedClinic;
}

const FIELDS = ['clinicName', 'slug', 'firstName', 'lastName', 'accessCode'] as const;

const CONFLICTS: Record<string, { field?: string; message: string }> = {
  SLUG_TAKEN:         { field: 'slug', message: 'Ese subdominio ya está ocupado; elige otro' },
  EMAIL_NOT_VERIFIED: { message: 'Verifica tu correo en tu cuenta antes de registrar una clínica.' },
};

export async function registerClinic(_prev: SignupFormState, formData: FormData): Promise<SignupFormState> {
  const values = Object.fromEntries(FIELDS.map((field) => [field, String(formData.get(field) ?? '')]));
  const parsed = signupClinicSchema.safeParse({ ...values, accessCode: values.accessCode || undefined });
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of parsed.error.issues) fieldErrors[String(issue.path[0])] ??= issue.message;
    return { values, fieldErrors };
  }

  try {
    return { created: await accountSend<CreatedClinic>('POST', '/account/clinics', parsed.data) };
  } catch (error) {
    if (!(error instanceof ApiError)) throw error;
    const body = error.body as { code?: string; errors?: { path: string; message: string }[] } | undefined;
    if (error.status === 429) return { values, formError: RATE_LIMITED_MESSAGE };
    if (error.status === 403) return { values, formError: 'Llegaste al máximo de clínicas que puede registrar una cuenta. Escríbenos si necesitas más.' };
    if (error.status === 502) return { values, formError: 'No se pudo crear la clínica. Intenta de nuevo en unos minutos.' };
    if (error.status === 409) {
      const known = CONFLICTS[body?.code ?? ''] ?? { message: 'No se pudo registrar. Intenta de nuevo.' };
      return known.field ? { values, fieldErrors: { [known.field]: known.message } } : { values, formError: known.message };
    }
    if (error.status === 400) {
      const first = body?.errors?.[0];
      return first?.path ? { values, fieldErrors: { [first.path]: first.message } } : { values, formError: first?.message ?? 'Revisa los datos' };
    }
    throw error;
  }
}

/** Revisa si el subdominio está libre (mientras la persona escribe); `null` si el formato no es válido. */
export async function checkSlug(slug: string): Promise<SlugAvailability | null> {
  const parsed = signupSlugSchema.safeParse(slug);
  if (!parsed.success) return null;
  try {
    return await accountFetch<SlugAvailability>(`/account/slug-availability?slug=${encodeURIComponent(parsed.data)}`);
  } catch {
    return null;
  }
}
