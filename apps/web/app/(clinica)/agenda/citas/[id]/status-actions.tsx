'use client';

import { XCircleIcon } from 'lucide-react';
import { useState, useTransition, type ReactNode } from 'react';
import { APPOINTMENT_TRANSITIONS, type AppointmentStatusName } from '@medicalos/types';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { APPOINTMENT_STATUS_STYLES } from '@/components/appointment-status';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { cn } from '@/lib/utils';
import { changeStatus } from '../actions';

type Target = Exclude<AppointmentStatusName, 'PENDING'>;

/** Acción principal según el estado; el resto van como secundarias. */
const ACTIONS: Record<Target, { label: string; pending: string; variant: 'default' | 'outline' | 'destructive' }> = {
  CONFIRMED:   { label: 'Confirmar',        pending: 'Confirmando…',  variant: 'outline' },
  WAITING:     { label: 'Registrar llegada', pending: 'Registrando…', variant: 'outline' },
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
  /** Hoy es el día de la cita: habilita "Registrar llegada" */
  today:   boolean;
  /** Quien la ve es el médico de la cita: la consulta se inicia desde su propio botón, no desde aquí */
  ownEncounter: boolean;
  /** Con más acciones (enlaces), todas van en columnas con ícono, según quepan, y la principal arriba, a todo el ancho */
  children?: ReactNode;
}

/** Acción de la lista en columnas. */
export const ACTION_ITEM = 'justify-start px-2 font-normal text-foreground pointer-coarse:h-11 [&_svg]:text-muted-foreground';

/**
 * El botón principal es el siguiente paso más probable; el resto van de contorno. El día de la cita
 * es registrar la llegada; antes, confirmarla.
 */
const PRIMARY_ORDER: Record<'today' | 'other', Target[]> = {
  today: ['COMPLETED', 'WAITING', 'IN_PROGRESS', 'CONFIRMED'],
  other: ['COMPLETED', 'CONFIRMED', 'IN_PROGRESS'],
};

export function StatusActions({ id, status, started, today, ownEncounter, children }: Props) {
  const [pending, startTransition] = useTransition();
  const [running, setRunning] = useState<Target | null>(null);
  const [error, setError]     = useState<string>();
  const [reason, setReason]   = useState('');

  const targets = APPOINTMENT_TRANSITIONS[status].filter((target): target is Target =>
    target !== 'PENDING' && (target !== 'NO_SHOW' || started) && (target !== 'WAITING' || today) && (target !== 'IN_PROGRESS' || !ownEncounter));
  const menu = Boolean(children);
  if (targets.length === 0 && !menu) return null;

  const run = (target: Target, cancellationReason?: string) => {
    setError(undefined);
    setRunning(target);
    startTransition(async () => {
      const result = await changeStatus(id, target, cancellationReason);
      if (result.error) setError(result.error);
      setRunning(null);
    });
  };
  const primary = PRIMARY_ORDER[today ? 'today' : 'other'].find((target) => targets.includes(target));
  const variantOf = (target: Target) => (ownEncounter && target !== 'CANCELLED' ? 'outline' : target === primary ? 'default' : ACTIONS[target].variant);

  return (
    <div className="flex flex-col gap-3">
      {error && <Alert variant="destructive"><AlertDescription>{error}</AlertDescription></Alert>}
      <div className={menu ? 'grid grid-cols-[repeat(auto-fit,minmax(9.5rem,1fr))] gap-1' : 'flex flex-wrap gap-2'}>
        {targets.filter((target) => target !== 'CANCELLED').map((target) => {
          const item = menu && variantOf(target) !== 'default';
          const Icon = APPOINTMENT_STATUS_STYLES[target].icon;
          return (
            <Button key={target} variant={item ? 'ghost' : variantOf(target)} disabled={pending} onClick={() => run(target)}
              className={cn(item && ACTION_ITEM, menu && !item && 'order-first col-span-full mb-1')}>
              {item && <Icon />}{running === target ? ACTIONS[target].pending : ACTIONS[target].label}
            </Button>
          );
        })}
        {children}

        {targets.includes('CANCELLED') && (
          <AlertDialog onOpenChange={(open) => { if (!open) setReason(''); }}>
            <AlertDialogTrigger asChild>
              <Button variant={menu ? 'ghost' : 'destructive'} disabled={pending}
                className={cn(menu && [ACTION_ITEM, 'text-destructive hover:bg-destructive-soft hover:text-destructive [&_svg]:text-destructive'])}>
                {menu && <XCircleIcon />}{running === 'CANCELLED' ? ACTIONS.CANCELLED.pending : ACTIONS.CANCELLED.label}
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
