'use client';

import { useActionState, useState } from 'react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Field, FieldError, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Sheet, SheetContent, SheetDescription, SheetTitle, SheetTrigger } from '@/components/ui/sheet';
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

  const control = (name: string) => ({
    id: name, name, defaultValue: state.values?.[name] ?? '',
    'aria-invalid': state.fieldErrors?.[name] ? true : undefined,
    'aria-describedby': state.fieldErrors?.[name] ? `${name}-error` : undefined,
  });
  const errorOf = (name: string) => state.fieldErrors?.[name] && <FieldError id={`${name}-error`}>{state.fieldErrors[name]}</FieldError>;
  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild><Button type="button" variant="outline">Agregar adenda</Button></SheetTrigger>
      <SheetContent>
        <form action={formAction} key={JSON.stringify(state)} noValidate className="flex min-h-0 flex-1 flex-col text-sm">
          <header className="px-6 pt-6 pr-16 pb-4">
            <SheetTitle className="text-lg font-semibold tracking-[-0.01em]">Agregar adenda</SheetTitle>
            <SheetDescription className="text-xs text-muted-foreground">La nota original se conserva. La adenda queda con tu nombre y la fecha.</SheetDescription>
          </header>
          <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-6 pb-6">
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
          </div>
          <footer className="flex justify-end gap-2 border-t px-6 py-4">
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>Cancelar</Button>
            <Button type="submit" disabled={pending}>{pending ? 'Guardando…' : 'Guardar adenda'}</Button>
          </footer>
        </form>
      </SheetContent>
    </Sheet>
  );
}
