'use client';

import Link from 'next/link';
import { startTransition, useActionState, useEffect, useRef, useState } from 'react';
import { SEGMENT, SEGMENTED } from '@/components/segmented';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Field, FieldDescription, FieldError, FieldLabel, FieldLegend, FieldSet } from '@/components/ui/field';
import { Textarea } from '@/components/ui/textarea';
import { resolveArcoRequest, type ArcoFormState } from '../../actions';

const OUTCOMES = [
  { value: 'COMPLETED', label: 'Atendida',     hint: 'Escribe qué se hizo y cómo se le avisó.' },
  { value: 'DENIED',    label: 'Improcedente', hint: 'Explica el motivo legal por el que no procede.' },
] as const;

/** Cierra una solicitud pendiente con la respuesta que se le dio al titular. `link`: dónde se hace lo que pidió. */
export function ResolveForm({ id, link }: { id: string; link: { href: string; label: string } }) {
  const [state, formAction, pending] = useActionState<ArcoFormState, FormData>(resolveArcoRequest.bind(null, id), {});
  const [status, setStatus] = useState<string>(OUTCOMES[0].value);
  const form  = useRef<HTMLFormElement>(null);
  const error = state.fieldErrors?.response;

  // Al responder con errores, al campo
  useEffect(() => { if (state.fieldErrors) form.current?.querySelector<HTMLElement>('[aria-invalid=true]')?.focus(); }, [state]);

  return (
    // Sin `action`: React reiniciaría el formulario tras un error y el resultado volvería a "Atendida" sin que se note
    <form ref={form} noValidate className="flex flex-col gap-4" onSubmit={(event) => {
      event.preventDefault();
      const data = new FormData(event.currentTarget);
      startTransition(() => formAction(data));
    }}>
      {state.formError && <Alert variant="destructive"><AlertDescription>{state.formError}</AlertDescription></Alert>}

      <FieldSet>
        <FieldLegend variant="label" className="text-muted-foreground">Resultado</FieldLegend>
        <div className={SEGMENTED}>
          {OUTCOMES.map(({ value, label }) => (
            <label key={value} className={SEGMENT}>
              <input type="radio" name="status" value={value} checked={status === value} onChange={() => setStatus(value)} className="sr-only" />
              {label}
            </label>
          ))}
        </div>
      </FieldSet>

      <Field data-invalid={error ? true : undefined}>
        <FieldLabel htmlFor="response">Respuesta al titular</FieldLabel>
        <Textarea id="response" name="response" maxLength={2000} rows={4} defaultValue={state.values?.response}
          aria-invalid={error ? true : undefined} aria-describedby="response-help" />
        {error
          ? <FieldError id="response-help">{error}</FieldError>
          : <FieldDescription id="response-help">{OUTCOMES.find(({ value }) => value === status)?.hint} Queda en el registro como evidencia y ya no se puede cambiar.</FieldDescription>}
      </Field>

      <div className="flex flex-wrap justify-end gap-2">
        <Button asChild variant="outline"><Link href={link.href}>{link.label}</Link></Button>
        <Button type="submit" disabled={pending}>{pending ? 'Guardando…' : 'Registrar respuesta'}</Button>
      </div>
    </form>
  );
}
