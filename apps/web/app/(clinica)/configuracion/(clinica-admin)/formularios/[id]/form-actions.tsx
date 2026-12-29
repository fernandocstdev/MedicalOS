'use client';

import { useState, useTransition } from 'react';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import type { ClinicForm } from '@/lib/clinic-forms';
import { restoreForm, setFormActive, type FormResult } from '../actions';

/** Dejar de usar el formulario, volver a usarlo o regresar al de fábrica. */
export function FormActions({ form: { id, name, status, hasBase } }: { form: ClinicForm }) {
  const [error, setError] = useState<string>();
  const [pending, startTransition] = useTransition();
  const run = (action: () => Promise<FormResult>) => startTransition(async () => setError((await action()).error));

  const confirmed = (label: string, title: string, description: string, action: () => Promise<FormResult>) => (
    <AlertDialog>
      <AlertDialogTrigger asChild><Button type="button" variant="outline" disabled={pending}>{label}</Button></AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{description}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancelar</AlertDialogCancel>
          <AlertDialogAction onClick={() => run(action)}>{label}</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );

  return (
    <>
      {status === 'CUSTOM' && hasBase && confirmed('Volver al de fábrica', `¿Volver al formulario de fábrica de ${name}?`,
        'Las consultas nuevas dejarán de llevar los cambios de tu clínica. Las anteriores conservan los campos con que se llenaron.', () => restoreForm(id))}
      {(status === 'BASE' || status === 'CUSTOM') && confirmed('Dejar de usar', `¿Dejar de usar el formulario de ${name}?`,
        'Las consultas nuevas llevarán solo la nota general. No se borra nada y puedes volver a usarlo cuando quieras.', () => setFormActive(id, false))}
      {status === 'OFF' && <Button type="button" variant="outline" disabled={pending} onClick={() => run(() => setFormActive(id, true))}>Volver a usar</Button>}
      {error && <p role="alert" className="w-full text-sm text-destructive">{error}</p>}
    </>
  );
}
