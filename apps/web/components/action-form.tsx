'use client';

import { useState, useTransition } from 'react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Field, FieldError, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';

export interface ActionResult { ok?: boolean; error?: string; fieldErrors?: Record<string, string> }

export interface ActionField {
  name:       string;
  label:      string;
  initial?:   string;
  optional?:  boolean;
  maxLength?: number;
  money?:     boolean;
  options?:   { value: string; label: string }[];
}

interface Props {
  /** Prefijo de los `id`, para poner varios formularios en una página */
  id:        string;
  fields:    ActionField[];
  submit:    string;
  variant?:  'default' | 'outline' | 'destructive';
  action:    (values: Record<string, string>) => Promise<ActionResult>;
}

/** Formulario corto (unos cuantos campos y un botón) que llama a una server action y se vacía al guardar. */
export function ActionForm({ id, fields, submit, variant = 'default', action }: Props) {
  const initial = Object.fromEntries(fields.map((field) => [field.name, field.initial ?? field.options?.[0]?.value ?? '']));
  const [values, setValues] = useState<Record<string, string>>(initial);
  const [result, setResult] = useState<ActionResult>({});
  const [pending, startTransition] = useTransition();

  return (
    <form noValidate className="flex flex-col gap-4" onSubmit={(event) => {
      event.preventDefault();
      startTransition(async () => {
        const next = await action(values);
        setResult(next);
        if (next.ok) setValues(initial);
      });
    }}>
      <div className="grid gap-4 sm:grid-cols-2">
        {fields.map(({ name, label, optional, maxLength, money, options }) => {
          const error = result.fieldErrors?.[name];
          const control = {
            id: `${id}-${name}`, value: values[name], disabled: pending,
            onChange: (event: { target: { value: string } }) => setValues({ ...values, [name]: event.target.value }),
            'aria-invalid': error ? true as const : undefined, 'aria-describedby': error ? `${id}-${name}-error` : undefined,
          };
          return (
            <Field key={name} data-invalid={error ? true : undefined}>
              <FieldLabel htmlFor={control.id}>
                <span>{label}{optional && <span className="font-normal text-muted-foreground"> (opcional)</span>}</span>
              </FieldLabel>
              {options ? (
                <NativeSelect {...control} className="w-full">
                  {options.map((option) => <NativeSelectOption key={option.value} value={option.value}>{option.label}</NativeSelectOption>)}
                </NativeSelect>
              ) : (
                <Input {...control} maxLength={maxLength} autoComplete="off" inputMode={money ? 'decimal' : undefined}
                  className={money ? 'tabular-nums' : undefined} placeholder={money ? '0.00' : undefined} />
              )}
              {error && <FieldError id={`${id}-${name}-error`}>{error}</FieldError>}
            </Field>
          );
        })}
      </div>
      {result.error && <Alert variant="destructive"><AlertDescription>{result.error}</AlertDescription></Alert>}
      <Button type="submit" variant={variant} disabled={pending} className="self-end">{pending ? 'Guardando…' : submit}</Button>
    </form>
  );
}
