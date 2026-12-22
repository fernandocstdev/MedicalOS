'use client';

import { useActionState } from 'react';
import { Button } from '@/components/ui/button';
import { openPortal } from './actions';

/** Lleva al portal de Stripe: forma de pago, facturas y cancelar. */
export function PortalButton({ label, primary }: { label: string; primary: boolean }) {
  const [state, formAction, pending] = useActionState(openPortal, {});
  return (
    <form action={formAction} className="flex flex-col items-start gap-2">
      <Button type="submit" variant={primary ? 'default' : 'outline'} disabled={pending}>{label}</Button>
      {state.error && <p role="alert" className="text-sm text-destructive">{state.error}</p>}
    </form>
  );
}
