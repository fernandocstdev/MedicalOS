'use client';

import { Trash2Icon } from 'lucide-react';
import { useRef, useState, useTransition, type ReactNode } from 'react';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { cancelEncounter } from '../actions';

interface Props {
  encounterId:   string;
  /** Cita que se atiende: al cancelar se regresa a ella */
  appointmentId: string | null;
  patientId:     string;
  dental:        boolean;
  /** Lo obligatorio que falta, como se lee en la nota */
  missing:       string[];
  pending:       boolean;
  completing:    boolean;
  onComplete:    () => void;
  /** Se quiso completar sin lo obligatorio: se marca en la nota */
  onIncomplete:  () => void;
  /** No se pudo cancelar */
  onError:       (message: string) => void;
}

const list = new Intl.ListFormat('es-MX', { type: 'conjunction' });

/**
 * Las dos formas de terminar un borrador: completarlo o cancelarlo. Están en el encabezado y, con qué falta, al final de la
 * nota; cada confirmación es una sola y al cerrarla el foco regresa al botón que la abrió.
 */
export function useFinishActions({ encounterId, appointmentId, patientId, dental, missing, pending, completing, onComplete, onIncomplete, onError }: Props): { header: ReactNode; footer: ReactNode } {
  const [asking, setAsking] = useState<'complete' | 'cancel' | null>(null);
  const [cancelling, startTransition] = useTransition();
  const opener = useRef<HTMLButtonElement>(null);
  const busy   = pending || cancelling;

  const ask = (what: 'complete' | 'cancel') => (event: { currentTarget: HTMLButtonElement }) => {
    if (what === 'complete' && missing.length > 0) return onIncomplete();
    opener.current = event.currentTarget;
    setAsking(what);
  };
  const close = (open: boolean) => { if (!open) setAsking(null); };
  // Sin mover la vista: si no se pudo cancelar, ya va hacia el aviso
  const returnFocus = (event: Event) => { event.preventDefault(); opener.current?.focus({ preventScroll: true }); };

  return {
    header: (
      <>
        <Button type="button" variant="ghost" size="icon" aria-label="Cancelar consulta" title="Cancelar consulta" disabled={busy} onClick={ask('cancel')}><Trash2Icon strokeWidth={1.75} /></Button>
        <Button type="button" disabled={busy} onClick={ask('complete')}>{completing ? 'Completando…' : <span>Completar<span className="max-sm:sr-only"> consulta</span></span>}</Button>

        <AlertDialog open={asking === 'complete'} onOpenChange={close}>
          <AlertDialogContent onCloseAutoFocus={returnFocus}>
            <AlertDialogHeader>
              <AlertDialogTitle>¿Completar esta consulta?</AlertDialogTitle>
              <AlertDialogDescription>
                Se firma con tu nombre{appointmentId && ' y la cita queda como Completada'}. La nota, el formulario, los diagnósticos y los signos vitales ya no se podrán cambiar; las correcciones se agregan como adenda.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Volver</AlertDialogCancel>
              <AlertDialogAction onClick={onComplete}>Completar consulta</AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>

        <AlertDialog open={asking === 'cancel'} onOpenChange={close}>
          <AlertDialogContent onCloseAutoFocus={returnFocus}>
            <AlertDialogHeader>
              <AlertDialogTitle>¿Cancelar esta consulta?</AlertDialogTitle>
              <AlertDialogDescription>
                Sale del expediente, con su nota y sus signos vitales, y no se puede recuperar.{dental && ' Lo que registraste en el odontograma se deshace.'}{appointmentId && ' La cita no se cancela: la puedes volver a atender.'}
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Volver</AlertDialogCancel>
              <AlertDialogAction variant="destructive" onClick={() => startTransition(async () => onError(await cancelEncounter(encounterId, { appointmentId, patientId })))}>Cancelar consulta</AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </>
    ),
    footer: (
      <section aria-labelledby="finish-title" className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3 rounded-xl bg-muted px-4 py-3">
        <div className="min-w-0 flex-1 basis-60">
          <h2 id="finish-title" className="font-semibold">Terminar la consulta</h2>
          <p className="text-muted-foreground">{missing.length > 0 ? `Falta: ${list.format(missing.map((label) => label.toLowerCase()))}.` : 'La nota tiene todo lo obligatorio.'}</p>
        </div>
        <div className="flex gap-2 max-sm:w-full max-sm:flex-col-reverse">
          <Button type="button" variant="destructive" disabled={busy} onClick={ask('cancel')}>{cancelling ? 'Cancelando…' : 'Cancelar consulta'}</Button>
          <Button type="button" disabled={busy} onClick={ask('complete')}>{completing ? 'Completando…' : 'Completar consulta'}</Button>
        </div>
      </section>
    ),
  };
}
