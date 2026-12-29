import { z } from 'zod';
import { money } from './billing';
import { calendarDateSchema } from './calendar-date';
import { optionalText } from './patient';

const quantity = z.coerce.number({ error: 'Cantidad inválida' }).min(1, 'Mínimo 1').max(100, 'Máximo 100').refine(Number.isInteger, 'Número entero');

export const quoteItemSchema = z.object({
  /** Del catálogo, que le da nombre; sin él, `description` */
  serviceId:   z.string().uuid().optional(),
  description: optionalText(200),
  /** Tratamientos por hacer del odontograma que cubre */
  entryIds:    z.array(z.string().uuid()).max(100).default([]),
  unitPrice:   money(0),
  quantity:    quantity.default(1),
}).strict().superRefine(({ serviceId, description, entryIds, quantity: count }, ctx) => {
  if (!serviceId && !description && entryIds.length === 0) ctx.addIssue({ code: 'custom', path: ['description'], message: 'Escribe el concepto' });
  if (entryIds.length > 0 && count !== 1) ctx.addIssue({ code: 'custom', path: ['quantity'], message: 'Un tratamiento del odontograma va una sola vez' });
});

export const createQuoteSchema = z.object({
  /** Quién lo propone. Un médico, siempre él; el administrador lo elige si hay varios dentistas */
  providerId:     z.string().uuid().optional(),
  branchId:       z.string().uuid().optional(),
  items:          z.array(quoteItemSchema).min(1, 'Agrega al menos un concepto').max(60, 'Máximo 60 conceptos')
    .refine((items) => {
      const ids = items.flatMap(({ entryIds }) => entryIds);
      return new Set(ids).size === ids.length;
    }, 'Un tratamiento está dos veces'),
  discount:       money(0).default(0),
  discountReason: optionalText(300),
  /** Último día para aceptarlo; la API revisa que no haya pasado ni sea muy lejano */
  validUntil:     calendarDateSchema,
  notes:          optionalText(1000),
}).strict().refine(({ discount, discountReason }) => !discount || Boolean(discountReason), { message: 'Escribe el motivo del descuento', path: ['discountReason'] });

export const cancelQuoteSchema = z.object({
  reason: z.string().trim().min(1, 'Escribe el motivo').max(300, 'Máximo 300 caracteres'),
}).strict();

export type CreateQuoteInput = z.infer<typeof createQuoteSchema>;
export type CancelQuoteInput = z.infer<typeof cancelQuoteSchema>;
