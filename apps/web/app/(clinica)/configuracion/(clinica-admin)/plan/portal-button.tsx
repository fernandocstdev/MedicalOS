'use client';

import { useActionState } from 'react';
import { Button } from '@/components/ui/button';
import { openPortal } from './actions';

/** Lleva al portal de Stripe: forma de pago, facturas y cancelar. */
export function PortalButton({ label, primary }: { label: string; primary: boolean }) {
  const [state, formAction, pending] = useActionState(openPortal, {});
  return (
    <form action={formAction} className="contents">
      <Button type="submit" variant={primary ? 'default' : 'outline'} disabled={pending}>{label}</Button>
      {state.error && <p role="alert" className="order-last w-full text-destructive">{state.error}</p>}
    </form>
  );
}
