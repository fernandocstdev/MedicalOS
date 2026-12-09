'use client';

import { useState, useTransition } from 'react';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { setBranchActive } from '../actions';

/** Desactivar (si ya nada la usa) o reactivar (si el plan lo permite) una sucursal. */
export function BranchStatus({ id, name, isActive }: { id: string; name: string; isActive: boolean }) {
  const [error, setError] = useState<string>();
  const [pending, startTransition] = useTransition();
  const run = (next: boolean) => startTransition(async () => setError((await setBranchActive(id, next)).error));

  return (
    <Card>
      <CardHeader>
        <CardTitle>{isActive ? 'Desactivar sucursal' : 'Reactivar sucursal'}</CardTitle>
        <CardDescription>
          {isActive
            ? 'Deja de aparecer al armar horarios y agendar. Sus citas pasadas se conservan. Antes, cambia de lugar los turnos y las citas próximas que tenga.'
            : 'Vuelve a estar disponible para los horarios de los médicos. Cuenta contra el límite de sucursales de tu plan.'}
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col items-start gap-3">
        {error && <Alert variant="destructive"><AlertDescription>{error}</AlertDescription></Alert>}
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
      </CardContent>
    </Card>
  );
}
