import { CONSENT_FIELDS, type ConsentFieldName } from '@medicalos/types';
import { TextFields } from '@/components/text-fields';
import { Field, FieldError, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';

export type ConsentValues = Record<'title' | ConsentFieldName, string>;

interface Props {
  values:   ConsentValues;
  onChange: (values: ConsentValues) => void;
  errors?:  Record<string, string>;
  disabled: boolean;
}

/** Título y textos de un consentimiento: en Configuración y al emitirlo. */
export function ConsentFields({ values, onChange, errors = {}, disabled }: Props) {
  const props = (name: keyof ConsentValues) => ({
    id: name, value: values[name], disabled, 'aria-invalid': errors[name] ? true : undefined, 'aria-describedby': errors[name] ? `${name}-error` : undefined,
  });
  return (
    <>
      <Field data-invalid={errors.title ? true : undefined}>
        <FieldLabel htmlFor="title">Título</FieldLabel>
        <Input {...props('title')} maxLength={120} placeholder="Extracción dental" autoComplete="off" onChange={(event) => onChange({ ...values, title: event.target.value })} />
        {errors.title && <FieldError id="title-error">{errors.title}</FieldError>}
      </Field>
      <TextFields fields={CONSENT_FIELDS} values={values} errors={errors} disabled={disabled} onChange={(name, value) => onChange({ ...values, [name]: value })} />
    </>
  );
}
