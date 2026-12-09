'use client';

import { useState, useTransition } from 'react';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { cancelInvitation, resendInvitation, setUserActive } from '../actions';

type Run = (action: () => Promise<{ error?: string }>, done?: string) => void;

function useAction(): [Run, boolean, string | undefined, string | undefined] {
  const [pending, startTransition] = useTransition();
  const [error, setError]   = useState<string>();
  const [notice, setNotice] = useState<string>();
  const run: Run = (action, done) => {
    setError(undefined);
    setNotice(undefined);
    startTransition(async () => {
      const result = await action();
      if (result.error) setError(result.error);
      else if (done) setNotice(done);
    });
  };
  return [run, pending, error, notice];
}

/** Invitación pendiente: reenviar el correo o cancelarla. */
export function InvitationActions({ id, email, sentAt }: { id: string; email: string; sentAt: string | null }) {
  const [run, pending, error, notice] = useAction();
  return (
    <Card>
      <CardHeader>
        <CardTitle>Invitación pendiente</CardTitle>
        <CardDescription>
          {sentAt ? `Enviada a ${email} el ${sentAt}.` : `Enviada a ${email}.`} Al aceptarla y entrar con ese correo, su cuenta
          queda activa con el rol de arriba. Vence a los 30 días.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col items-start gap-3">
        {error && <Alert variant="destructive"><AlertDescription>{error}</AlertDescription></Alert>}
        {notice && <Alert><AlertDescription>{notice}</AlertDescription></Alert>}
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" disabled={pending} onClick={() => run(() => resendInvitation(id), 'Invitación reenviada.')}>
            Reenviar invitación
          </Button>
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button variant="destructive" disabled={pending}>Cancelar invitación</Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>¿Cancelar la invitación?</AlertDialogTitle>
                <AlertDialogDescription>El enlace del correo deja de funcionar y la persona sale de la lista. Puedes invitarla de nuevo después.</AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Volver</AlertDialogCancel>
                <AlertDialogAction variant="destructive" onClick={() => run(() => cancelInvitation(id))}>Cancelar invitación</AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </div>
      </CardContent>
    </Card>
  );
}

/** Desactivar (pierde el acceso al momento) o reactivar. */
export function UserStatus({ id, name, isActive }: { id: string; name: string; isActive: boolean }) {
  const [run, pending, error] = useAction();
  return (
    <Card>
      <CardHeader>
        <CardTitle>{isActive ? 'Desactivar acceso' : 'Reactivar acceso'}</CardTitle>
        <CardDescription>
          {isActive
            ? 'Deja de poder entrar a la clínica. Lo que registró y su historial en la bitácora se conservan.'
            : 'Vuelve a entrar con su misma cuenta y el rol de arriba, sin otra invitación.'}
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
                <AlertDialogTitle>¿Desactivar a {name}?</AlertDialogTitle>
                <AlertDialogDescription>Pierde el acceso de inmediato. Puedes reactivarlo cuando quieras.</AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Volver</AlertDialogCancel>
                <AlertDialogAction onClick={() => run(() => setUserActive(id, false))}>Desactivar</AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        ) : (
          <Button variant="outline" disabled={pending} onClick={() => run(() => setUserActive(id, true))}>
            {pending ? 'Reactivando…' : 'Reactivar'}
          </Button>
        )}
      </CardContent>
    </Card>
  );
}
