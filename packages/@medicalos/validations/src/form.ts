import { z } from 'zod';

/**
 * Formularios por especialidad (ADR 0007): formato de una plantilla y validación de sus respuestas.
 * Las opciones se guardan como se muestran; la respuesta siempre se lee con la versión con que se capturó.
 */

const label   = z.string().trim().min(1, 'Requerido').max(120, 'Máximo 120 caracteres');
const number  = z.number({ error: 'Escribe un número' });
const integer = number.int('Número entero');
const bound   = number.min(-1_000_000, 'Número demasiado grande').max(1_000_000, 'Número demasiado grande');
const options = z.array(label).min(2, 'Escribe al menos dos opciones').max(30, 'Máximo 30 opciones')
  .refine((items) => new Set(items).size === items.length, 'Hay opciones repetidas');

/** Identifica el campo en todas las versiones: no se reutiliza con otro significado */
const key = z.string().regex(/^[a-z][a-z0-9_]{0,49}$/);

const MAX_FIELDS = 150;

function definitionSchema<K extends z.ZodType>(keySchema: K) {
  const base = { key: keySchema, label, hint: z.string().trim().min(1).max(200, 'Máximo 200 caracteres').optional() };
  const field = z.discriminatedUnion('type', [
    z.object({ ...base, type: z.literal('text'),     max: z.number().int().min(1).max(300) }).strict(),
    z.object({ ...base, type: z.literal('textarea'), max: z.number().int().min(1).max(5000) }).strict(),
    z.object({
      ...base, type: z.literal('number'), unit: z.string().trim().min(1).max(20, 'Máximo 20 caracteres').optional(),
      min: bound, max: bound, decimals: integer.min(0, 'Entre 0 y 3').max(3, 'Entre 0 y 3'),
    }).strict(),
    z.object({ ...base, type: z.literal('boolean') }).strict(),
    z.object({ ...base, type: z.literal('select'),      options }).strict(),
    z.object({ ...base, type: z.literal('multiselect'), options }).strict(),
    /** Escala de enteros, p. ej. dolor de 0 a 10 */
    z.object({
      ...base, type: z.literal('scale'), min: integer.min(0, 'Entre 0 y 20'), max: integer.max(20, 'Entre 0 y 20'), minLabel: label, maxLabel: label,
    }).strict(),
  ]).refine((value) => !('min' in value) || value.min < value.max, { error: 'Debe ser mayor que el mínimo', path: ['max'] });

  return z.object({
    sections: z.array(z.object({
      title:  label,
      fields: z.array(field).min(1, 'Agrega al menos un campo').max(40, 'Máximo 40 campos por sección'),
    }).strict()).min(1, 'Agrega al menos una sección').max(20, 'Máximo 20 secciones'),
  }).strict()
    .refine(({ sections }) => sections.reduce((total, { fields }) => total + fields.length, 0) <= MAX_FIELDS, `Máximo ${MAX_FIELDS} campos en total`)
    .refine(({ sections }) => {
      const keys = sections.flatMap(({ fields }) => (fields as { key?: string }[]).flatMap((item) => (item.key === undefined ? [] : [item.key])));
      return new Set(keys).size === keys.length;
    }, 'Claves repetidas');
}

export const formDefinitionSchema = definitionSchema(key);

/** Formulario editado por la clínica. Un campo nuevo va sin `key`: la asigna la API. */
export const publishFormSchema = z.object({
  /** Versión que se estaba editando; `0` si aún no había */
  version:    z.number().int().min(0),
  definition: definitionSchema(key.optional()),
}).strict();

export const formStatusSchema = z.object({ active: z.boolean() }).strict();

export type PublishFormInput = z.infer<typeof publishFormSchema>;
export type FormStatusInput  = z.infer<typeof formStatusSchema>;
export type FormDefinition   = z.infer<typeof formDefinitionSchema>;
export type FormField        = FormDefinition['sections'][number]['fields'][number];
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
