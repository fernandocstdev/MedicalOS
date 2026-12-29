import { z } from 'zod';
import { ALL_TEETH, DENTAL_CONDITION_NAMES, DENTAL_CONDITIONS, DENTAL_STATUSES, TOOTH_SURFACES, type DentalCondition } from '@medicalos/types';

/** Un hallazgo o tratamiento en una o varias piezas; `surfaces`, solo en las condiciones que van por superficie. */
export const createDentalEntrySchema = z.object({
  teeth:     z.array(z.number().int().refine((tooth) => ALL_TEETH.includes(tooth), 'Pieza inválida')).min(1, 'Elige una pieza').max(32, 'Máximo 32 piezas')
    .refine((teeth) => new Set(teeth).size === teeth.length, 'Piezas repetidas'),
  condition: z.enum(DENTAL_CONDITION_NAMES as [DentalCondition, ...DentalCondition[]], { error: 'Elige qué registrar' }),
  status:    z.enum(DENTAL_STATUSES, { error: 'Elige el estado' }),
  surfaces:  z.array(z.enum(TOOTH_SURFACES)).max(5).refine((items) => new Set(items).size === items.length, 'Superficies repetidas').default([]),
  note:      z.preprocess((value) => (typeof value === 'string' && value.trim() === '' ? null : value), z.string().trim().max(300, 'Máximo 300 caracteres').nullable().optional()),
}).strict().superRefine(({ condition, status, surfaces }, ctx) => {
  const { scope, statuses } = DENTAL_CONDITIONS[condition];
  if (scope === 'SURFACE' && surfaces.length === 0) ctx.addIssue({ code: 'custom', path: ['surfaces'], message: 'Elige al menos una superficie' });
  if (scope === 'TOOTH' && surfaces.length > 0) ctx.addIssue({ code: 'custom', path: ['surfaces'], message: 'Va en la pieza completa' });
  if (!(statuses as readonly string[]).includes(status)) ctx.addIssue({ code: 'custom', path: ['status'], message: 'Estado inválido' });
});

export type CreateDentalEntryInput = z.infer<typeof createDentalEntrySchema>;
