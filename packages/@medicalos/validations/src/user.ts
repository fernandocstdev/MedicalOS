import { z } from 'zod';

const name = (label: string) => z.string().trim().min(1, `Escribe ${label}`).max(100, 'Máximo 100 caracteres');

/** Igual que `USER_ROLES` de @medicalos/types (el paquete de validaciones no depende de él). */
export const userRoleSchema = z.enum(['CLINIC_ADMIN', 'DOCTOR', 'RECEPTIONIST', 'ASSISTANT', 'NURSE', 'ACCOUNTANT'], { errorMap: () => ({ message: 'Elige un rol' }) });

const userFields = {
  firstName: name('el nombre'),
  lastName:  name('los apellidos'),
  role:      userRoleSchema,
};

/** Invitar a una persona del equipo: recibe un correo de Clerk para crear su cuenta o entrar. */
export const inviteUserSchema = z.object({
  ...userFields,
  email: z.string().trim().toLowerCase().min(1, 'Escribe el correo').email('Correo inválido').max(320, 'Correo demasiado largo'),
}).strict();

/** El correo no se edita: es con el que la persona se liga a su cuenta. */
export const updateUserSchema = z.object({ ...userFields, isActive: z.boolean() }).partial().strict()
  .refine((value) => Object.keys(value).length > 0, 'Sin cambios');

export type InviteUserInput = z.infer<typeof inviteUserSchema>;
export type UpdateUserInput = z.infer<typeof updateUserSchema>;
