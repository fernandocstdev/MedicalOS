'use client';

import { useActionState } from 'react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Field, FieldDescription, FieldError, FieldLabel, FieldLegend, FieldSet } from '@/components/ui/field';
import { Textarea } from '@/components/ui/textarea';
import { resolveArcoRequest, type ArcoFormState } from '../actions';

const OUTCOMES = [
  { value: 'COMPLETED', label: 'Atendida',     description: 'Se hizo lo que pidió el titular.' },
  { value: 'DENIED',    label: 'Improcedente', description: 'No procede; explica el motivo legal en la respuesta.' },
] as const;

/** Cierra una solicitud pendiente con la respuesta que se le dio al titular. */
export function ResolveForm({ id }: { id: string }) {
  const [state, formAction, pending] = useActionState<ArcoFormState, FormData>(resolveArcoRequest.bind(null, id), {});
  const error = (name: string) => state.fieldErrors?.[name];
  const status = state.values?.status ?? 'COMPLETED';

  return (
    <form action={formAction} noValidate className="flex flex-col gap-5">
      {state.formError && <Alert variant="destructive"><AlertDescription>{state.formError}</AlertDescription></Alert>}

      <FieldSet>
        <FieldLegend variant="label">Resultado</FieldLegend>
        <div className="grid gap-2 sm:grid-cols-2">
          {OUTCOMES.map((outcome) => (
            <label key={outcome.value}
              className="flex cursor-pointer gap-3 rounded-lg border bg-card p-3 has-checked:border-primary has-checked:bg-primary/5">
              <input type="radio" name="status" value={outcome.value} defaultChecked={status === outcome.value}
                className="mt-0.5 size-4 accent-primary" />
              <span>
                <span className="block text-sm font-medium">{outcome.label}</span>
                <span className="block text-xs text-muted-foreground">{outcome.description}</span>
              </span>
            </label>
          ))}
        </div>
        {error('status') && <FieldError>{error('status')}</FieldError>}
      </FieldSet>

      <Field data-invalid={error('response') ? true : undefined}>
        <FieldLabel htmlFor="response">Respuesta al titular</FieldLabel>
        <Textarea id="response" name="response" maxLength={2000} rows={4}
          defaultValue={state.values?.response}
          placeholder="Ej. Se le envió copia de sus datos al correo registrado el 10 de diciembre."
          aria-invalid={error('response') ? true : undefined} />
        {error('response')
          ? <FieldError>{error('response')}</FieldError>
          : <FieldDescription>Queda en el registro como evidencia de que se respondió a tiempo.</FieldDescription>}
      </Field>

      <div className="flex justify-end">
        <Button type="submit" disabled={pending}>{pending ? 'Guardando…' : 'Cerrar solicitud'}</Button>
      </div>
    </form>
  );
}
