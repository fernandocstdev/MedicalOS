'use client';

import { CheckIcon, XIcon } from 'lucide-react';
import { useState, useTransition } from 'react';
import type { QuoteStatus } from '@medicalos/types';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { respondQuote } from '../actions';

/** Registra lo que dijo el paciente; se puede corregir mientras el presupuesto siga vigente. */
export function QuoteResponse({ id, status }: { id: string; status: QuoteStatus }) {
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const respond = (accepted: boolean) => startTransition(async () => setError(await respondQuote(id, accepted)));

  return (
    <div className="mt-3.5 flex flex-col gap-3">
      <div className="flex flex-wrap gap-2">
        {status !== 'ACCEPTED' && (
          <Button type="button" variant="outline" disabled={pending} onClick={() => respond(true)}><CheckIcon /> {status === 'REJECTED' ? 'Cambiar a aceptado' : 'Lo aceptó'}</Button>
        )}
        {status !== 'REJECTED' && (
          <Button type="button" variant="outline" disabled={pending} onClick={() => respond(false)}><XIcon /> {status === 'ACCEPTED' ? 'Cambiar a rechazado' : 'Lo rechazó'}</Button>
        )}
      </div>
      {error && <Alert variant="destructive"><AlertDescription>{error}</AlertDescription></Alert>}
    </div>
  );
}
