'use client';

import { useState, useTransition } from 'react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { setServiceActive } from '../actions';

/** Desactivar (deja de ofrecerse al agendar; las citas ya agendadas lo conservan) o reactivar. */
export function ServiceStatus({ id, isActive }: { id: string; isActive: boolean }) {
  const [error, setError] = useState<string>();
  const [pending, startTransition] = useTransition();
  const run = () => startTransition(async () => setError((await setServiceActive(id, !isActive)).error));

  return (
    <Card>
      <CardHeader>
        <CardTitle>{isActive ? 'Desactivar servicio' : 'Reactivar servicio'}</CardTitle>
        <CardDescription>
          {isActive
            ? 'Deja de aparecer al agendar. Las citas que ya lo tienen no cambian.'
            : 'Vuelve a aparecer al agendar con los médicos que lo ofrecen.'}
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col items-start gap-3">
        {error && <Alert variant="destructive"><AlertDescription>{error}</AlertDescription></Alert>}
        <Button variant="outline" disabled={pending} onClick={run}>
          {pending ? 'Guardando…' : isActive ? 'Desactivar' : 'Reactivar'}
        </Button>
      </CardContent>
    </Card>
  );
}
