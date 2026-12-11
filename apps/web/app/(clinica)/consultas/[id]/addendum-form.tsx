'use client';

import { useActionState, useState } from 'react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Field, FieldError, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { addAddendum, type EncounterFormState } from '../actions';

/** Corrección de una nota firmada: se agrega sin cambiar el original. */
export function AddendumForm({ encounterId }: { encounterId: string }) {
  const [open, setOpen] = useState(false);
  const [state, formAction, pending] = useActionState<EncounterFormState, FormData>(async (prev, formData) => {
    const next = await addAddendum(encounterId, prev, formData);
    if (next.added) setOpen(false);
    return next;
  }, {});
  if (!open) return <Button type="button" variant="outline" className="self-start" onClick={() => setOpen(true)}>Agregar adenda</Button>;

  const control = (name: string) => ({
    id: name, name, defaultValue: state.values?.[name] ?? '',
    'aria-invalid': state.fieldErrors?.[name] ? true : undefined,
    'aria-describedby': state.fieldErrors?.[name] ? `${name}-error` : undefined,
  });
  const errorOf = (name: string) => state.fieldErrors?.[name] && <FieldError id={`${name}-error`}>{state.fieldErrors[name]}</FieldError>;
  return (
    <form action={formAction} key={JSON.stringify(state)} noValidate className="flex flex-col gap-4">
      {state.formError && <Alert variant="destructive"><AlertDescription>{state.formError}</AlertDescription></Alert>}
      <Field data-invalid={state.fieldErrors?.reason ? true : undefined}>
        <FieldLabel htmlFor="reason">Motivo de la corrección</FieldLabel>
        <Input {...control('reason')} maxLength={300} />
        {errorOf('reason')}
      </Field>
      <Field data-invalid={state.fieldErrors?.content ? true : undefined}>
        <FieldLabel htmlFor="content">Corrección</FieldLabel>
        <Textarea {...control('content')} rows={4} maxLength={5000} />
        {errorOf('content')}
      </Field>
      <div className="flex justify-end gap-2">
        <Button type="button" variant="ghost" onClick={() => setOpen(false)}>Cancelar</Button>
        <Button type="submit" disabled={pending}>{pending ? 'Guardando…' : 'Guardar adenda'}</Button>
      </div>
    </form>
  );
}
