'use client';

import { useState, useTransition } from 'react';
import { chargeQuote } from '@/app/(clinica)/cobros/actions';
import { Button } from '@/components/ui/button';

/** Abre la cuenta de un presupuesto aceptado y va a ella para registrar el pago. */
export function ChargeQuoteButton({ id, label, variant, size }: { id: string; label?: string; variant?: 'default' | 'outline'; size?: 'default' | 'sm' }) {
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <Button type="button" variant={variant} size={size} disabled={pending} aria-label={label}
        onClick={() => startTransition(async () => setError((await chargeQuote(id))?.error ?? null))}>
        {pending ? 'Abriendo…' : 'Cobrar'}
      </Button>
      {error && <span role="alert" className="text-sm text-destructive">{error}</span>}
    </span>
  );
}
