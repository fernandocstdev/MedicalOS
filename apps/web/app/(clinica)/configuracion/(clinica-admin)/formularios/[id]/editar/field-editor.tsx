import type { ReactNode } from 'react';
import { Field, FieldDescription, FieldError, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import { Textarea } from '@/components/ui/textarea';
import { FIELD_TYPES, type DraftErrors, type DraftField, type FieldType } from '@/lib/clinic-forms';

interface Props {
  field:     DraftField;
  errors:    DraftErrors;
  disabled:  boolean;
  sections:  { id: string; name: string }[];
  sectionId: string;
  onChange:  (patch: Partial<DraftField>) => void;
  onMove:    (sectionId: string) => void;
}

type TextProperty = 'label' | 'hint' | 'options' | 'unit' | 'min' | 'max' | 'minLabel' | 'maxLabel';

/** Lo que define a un campo. En los ya publicados no cambian el tipo, la unidad ni la escala: las respuestas anteriores significarían otra cosa. */
export function FieldEditor({ field, errors, disabled, sections, sectionId, onChange, onMove }: Props) {
  const published = field.key !== undefined;
  const wrap = (property: string, label: string, control: (props: { id: string; 'aria-invalid'?: true; 'aria-describedby'?: string }) => ReactNode, hint?: string, className?: string) => {
    const id    = `${field.id}-${property}`;
    const error = errors[`${field.id}.${property}`];
    return (
      <Field data-invalid={error ? true : undefined} className={className}>
        <FieldLabel htmlFor={id}>{label}</FieldLabel>
        {control({ id, 'aria-invalid': error ? true : undefined, 'aria-describedby': error || hint ? `${id}-note` : undefined })}
        {error ? <FieldError id={`${id}-note`}>{error}</FieldError> : hint && <FieldDescription id={`${id}-note`}>{hint}</FieldDescription>}
      </Field>
    );
  };
  const text = (property: TextProperty, label: string, { hint, className, locked, ...input }: { hint?: string; className?: string; locked?: boolean; maxLength?: number; inputMode?: 'decimal' | 'numeric'; placeholder?: string } = {}) =>
    wrap(property, label, (props) => (
      <Input {...props} {...input} autoComplete="off" value={field[property]} disabled={disabled || locked} onChange={(event) => onChange({ [property]: event.target.value })} />
    ), hint, className);

  return (
    <div id={`${field.id}-editor`} className="grid items-start gap-x-4 gap-y-5 pt-2 pb-5 sm:grid-cols-2 sm:pl-6">
      {text('label', 'Nombre del campo', { maxLength: 120 })}
      {wrap('type', 'Tipo', (props) => (
        <NativeSelect {...props} className="w-full" value={field.type} disabled={disabled || published} onChange={(event) => onChange({ type: event.target.value as FieldType })}>
          {FIELD_TYPES.map(({ value, label }) => <NativeSelectOption key={value} value={value}>{label}</NativeSelectOption>)}
        </NativeSelect>
      ), published ? 'No cambia en un campo ya guardado. Para usar otro, quítalo y agrega uno nuevo.' : undefined)}

      {(field.type === 'select' || field.type === 'multiselect') && wrap('options', 'Opciones', (props) => (
        <Textarea {...props} rows={5} value={field.options} disabled={disabled} onChange={(event) => onChange({ options: event.target.value })} />
      ), 'Una por renglón', 'sm:col-span-full')}

      {field.type === 'number' && (
        <>
          {text('unit', 'Unidad (opcional)', { maxLength: 20, placeholder: 'cm, kg, días…', locked: published })}
          {wrap('decimals', 'Decimales', (props) => (
            <NativeSelect {...props} className="w-full" value={field.decimals} disabled={disabled} onChange={(event) => onChange({ decimals: event.target.value })}>
              {['0', '1', '2', '3'].map((value) => <NativeSelectOption key={value} value={value}>{value === '0' ? 'Ninguno' : value}</NativeSelectOption>)}
            </NativeSelect>
          ))}
          {text('min', 'Mínimo', { inputMode: 'decimal', maxLength: 12 })}
          {text('max', 'Máximo', { inputMode: 'decimal', maxLength: 12, hint: 'Fuera de este rango no se guarda' })}
        </>
      )}

      {field.type === 'scale' && (
        <>
          {text('min', 'Desde', { inputMode: 'numeric', maxLength: 2, locked: published })}
          {text('max', 'Hasta', { inputMode: 'numeric', maxLength: 2, locked: published, hint: 'Máximo 20' })}
          {text('minLabel', 'Qué significa el menor', { maxLength: 120, placeholder: 'Sin dolor' })}
          {text('maxLabel', 'Qué significa el mayor', { maxLength: 120, placeholder: 'El peor dolor' })}
        </>
      )}

      {text('hint', 'Ayuda (opcional)', { maxLength: 200, hint: 'Aparece debajo del campo' })}
      {sections.length > 1 && wrap('section', 'Sección', (props) => (
        <NativeSelect {...props} className="w-full" value={sectionId} disabled={disabled} onChange={(event) => onMove(event.target.value)}>
          {sections.map(({ id, name }) => <NativeSelectOption key={id} value={id}>{name}</NativeSelectOption>)}
        </NativeSelect>
      ))}
    </div>
  );
}
