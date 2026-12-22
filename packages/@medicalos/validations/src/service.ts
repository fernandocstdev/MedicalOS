import { z } from 'zod';
import { durationSchema } from './agenda';

const optionalText = (max: number) => z.preprocess(
  (value) => (typeof value === 'string' && value.trim() === '' ? null : value),
  z.string().trim().max(max, `Máximo ${max} caracteres`).nullable().optional(),
);

const MAX_PRICE = 99_999_999.99;

/** Precio en pesos con hasta 2 decimales; acepta `"$1,250.50"` como lo escribe una persona. */
export const priceSchema = z.preprocess(
  (value) => {
    if (typeof value !== 'string') return value;
    const clean = value.replace(/[$,\s]/g, '');
    return clean === '' ? undefined : Number(clean);
  },
  z.number({ error: (issue) => (issue.input === undefined ? 'Escribe el precio' : 'Precio inválido') })
    .min(0, 'El precio no puede ser negativo')
    .max(MAX_PRICE, 'Precio demasiado alto')
    .refine((value) => Number.isFinite(value) && Math.abs(Math.round(value * 100) - value * 100) < 1e-6, 'Usa hasta 2 decimales'),
);

const serviceFields = {
  name:            z.string().trim().min(1, 'Escribe el nombre del servicio').max(100, 'Máximo 100 caracteres'),
  description:     optionalText(300),
  durationMinutes: durationSchema,
  price:           priceSchema,
  /** Médicos que lo ofrecen; al editar, reemplaza la lista completa */
  providerIds:     z.array(z.string().uuid('Médico inválido')).max(200)
    .refine((ids) => new Set(ids).size === ids.length, 'Médico repetido'),
};

export const createServiceSchema = z.object({ ...serviceFields, providerIds: serviceFields.providerIds.default([]) }).strict();

export const updateServiceSchema = z.object({ ...serviceFields, isActive: z.boolean() }).partial().strict()
  .refine((value) => Object.keys(value).length > 0, 'Sin cambios');

export type CreateServiceInput = z.infer<typeof createServiceSchema>;
export type UpdateServiceInput = z.infer<typeof updateServiceSchema>;
