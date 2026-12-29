'use client';

import { useState, useTransition } from 'react';
import {
  AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { Field, FieldError, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';

interface Props {
  /** `documento`, `presupuesto` */
  noun:   string;
  /** Devuelve un mensaje si falla */
  action: (reason: string) => Promise<string | null>;
}

/** Cancela algo emitido con folio, con su motivo. */
export function CancelIssued({ noun, action }: Props) {
  const [open, setOpen]     = useState(false);
  const [reason, setReason] = useState('');
  const [error, setError]   = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  return (
    <AlertDialog open={open} onOpenChange={setOpen}>
      <AlertDialogTrigger asChild><Button type="button" variant="outline">Cancelar {noun}</Button></AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>¿Cancelar este {noun}?</AlertDialogTitle>
          <AlertDialogDescription>Queda en el historial marcado como cancelado. No se puede deshacer.</AlertDialogDescription>
        </AlertDialogHeader>
        <Field data-invalid={error ? true : undefined}>
          <FieldLabel htmlFor="cancel-reason">Motivo</FieldLabel>
          <Input id="cancel-reason" value={reason} maxLength={300} onChange={(event) => setReason(event.target.value)}
            aria-invalid={error ? true : undefined} aria-describedby={error ? 'cancel-reason-error' : undefined} />
          {error && <FieldError id="cancel-reason-error">{error}</FieldError>}
        </Field>
        <AlertDialogFooter>
          <AlertDialogCancel>Volver</AlertDialogCancel>
          <Button type="button" variant="destructive" disabled={pending} onClick={() => startTransition(async () => {
            const message = await action(reason);
            setError(message);
            if (!message) setOpen(false);
          })}>
            {pending ? 'Cancelando…' : `Cancelar ${noun}`}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
