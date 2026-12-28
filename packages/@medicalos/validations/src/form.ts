import { z } from 'zod';

/**
 * Formularios por especialidad (ADR 0007): formato de una plantilla y validación de sus respuestas.
 * Las opciones se guardan como se muestran; la respuesta siempre se lee con la versión con que se capturó.
 */

const label = z.string().trim().min(1).max(120);
const base  = {
  /** Identifica el campo en todas las versiones: no se reutiliza con otro significado */
  key:  z.string().regex(/^[a-z][a-z0-9_]{0,49}$/),
  label,
  hint: z.string().trim().min(1).max(200).optional(),
};
const options = z.array(label).min(2).max(30).refine((items) => new Set(items).size === items.length, 'Opciones repetidas');

const formFieldSchema = z.discriminatedUnion('type', [
  z.object({ ...base, type: z.literal('text'),        max: z.number().int().min(1).max(300) }).strict(),
  z.object({ ...base, type: z.literal('textarea'),    max: z.number().int().min(1).max(5000) }).strict(),
  z.object({ ...base, type: z.literal('number'), unit: z.string().min(1).max(20).optional(), min: z.number(), max: z.number(), decimals: z.number().int().min(0).max(3) }).strict(),
  z.object({ ...base, type: z.literal('boolean') }).strict(),
  z.object({ ...base, type: z.literal('select'),      options }).strict(),
  z.object({ ...base, type: z.literal('multiselect'), options }).strict(),
  /** Escala de enteros, p. ej. dolor de 0 a 10 */
  z.object({ ...base, type: z.literal('scale'), min: z.number().int().min(0), max: z.number().int().max(20), minLabel: label, maxLabel: label }).strict(),
]).refine((field) => !('min' in field) || field.min < field.max, 'El mínimo debe ser menor que el máximo');

export const formDefinitionSchema = z.object({
  sections: z.array(z.object({ title: label, fields: z.array(formFieldSchema).min(1).max(40) }).strict()).min(1).max(20),
}).strict().refine(({ sections }) => {
  const keys = sections.flatMap(({ fields }) => fields.map(({ key }) => key));
  return new Set(keys).size === keys.length;
}, 'Claves repetidas');

export type FormField      = z.infer<typeof formFieldSchema>;
export type FormDefinition = z.infer<typeof formDefinitionSchema>;
export type FormValue      = string | number | boolean | string[];
/** Respuesta: solo las claves contestadas */
export type FormAnswers     = Record<string, FormValue>;

const blankToNull = (value: unknown) => (typeof value === 'string' && value.trim() === '' ? null : value);
const toNumber    = (value: unknown) => {
  const filled = blankToNull(value);
  return typeof filled === 'string' ? Number(filled.trim().replace(',', '.')) : filled;
};

function fieldSchema(field: FormField): z.ZodType<FormValue | null> {
  switch (field.type) {
    case 'text':
    case 'textarea':
      return z.preprocess(blankToNull, z.string({ error: 'Escribe un texto' }).trim().max(field.max, `Máximo ${field.max} caracteres`).nullable());
    case 'number': {
      const { min, max, decimals, unit } = field;
      const range = `Entre ${min} y ${max}${unit ? ` ${unit}` : ''}`;
      return z.preprocess(toNumber, z.number({ error: 'Escribe un número' }).min(min, range).max(max, range)
        .refine((value) => Math.abs(value * 10 ** decimals - Math.round(value * 10 ** decimals)) < 1e-6,
          decimals === 0 ? 'Número entero' : `Hasta ${decimals} ${decimals === 1 ? 'decimal' : 'decimales'}`)
        .nullable());
    }
    case 'scale': {
      const range = `Entre ${field.min} y ${field.max}`;
      return z.preprocess(toNumber, z.number({ error: range }).int(range).min(field.min, range).max(field.max, range).nullable());
    }
    case 'boolean':
      return z.preprocess((value) => (value === 'true' ? true : value === 'false' ? false : blankToNull(value)),
        z.boolean({ error: 'Selecciona una opción' }).nullable());
    case 'select':
      return z.preprocess(blankToNull, z.enum(field.options as [string, ...string[]], { error: 'Selecciona una opción' }).nullable());
    case 'multiselect':
      return z.array(z.enum(field.options as [string, ...string[]], { error: 'Selecciona una opción' }))
        .transform((items) => (items.length === 0 ? null : field.options.filter((option) => items.includes(option))))
        .nullable();
  }
}

/** Cambios a una respuesta: solo las claves enviadas; `null` borra. Rechaza claves que no son de esa versión. */
export function formChangesSchema(definition: FormDefinition) {
  const shape = Object.fromEntries(definition.sections.flatMap(({ fields }) => fields.map((field) => [field.key, fieldSchema(field).optional()])));
  return z.object(shape).strict();
}
