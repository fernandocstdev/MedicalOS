'use client';

import { useState, useTransition } from 'react';
import { Button } from '@/components/ui/button';
import { SettingsAction } from '../../../settings-parts';
import { setServiceActive } from '../actions';

/** Desactivar (deja de ofrecerse al agendar; las citas ya agendadas lo conservan) o reactivar. */
export function ServiceStatus({ id, isActive }: { id: string; isActive: boolean }) {
  const [error, setError] = useState<string>();
  const [pending, startTransition] = useTransition();
  const run = () => startTransition(async () => setError((await setServiceActive(id, !isActive)).error));

  return (
    <SettingsAction
      title={isActive ? 'Desactivar servicio' : 'Reactivar servicio'}
      description={isActive
        ? 'Deja de aparecer al agendar. Las citas que ya lo tienen no cambian.'
        : 'Vuelve a aparecer al agendar con los médicos que lo ofrecen.'}
      error={error}
    >
      <Button variant="outline" disabled={pending} onClick={run}>{pending ? 'Guardando…' : isActive ? 'Desactivar' : 'Reactivar'}</Button>
    </SettingsAction>
  );
}
