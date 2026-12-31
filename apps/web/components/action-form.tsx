'use client';

import { useEffect, useRef, useState, useTransition, type ReactNode } from 'react';
import { SEGMENT, SEGMENTED } from '@/components/segmented';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Field, FieldError, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import { cn } from '@/lib/utils';

export interface ActionResult { ok?: boolean; error?: string; fieldErrors?: Record<string, string> }

type Values = Record<string, string>;

export interface ActionField {
  name:         string;
  label:        string;
  initial?:     string;
  optional?:    boolean;
  maxLength?:   number;
  money?:       boolean;
  placeholder?: string;
  options?:     { value: string; label: string }[];
  /** Con pocas opciones cortas: a la vista en vez de en una lista */
  segmented?:   boolean;
  /** Solo se pide si se cumple; si no, viaja vacío */
  when?:        (values: Values) => boolean;
}

interface Props {
  /** Prefijo de los `id`, para poner varios formularios en una página */
  id:        string;
  fields:    ActionField[];
  submit:    string;
  variant?:  'default' | 'outline' | 'destructive';
  /** Una sola columna, para espacios angostos; sin `footer`, el botón ocupa todo el ancho */
  stacked?:  boolean;
  /** Junto al botón, según lo capturado */
  footer?:   (values: Values) => ReactNode;
  action:    (values: Values) => Promise<ActionResult>;
  /** Al guardar */
  onDone?:   () => void;
}

/** Formulario corto (unos cuantos campos y un botón) que llama a una server action y se vacía al guardar. */
export function ActionForm({ id, fields, submit, variant = 'default', stacked, footer, action, onDone }: Props) {
  const initial = Object.fromEntries(fields.map((field) => [field.name, field.initial ?? field.options?.[0]?.value ?? '']));
  const [values, setValues] = useState<Values>(initial);
  const [result, setResult] = useState<ActionResult>({});
  const [pending, startTransition] = useTransition();
  const form = useRef<HTMLFormElement>(null);
  const shown = fields.filter(({ when }) => !when || when(values));
  const set   = (name: string, value: string) => setValues({ ...values, [name]: value });

  // Al responder con errores, al primero
  useEffect(() => { if (result.fieldErrors) form.current?.querySelector<HTMLElement>('[aria-invalid=true]')?.focus(); }, [result]);

  return (
    <form ref={form} noValidate className={cn('flex flex-col', stacked ? 'gap-3.5' : 'gap-4')} onSubmit={(event) => {
      event.preventDefault();
      startTransition(async () => {
        const next = await action({ ...values, ...Object.fromEntries(fields.filter((field) => !shown.includes(field)).map(({ name }) => [name, ''])) });
        setResult(next);
        if (next.ok) { setValues(initial); onDone?.(); }
      });
    }}>
      <div className={cn('grid', stacked ? 'gap-3.5' : 'gap-4 sm:grid-cols-2')}>
        {shown.map(({ name, label, optional, maxLength, money, placeholder, options, segmented }) => {
          const error = result.fieldErrors?.[name];
          if (options && segmented) {
            return (
              <fieldset key={name} disabled={pending} className={cn(SEGMENTED, 'w-full bg-foreground/7')}>
                <legend className="sr-only">{label}</legend>
                {options.map((option) => (
                  <label key={option.value} className={cn(SEGMENT, 'min-w-0 flex-auto px-2')}>
                    <input type="radio" name={`${id}-${name}`} value={option.value} checked={values[name] === option.value} onChange={() => set(name, option.value)} className="sr-only" />
                    {option.label}
                  </label>
                ))}
              </fieldset>
            );
          }
          const control = {
            id: `${id}-${name}`, value: values[name], disabled: pending,
            onChange: (event: { target: { value: string } }) => set(name, event.target.value),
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
                  className={money ? 'tabular-nums' : undefined} placeholder={placeholder ?? (money ? '0.00' : undefined)} />
              )}
              {error && <FieldError id={`${id}-${name}-error`}>{error}</FieldError>}
            </Field>
          );
        })}
      </div>
      {result.error && <Alert variant="destructive"><AlertDescription>{result.error}</AlertDescription></Alert>}
      {footer ? (
        <div className="flex flex-wrap items-center justify-between gap-3">
          {footer(values)}
          <Button type="submit" variant={variant} disabled={pending}>{pending ? 'Guardando…' : submit}</Button>
        </div>
      ) : (
        <Button type="submit" variant={variant} size={stacked ? 'lg' : 'default'} disabled={pending} className={stacked ? 'w-full' : 'self-end'}>{pending ? 'Guardando…' : submit}</Button>
      )}
    </form>
  );
}
