'use client';

import Link from 'next/link';
import { useActionState } from 'react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardFooter } from '@/components/ui/card';
import { Field, FieldDescription, FieldError, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import type { BranchFormState } from './actions';

type FieldName = 'name' | 'address' | 'phone';

interface Props {
  action:      (prev: BranchFormState, formData: FormData) => Promise<BranchFormState>;
  initial:     Record<FieldName, string>;
  submitLabel: string;
  /** Alta: muestra "Cancelar" de regreso a la lista */
  cancelHref?: string;
}

/** Nombre, domicilio y teléfono de una sucursal (alta y edición). */
export function BranchForm({ action, initial, submitLabel, cancelHref }: Props) {
  const [state, formAction, pending] = useActionState<BranchFormState, FormData>(action, {});
  const error = (name: FieldName) => state.fieldErrors?.[name];

  const field = (name: FieldName, label: string, props: React.ComponentProps<typeof Input>, hint?: string) => (
    <Field data-invalid={error(name) ? true : undefined}>
      <FieldLabel htmlFor={name}>{label}</FieldLabel>
      <Input
        id={name} name={name} defaultValue={state.values?.[name] ?? initial[name]}
        aria-invalid={error(name) ? true : undefined}
        aria-describedby={error(name) ? `${name}-error` : undefined}
        {...props}
      />
      {error(name)
        ? <FieldError id={`${name}-error`}>{error(name)}</FieldError>
        : hint && <FieldDescription>{hint}</FieldDescription>}
    </Field>
  );

  return (
    <form action={formAction} key={JSON.stringify(state.values ?? {})} noValidate>
      <Card>
        <CardContent className="flex flex-col gap-5">
          {state.formError && <Alert variant="destructive"><AlertDescription>{state.formError}</AlertDescription></Alert>}
          {state.saved && <Alert><AlertDescription>Sucursal actualizada.</AlertDescription></Alert>}
          {field('name', 'Nombre', { required: true, maxLength: 100, placeholder: 'Centro, Norte, Torre médica…' })}
          {field('address', 'Domicilio', { maxLength: 300 }, 'Opcional')}
          {field('phone', 'Teléfono', { type: 'tel', inputMode: 'tel' }, 'Opcional, 10 dígitos')}
        </CardContent>
        <CardFooter className="justify-end gap-2 border-t">
          {cancelHref && <Button asChild variant="outline"><Link href={cancelHref}>Cancelar</Link></Button>}
          <Button type="submit" disabled={pending}>{pending ? 'Guardando…' : submitLabel}</Button>
        </CardFooter>
      </Card>
    </form>
  );
}
