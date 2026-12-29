import { Field, FieldError, FieldLabel } from '@/components/ui/field';
import { Textarea } from '@/components/ui/textarea';

interface Props<Name extends string> {
  fields:   readonly { name: Name; label: string; max: number; optional: boolean }[];
  values:   Record<Name, string>;
  onChange: (name: Name, value: string) => void;
  errors?:  Record<string, string>;
  disabled: boolean;
}

/** Los textos de un documento, uno por apartado. El alto sigue a lo escrito. */
export function TextFields<Name extends string>({ fields, values, onChange, errors = {}, disabled }: Props<Name>) {
  return fields.map(({ name, label, max, optional }) => (
    <Field key={name} data-invalid={errors[name] ? true : undefined}>
      <FieldLabel htmlFor={name}><span>{label}{optional && <span className="font-normal text-muted-foreground"> (opcional)</span>}</span></FieldLabel>
      <Textarea id={name} value={values[name]} rows={3} maxLength={max} disabled={disabled} className="max-h-96"
        aria-invalid={errors[name] ? true : undefined} aria-describedby={errors[name] ? `${name}-error` : undefined}
        onChange={(event) => onChange(name, event.target.value)} />
      {errors[name] && <FieldError id={`${name}-error`}>{errors[name]}</FieldError>}
    </Field>
  ));
}
