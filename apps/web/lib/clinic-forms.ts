import type { FormDefinition, FormField, PublishFormInput } from '@medicalos/validations';

/** BASE: el de fábrica · CUSTOM: lo modificó la clínica · OFF: dejó de usarlo · NONE: no tiene */
export type FormStatus = 'BASE' | 'CUSTOM' | 'OFF' | 'NONE';

export interface ClinicFormSummary {
  /** Id de la especialidad */
  id:           string;
  name:         string;
  confidential: boolean;
  providers:    { firstName: string; lastName: string }[];
  status:       FormStatus;
  fieldCount:   number;
}

export interface ClinicForm extends ClinicFormSummary { version: number; definition: FormDefinition | null; hasBase: boolean }

export const FORM_STATUS_LABELS: Record<FormStatus, string> = {
  BASE: 'De fábrica', CUSTOM: 'Personalizado', OFF: 'Sin usar', NONE: 'Solo la nota general',
};

export const fieldsText = (count: number) => `${count} campo${count === 1 ? '' : 's'}`;

// ─── Borrador del editor ─────────────────────────────────────────────────────

export type FieldType = FormField['type'];

export const FIELD_TYPES: { value: FieldType; label: string }[] = [
  { value: 'text', label: 'Texto corto' }, { value: 'textarea', label: 'Texto largo' }, { value: 'number', label: 'Número' }, { value: 'boolean', label: 'Sí o no' },
  { value: 'select', label: 'Una opción' }, { value: 'multiselect', label: 'Varias opciones' }, { value: 'scale', label: 'Escala' },
];
export const typeLabel = (type: FieldType) => FIELD_TYPES.find(({ value }) => value === type)!.label;

/** Un campo como se edita: todo es texto, y conserva lo escrito aunque se cambie de tipo. */
export interface DraftField {
  id:       string;
  /** Solo los ya publicados: su tipo, unidad y escala no cambian */
  key?:     string;
  type:     FieldType;
  label:    string;
  hint:     string;
  /** Una por renglón */
  options:  string;
  unit:     string;
  min:      string;
  max:      string;
  decimals: string;
  minLabel: string;
  maxLabel: string;
  /** Largo máximo del texto, si ya tenía uno */
  length?:  number;
}
export interface DraftSection { id: string; title: string; fields: DraftField[] }

const EMPTY = { hint: '', options: '', unit: '', min: '0', max: '10', decimals: '0', minLabel: '', maxLabel: '' };
export const newField   = (id: string): DraftField => ({ ...EMPTY, id, type: 'text', label: '' });
export const newSection = (id: string, fieldId: string): DraftSection => ({ id, title: '', fields: [newField(fieldId)] });

export function toDraftSections({ sections }: FormDefinition): DraftSection[] {
  return sections.map(({ title, fields }, index) => ({
    id: `section-${index}`, title,
    fields: fields.map((field): DraftField => ({
      ...EMPTY, id: field.key, key: field.key, type: field.type, label: field.label, hint: field.hint ?? '',
      ...('options' in field ? { options: field.options.join('\n') } : {}),
      ...('min' in field ? { min: String(field.min), max: String(field.max) } : {}),
      ...(field.type === 'number' ? { unit: field.unit ?? '', decimals: String(field.decimals) } : {}),
      ...(field.type === 'scale' ? { minLabel: field.minLabel, maxLabel: field.maxLabel } : {}),
      ...(field.type === 'text' || field.type === 'textarea' ? { length: field.max } : {}),
    })),
  }));
}

type InputField = PublishFormInput['definition']['sections'][number]['fields'][number];
const toNumber = (value: string) => (value.trim() === '' ? NaN : Number(value.trim().replace(',', '.')));

function toField(draft: DraftField): InputField {
  const { key, type, label, min, max } = draft;
  const base = { ...(key ? { key } : {}), label, ...(draft.hint.trim() ? { hint: draft.hint } : {}) };
  switch (type) {
    case 'text':        return { ...base, type, max: draft.length ?? 300 };
    case 'textarea':    return { ...base, type, max: draft.length ?? 2000 };
    case 'number':      return { ...base, type, min: toNumber(min), max: toNumber(max), decimals: Number(draft.decimals), ...(draft.unit.trim() ? { unit: draft.unit } : {}) };
    case 'boolean':     return { ...base, type };
    case 'select':
    case 'multiselect': return { ...base, type, options: draft.options.split('\n').map((option) => option.trim()).filter(Boolean) };
    case 'scale':       return { ...base, type, min: toNumber(min), max: toNumber(max), minLabel: draft.minLabel, maxLabel: draft.maxLabel };
  }
}

export const toDefinition = (sections: DraftSection[]): PublishFormInput['definition'] =>
  ({ sections: sections.map(({ title, fields }) => ({ title, fields: fields.map(toField) })) });

/** `<id>.<propiedad>` → mensaje; `form`, los que son de todo el formulario. */
export type DraftErrors = Record<string, string>;

/** Pasa las rutas por posición (`definition.sections.0.fields.2.label`) a la sección o el campo que se está viendo. */
export function toDraftErrors(sections: DraftSection[], issues: { path: PropertyKey[]; message: string }[]): DraftErrors {
  const errors: DraftErrors = {};
  for (const { path, message } of issues) {
    const [, , s, part, f, property] = path;
    const section = s === undefined ? undefined : sections[Number(s)];
    const field   = f === undefined ? undefined : section?.fields[Number(f)];
    const target  = field ? `${field.id}.${String(property ?? 'label')}` : section ? `${section.id}.${String(part ?? 'title')}` : 'form';
    errors[target] ??= message;
  }
  return errors;
}
