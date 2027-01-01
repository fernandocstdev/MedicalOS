'use client';

import { useState, useTransition } from 'react';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { SettingsAction } from '../../../settings-parts';
import { setBranchActive } from '../actions';

/** Desactivar (si ya nada la usa) o reactivar (si el plan lo permite) una sucursal. */
export function BranchStatus({ id, name, isActive }: { id: string; name: string; isActive: boolean }) {
  const [error, setError] = useState<string>();
  const [pending, startTransition] = useTransition();
  const run = (next: boolean) => startTransition(async () => setError((await setBranchActive(id, next)).error));

  return (
    <SettingsAction
      title={isActive ? 'Desactivar sucursal' : 'Reactivar sucursal'}
      description={isActive
        ? 'Deja de aparecer al armar horarios y agendar. Sus citas pasadas se conservan. Antes, cambia de lugar los turnos y las citas próximas que tenga.'
        : 'Vuelve a estar disponible para los horarios de los médicos. Cuenta contra el límite de sucursales de tu plan.'}
      error={error}
    >
      {isActive ? (
        <AlertDialog>
          <AlertDialogTrigger asChild>
            <Button variant="outline" disabled={pending}>{pending ? 'Desactivando…' : 'Desactivar'}</Button>
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>¿Desactivar {name}?</AlertDialogTitle>
              <AlertDialogDescription>Podrás reactivarla después si tu plan lo permite.</AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancelar</AlertDialogCancel>
              <AlertDialogAction onClick={() => run(false)}>Desactivar</AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      ) : (
        <Button variant="outline" disabled={pending} onClick={() => run(true)}>{pending ? 'Reactivando…' : 'Reactivar'}</Button>
      )}
    </SettingsAction>
  );
}
