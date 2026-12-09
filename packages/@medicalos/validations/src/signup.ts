import { z } from 'zod';

/** Mismo formato que `isValidTenantSlug` de @medicalos/types, con el largo que se permite al registrarse. */
const SLUG_PATTERN = /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/;

export const signupSlugSchema = z.string().trim().toLowerCase()
  .min(3, 'Usa al menos 3 caracteres')
  .max(30, 'Máximo 30 caracteres')
  .regex(SLUG_PATTERN, 'Solo letras sin acentos, números y guiones; sin guion al inicio ni al final');

const name = (label: string) => z.string().trim().min(1, `Escribe ${label}`).max(100, 'Máximo 100 caracteres');

/** Registrar una clínica nueva: la persona con sesión queda como su administradora. */
export const signupClinicSchema = z.object({
  clinicName: z.string().trim().min(2, 'Escribe el nombre de la clínica').max(200, 'Máximo 200 caracteres'),
  slug:       signupSlugSchema,
  firstName:  name('tu nombre'),
  lastName:   name('tus apellidos'),
  /** Solo si el registro está restringido (SIGNUP_ACCESS_CODE) */
  accessCode: z.string().trim().max(100).optional(),
}).strict();

export type SignupClinicInput = z.infer<typeof signupClinicSchema>;
