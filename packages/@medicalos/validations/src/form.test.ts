import { createHash } from 'node:crypto';
import { specialtyKey } from '@medicalos/types';
import { describe, expect, it } from 'vitest';
import { BASE_FORMS } from './base-forms';
import { formChangesSchema, formDefinitionSchema, publishFormSchema, type FormDefinition } from './form';

const DEFINITION: FormDefinition = { sections: [{ title: 'A', fields: [
  { type: 'text', key: 'note', label: 'Nota', max: 5 },
  { type: 'number', key: 'waist', label: 'Cintura', unit: 'cm', min: 20, max: 250, decimals: 1 },
  { type: 'boolean', key: 'smokes', label: 'Fuma' },
  { type: 'select', key: 'level', label: 'Nivel', options: ['Bajo', 'Alto'] },
  { type: 'multiselect', key: 'mood', label: 'Ánimo', options: ['Triste', 'Ansioso', 'Estable'] },
  { type: 'scale', key: 'pain', label: 'Dolor', min: 0, max: 10, minLabel: 'Nada', maxLabel: 'Máximo' },
] }] };
const schema = formChangesSchema(DEFINITION);

describe('formChangesSchema', () => {
  it('convierte lo que manda el formulario y conserva el cero y el no', () => {
    expect(schema.parse({ note: ' ok ', waist: '80,5', smokes: 'false', level: 'Alto', mood: ['Estable', 'Triste'], pain: '0' }))
      .toEqual({ note: 'ok', waist: 80.5, smokes: false, level: 'Alto', mood: ['Triste', 'Estable'], pain: 0 });
  });

  it('vacío borra; lo que no se envía no aparece', () => {
    expect(schema.parse({ note: ' ', waist: '', smokes: '', level: '', mood: [], pain: null }))
      .toEqual({ note: null, waist: null, smokes: null, level: null, mood: null, pain: null });
    expect(schema.parse({})).toEqual({});
  });

  it.each([
    [{ note: 'demasiado' }, 'Máximo 5 caracteres'], [{ waist: '10' }, 'Entre 20 y 250 cm'], [{ waist: '80.55' }, 'Hasta 1 decimal'],
    [{ waist: 'x' }, 'Escribe un número'], [{ level: 'Medio' }, 'Selecciona una opción'], [{ mood: ['Feliz'] }, 'Selecciona una opción'],
    [{ pain: '11' }, 'Entre 0 y 10'], [{ pain: 2.5 }, 'Entre 0 y 10'],
  ])('%j → %s', (value, message) => {
    expect(schema.safeParse(value).error?.issues[0].message).toBe(message);
  });

  it('rechaza una clave que no es de esa versión', () => {
    expect(schema.safeParse({ otra: 1 }).success).toBe(false);
  });
});

describe('formDefinitionSchema', () => {
  it('rechaza claves repetidas y rangos al revés', () => {
    const [section] = DEFINITION.sections;
    expect(formDefinitionSchema.safeParse({ sections: [section, section] }).success).toBe(false);
    expect(formDefinitionSchema.safeParse({ sections: [{ title: 'A', fields: [{ type: 'number', key: 'x', label: 'X', min: 5, max: 1, decimals: 0 }] }] }).success).toBe(false);
  });
});

describe('publishFormSchema', () => {
  const issues = (fields: object[], title = 'A') => publishFormSchema.safeParse({ version: 0, definition: { sections: [{ title, fields }] } })
    .error?.issues.map(({ path, message }) => `${path.slice(1).join('.')}: ${message}`);

  it('un campo nuevo va sin clave', () => {
    expect(issues([{ type: 'boolean', label: 'Fuma' }, { type: 'boolean', label: 'Bebe' }])).toBeUndefined();
  });

  it('dice en qué campo está cada error', () => {
    expect(issues([{ type: 'boolean', label: ' ' }], '')).toEqual(['sections.0.title: Requerido', 'sections.0.fields.0.label: Requerido']);
    expect(issues([{ type: 'number', label: 'X', min: 5, max: 1, decimals: 0 }])).toEqual(['sections.0.fields.0.max: Debe ser mayor que el mínimo']);
    expect(issues([{ type: 'number', label: 'X', min: undefined, max: 1, decimals: 0 }])).toEqual(['sections.0.fields.0.min: Escribe un número']);
    expect(issues([{ type: 'select', label: 'X', options: ['A'] }])).toEqual(['sections.0.fields.0.options: Escribe al menos dos opciones']);
    expect(issues([{ type: 'select', label: 'X', options: ['A', 'A'] }])).toEqual(['sections.0.fields.0.options: Hay opciones repetidas']);
    expect(issues([])).toEqual(['sections.0.fields: Agrega al menos un campo']);
  });
});

describe('BASE_FORMS', () => {
  it.each(Object.entries(BASE_FORMS))('%s es válido y su clave es la de una especialidad', (key, { definition }) => {
    expect(formDefinitionSchema.safeParse(definition).error).toBeUndefined();
    expect(specialtyKey(key)).toBe(key);
  });

  // Una versión publicada no cambia: si esta prueba falla, sube `version` y agrega su huella sin quitar las anteriores
  const PUBLISHED: Record<string, string> = {
    'medicina general v1': '30c0ee6e7dea', 'nutricion v1': '163a311ff87f', 'psicologia v1': '791f583ebc9e',
    'fisioterapia v1': 'cbad4232257e', 'odontologia v1': 'f09ec45c3b97',
  };
  it.each(Object.entries(BASE_FORMS))('%s: su versión no cambió después de publicarse', (key, { version, definition }) => {
    const print = createHash('sha256').update(JSON.stringify(definition)).digest('hex').slice(0, 12);
    expect(PUBLISHED).toMatchObject({ [`${key} v${version}`]: print });
  });
});
