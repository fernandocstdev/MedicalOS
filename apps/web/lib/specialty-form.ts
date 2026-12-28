import type { FormAnswers, FormDefinition, FormField, FormValue } from '@medicalos/validations';

/** Formulario de la especialidad de una consulta, con la versión con que se capturó. */
export interface EncounterForm { version: number; definition: FormDefinition; data: FormAnswers }

/** Lo capturado en pantalla: texto, o las opciones marcadas. */
export type FormInputs  = Record<string, string | string[]>;
/** Solo los campos que cambiaron; vacío borra la respuesta. */
export type FormChanges = FormInputs;

const fieldsOf = ({ sections }: FormDefinition) => sections.flatMap(({ fields }) => fields);

export function toFormInputs({ definition, data }: EncounterForm): FormInputs {
  return Object.fromEntries(fieldsOf(definition).map(({ key, type }) => {
    const value = data[key];
    if (type === 'multiselect') return [key, Array.isArray(value) ? value : []];
    return [key, value === undefined ? '' : String(value)];
  }));
}

const same = (a: string | string[], b: string | string[]) =>
  (typeof a === 'string' && typeof b === 'string' ? a.trim() === b.trim() : JSON.stringify(a) === JSON.stringify(b));

export const formChangesBetween = (saved: FormInputs, current: FormInputs): FormChanges =>
  Object.fromEntries(Object.entries(current).filter(([key, value]) => !same(saved[key], value)));

function valueText(field: FormField, value: FormValue): string {
  if (typeof value === 'boolean') return value ? 'Sí' : 'No';
  if (Array.isArray(value)) return value.join(', ');
  if (field.type === 'scale') return `${value} de ${field.max}`;
  if (field.type === 'number' && field.unit) return `${value} ${field.unit}`;
  return String(value);
}

/** Lo contestado, por sección y con la etiqueta de su versión. Omite lo vacío. */
export function formSections({ definition, data }: EncounterForm): { title: string; rows: [string, string][] }[] {
  return definition.sections
    .map(({ title, fields }) => ({
      title, rows: fields.filter(({ key }) => data[key] !== undefined).map((field): [string, string] => [field.label, valueText(field, data[field.key])]),
    }))
    .filter(({ rows }) => rows.length > 0);
}
