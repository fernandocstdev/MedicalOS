import { z } from 'zod';
import { phoneSchema } from './patient';

const optionalText = (max: number) => z.preprocess(
  (value) => (typeof value === 'string' && value.trim() === '' ? null : value),
  z.string().trim().max(max, `Máximo ${max} caracteres`).nullable().optional(),
);

const branchFields = {
  name:    z.string().trim().min(1, 'Escribe el nombre de la sucursal').max(100, 'Máximo 100 caracteres'),
  address: optionalText(300),
  phone:   z.preprocess((value) => (value === '' ? null : value), phoneSchema.nullable().optional()),
};

export const createBranchSchema = z.object(branchFields).strict();

/** Editar datos o desactivar (`isActive: false`) una sucursal. */
export const updateBranchSchema = z.object({ ...branchFields, isActive: z.boolean() }).partial().strict()
  .refine((value) => Object.keys(value).length > 0, 'Sin cambios');

const roomName = z.string().trim().min(1, 'Escribe el nombre del consultorio').max(60, 'Máximo 60 caracteres');

export const createRoomSchema = z.object({ name: roomName }).strict();

export const updateRoomSchema = z.object({ name: roomName, isActive: z.boolean() }).partial().strict()
  .refine((value) => Object.keys(value).length > 0, 'Sin cambios');

export type CreateBranchInput = z.infer<typeof createBranchSchema>;
export type UpdateBranchInput = z.infer<typeof updateBranchSchema>;
export type CreateRoomInput   = z.infer<typeof createRoomSchema>;
export type UpdateRoomInput   = z.infer<typeof updateRoomSchema>;
