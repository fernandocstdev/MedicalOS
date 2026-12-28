import type { FormDefinition, FormField } from '@medicalos/validations';
import { Button } from '@/components/ui/button';
import { Field, FieldDescription, FieldError, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import { Textarea } from '@/components/ui/textarea';
import type { FormInputs } from '@/lib/specialty-form';

interface Props {
  title:      string;
  definition: FormDefinition;
  values:     FormInputs;
  disabled:   boolean;
  /** Error de un campo por su clave */
  error:      (key: string) => string | undefined;
  onChange:   (key: string, value: string | string[]) => void;
}

/** Los campos propios de la especialidad dentro de la nota. Todos son opcionales. */
export function SpecialtyFields({ title, definition, values, disabled, error, onChange }: Props) {
  return (
    <section aria-labelledby="specialty-form" className="flex flex-col gap-6 border-y py-5">
      <div>
        <h3 id="specialty-form" className="font-medium">{title}</h3>
        <p className="text-sm text-muted-foreground">Llena solo lo que aplique a esta consulta.</p>
      </div>
      {definition.sections.map((section) => (
        <fieldset key={section.title} disabled={disabled} className="min-w-0">
          <legend className="mb-3 text-sm font-medium text-muted-foreground">{section.title}</legend>
          <div className="grid items-start gap-x-4 gap-y-5 sm:grid-cols-2">
            {section.fields.map((field) => (
              <SpecialtyField key={field.key} field={field} value={values[field.key]} error={error(field.key)}
                onChange={(value) => onChange(field.key, value)} />
            ))}
          </div>
        </fieldset>
      ))}
    </section>
  );
}

const OPTION = 'flex min-h-10 cursor-pointer items-center justify-center rounded-lg border bg-card px-3 text-sm tabular-nums transition-colors hover:bg-muted/50 has-checked:border-primary has-checked:bg-primary/10 has-checked:font-medium has-disabled:cursor-not-allowed has-disabled:opacity-50 has-focus-visible:border-ring has-focus-visible:ring-3 has-focus-visible:ring-ring/50';

function SpecialtyField({ field, value, error, onChange }: { field: FormField; value: string | string[]; error?: string; onChange: (value: string | string[]) => void }) {
  const id = `form-${field.key}`;
  const describedBy = [field.hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(' ') || undefined;
  const control = { id, 'aria-invalid': error ? true : undefined, 'aria-describedby': describedBy } as const;
  const notes = (
    <>
      {field.hint && <FieldDescription id={`${id}-hint`}>{field.hint}</FieldDescription>}
      {error && <FieldError id={`${id}-error`}>{error}</FieldError>}
    </>
  );
  const text = typeof value === 'string' ? value : '';

  if (field.type === 'scale') {
    const steps = Array.from({ length: field.max - field.min + 1 }, (_, i) => String(field.min + i));
    return (
      <div role="radiogroup" aria-labelledby={`${id}-label`} aria-describedby={describedBy} className="flex flex-col gap-2 sm:col-span-full">
        <div className="flex min-h-8 items-center justify-between gap-2">
          <span id={`${id}-label`} className="text-sm font-medium">{field.label}</span>
          {text && <Button type="button" variant="ghost" size="sm" aria-label={`Borrar ${field.label}`} onClick={() => onChange('')}>Borrar</Button>}
        </div>
        <div className="grid grid-cols-6 gap-1.5 sm:flex">
          {steps.map((step) => (
            <label key={step} className={`${OPTION} sm:flex-1 sm:px-0`}>
              <input type="radio" name={id} value={step} checked={text === step} className="sr-only" onChange={() => onChange(step)} />{step}
            </label>
          ))}
        </div>
        <p className="flex justify-between gap-4 text-xs text-muted-foreground"><span>{field.min}: {field.minLabel}</span><span className="text-right">{field.max}: {field.maxLabel}</span></p>
        {notes}
      </div>
    );
  }

  if (field.type === 'multiselect') {
    const chosen = Array.isArray(value) ? value : [];
    return (
      <div role="group" aria-labelledby={`${id}-label`} aria-describedby={describedBy} className="flex flex-col gap-2 sm:col-span-full">
        <span id={`${id}-label`} className="text-sm font-medium">{field.label}</span>
        <div className="flex flex-wrap gap-1.5">
          {field.options.map((option) => (
            <label key={option} className={OPTION}>
              <input type="checkbox" checked={chosen.includes(option)} className="sr-only"
                // En el orden de la plantilla, como lo guarda la API
                onChange={(event) => onChange(field.options.filter((item) => (item === option ? event.target.checked : chosen.includes(item))))} />
              {option}
            </label>
          ))}
        </div>
        {notes}
      </div>
    );
  }

  const input = () => {
    switch (field.type) {
      case 'textarea':
        return <Textarea {...control} rows={2} maxLength={field.max} value={text} onChange={(event) => onChange(event.target.value)} />;
      case 'text':
        return <Input {...control} maxLength={field.max} value={text} onChange={(event) => onChange(event.target.value)} />;
      case 'number':
        return <Input {...control} inputMode={field.decimals > 0 ? 'decimal' : 'numeric'} maxLength={10} autoComplete="off" className="tabular-nums" value={text}
          onChange={(event) => onChange(event.target.value)} />;
      default: {
        const options = field.type === 'boolean' ? [['true', 'Sí'], ['false', 'No']] : field.options.map((option) => [option, option]);
        return (
          <NativeSelect {...control} className="w-full" value={text} onChange={(event) => onChange(event.target.value)}>
            <NativeSelectOption value="">Sin registrar</NativeSelectOption>
            {options.map(([key, label]) => <NativeSelectOption key={key} value={key}>{label}</NativeSelectOption>)}
          </NativeSelect>
        );
      }
    }
  };
  return (
    <Field data-invalid={error ? true : undefined} className={field.type === 'textarea' ? 'sm:col-span-full' : undefined}>
      <FieldLabel htmlFor={id}>
        <span>{field.label}{field.type === 'number' && field.unit && <span className="font-normal text-muted-foreground"> ({field.unit})</span>}</span>
      </FieldLabel>
      {input()}
      {notes}
    </Field>
  );
}
