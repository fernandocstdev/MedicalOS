'use client';

import { useState, useTransition } from 'react';
import { APPOINTMENT_TRANSITIONS, type AppointmentStatusName } from '@medicalos/types';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { changeStatus } from '../actions';

type Target = Exclude<AppointmentStatusName, 'PENDING'>;

/** Acción principal según el estado; el resto van como secundarias. */
const ACTIONS: Record<Target, { label: string; pending: string; variant: 'default' | 'outline' | 'destructive' }> = {
  CONFIRMED:   { label: 'Confirmar',        pending: 'Confirmando…',  variant: 'default' },
  IN_PROGRESS: { label: 'Iniciar consulta', pending: 'Iniciando…',    variant: 'outline' },
  COMPLETED:   { label: 'Completar',        pending: 'Completando…',  variant: 'default' },
  NO_SHOW:     { label: 'No asistió',       pending: 'Guardando…',    variant: 'outline' },
  CANCELLED:   { label: 'Cancelar cita',    pending: 'Cancelando…',   variant: 'destructive' },
};

interface Props {
  id:      string;
  status:  AppointmentStatusName;
  /** La cita ya empezó: habilita "No asistió" */
  started: boolean;
}

export function StatusActions({ id, status, started }: Props) {
  const [pending, startTransition] = useTransition();
  const [running, setRunning] = useState<Target | null>(null);
  const [error, setError]     = useState<string>();
  const [reason, setReason]   = useState('');

  const targets = APPOINTMENT_TRANSITIONS[status].filter((target): target is Target =>
    target !== 'PENDING' && (target !== 'NO_SHOW' || started));
  if (targets.length === 0) return null;

  const run = (target: Target, cancellationReason?: string) => {
    setError(undefined);
    setRunning(target);
    startTransition(async () => {
      const result = await changeStatus(id, target, cancellationReason);
      if (result.error) setError(result.error);
      setRunning(null);
    });
  };
  // Un solo primario: si hay "Confirmar", "Iniciar consulta" queda de contorno; si no, pasa a primario
  const variantOf = (target: Target) =>
    target === 'IN_PROGRESS' && !targets.includes('CONFIRMED') ? 'default' : ACTIONS[target].variant;

  return (
    <div className="flex flex-col gap-3">
      {error && <Alert variant="destructive"><AlertDescription>{error}</AlertDescription></Alert>}
      <div className="flex flex-wrap gap-2">
        {targets.filter((target) => target !== 'CANCELLED').map((target) => (
          <Button key={target} variant={variantOf(target)} disabled={pending} onClick={() => run(target)}>
            {running === target ? ACTIONS[target].pending : ACTIONS[target].label}
          </Button>
        ))}

        {targets.includes('CANCELLED') && (
          <AlertDialog onOpenChange={(open) => { if (!open) setReason(''); }}>
            <AlertDialogTrigger asChild>
              <Button variant="destructive" disabled={pending}>
                {running === 'CANCELLED' ? ACTIONS.CANCELLED.pending : ACTIONS.CANCELLED.label}
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>¿Cancelar esta cita?</AlertDialogTitle>
                <AlertDialogDescription>El horario queda libre para agendar a alguien más. No se puede deshacer.</AlertDialogDescription>
              </AlertDialogHeader>
              <div className="flex flex-col gap-2">
                <Label htmlFor="cancellation-reason">Motivo</Label>
                <Input id="cancellation-reason" value={reason} maxLength={500} placeholder="Opcional"
                  onChange={(event) => setReason(event.target.value)} />
              </div>
              <AlertDialogFooter>
                <AlertDialogCancel>Volver</AlertDialogCancel>
                <AlertDialogAction variant="destructive" onClick={() => run('CANCELLED', reason)}>Cancelar cita</AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        )}
      </div>
    </div>
  );
}
