'use client';

import { useState, useTransition } from 'react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { openEncounter } from './actions';

interface Props {
  target:   { appointmentId: string } | { patientId: string };
  label:    string;
  variant?: 'default' | 'outline';
  size?:    'default' | 'sm';
}

/** Abre (o continúa) una consulta y va a ella. */
export function OpenEncounterButton({ target, label, variant = 'default', size = 'default' }: Props) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <>
      <Button variant={variant} size={size} disabled={pending} onClick={() => startTransition(async () => setError(await openEncounter(target)))}>
        {pending ? 'Abriendo…' : label}
      </Button>
      {error && <Alert variant="destructive" className="basis-full"><AlertDescription>{error}</AlertDescription></Alert>}
    </>
  );
}
