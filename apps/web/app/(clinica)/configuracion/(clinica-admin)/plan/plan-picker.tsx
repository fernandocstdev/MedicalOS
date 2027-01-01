'use client';

import { useActionState, useState, type ReactNode } from 'react';
import { PLAN_LABELS, PLAN_LIMITS, PLAN_PRICES, type BillingInterval, type PlanType } from '@medicalos/types';
import { SEGMENT, SEGMENTED } from '@/components/segmented';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { formatPrice } from '@/lib/subscription';
import { choosePlan } from './actions';

const PLANS = Object.keys(PLAN_PRICES) as PlanType[];
const FOR_WHOM: Record<PlanType, string> = {
  STARTER: 'Para un médico que atiende solo',
  CLINICA: 'Para un consultorio compartido',
  PRO:     'Para una clínica con varias sedes',
};
const INTERVALS: { value: BillingInterval; label: string }[] = [{ value: 'month', label: 'Mensual' }, { value: 'year', label: 'Anual · 2 meses gratis' }];

function featuresOf(plan: PlanType): string[] {
  const { maxDoctors, maxBranches } = PLAN_LIMITS[plan];
  return [
    maxDoctors === 1 ? '1 médico' : `Hasta ${maxDoctors} médicos`,
    !Number.isFinite(maxBranches) ? 'sucursales sin límite' : maxBranches === 1 ? '1 sucursal' : `hasta ${maxBranches} sucursales`,
    'pacientes y demás usuarios sin límite',
  ];
}

interface Props {
  /** Lo que ya paga la clínica; `null` si aún no contrata */
  current: { plan: string; interval: BillingInterval } | null;
  /** Hay cobro en línea; sin él solo se muestran los precios */
  canBuy:  boolean;
  /** Ya tiene plan: los demás se ven al pedirlos */
  folded:  boolean;
  /** Otros botones de la suscripción, junto al de ver los planes */
  actions: ReactNode;
}

/** Los tres planes con su precio por mes o por año. El botón lleva a la página de pago de Stripe. */
export function PlanPicker({ current, canBuy, folded, actions }: Props) {
  const [open, setOpen]         = useState(!folded);
  const [interval, setInterval] = useState<BillingInterval>(current?.interval ?? 'month');
  const [state, formAction, pending] = useActionState(choosePlan, {});

  return (
    <>
      <div className="flex flex-wrap items-center gap-2 empty:hidden">
        {folded && <Button type="button" variant="outline" aria-expanded={open} aria-controls="planes" onClick={() => setOpen(!open)}>{canBuy ? 'Cambiar de plan' : 'Ver planes'}</Button>}
        {actions}
      </div>

      <section id="planes" aria-labelledby="planes-titulo" hidden={!open}>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 id="planes-titulo" className="font-semibold">Planes</h2>
            <p className="text-muted-foreground">Todos incluyen las mismas funciones. Precios en pesos con IVA incluido.</p>
          </div>
          <div role="group" aria-label="Cada cuánto pagar" className={SEGMENTED}>
            {INTERVALS.map(({ value, label }) => (
              <button key={value} type="button" aria-pressed={interval === value} onClick={() => setInterval(value)} className={SEGMENT}>{label}</button>
            ))}
          </div>
        </div>

        {state.error && <Alert variant="destructive" className="mb-3"><AlertDescription>{state.error}</AlertDescription></Alert>}

        <ul className="divide-y border-y">
          {PLANS.map((plan) => {
            const price     = PLAN_PRICES[plan][interval];
            const isCurrent = current?.plan === plan && current.interval === interval;
            return (
              <li key={plan} className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 py-4">
                <div className="min-w-0 flex-1 basis-56">
                  <h3 className="font-medium">{PLAN_LABELS[plan]}</h3>
                  <p className="text-muted-foreground">{FOR_WHOM[plan]}</p>
                  <p className="mt-1">{featuresOf(plan).join(' · ')}</p>
                </div>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                  <div className="sm:text-right">
                    <p><span className="text-lg font-semibold tabular-nums">{formatPrice(price)}</span> <span className="text-muted-foreground">{interval === 'month' ? 'al mes' : 'al año'}</span></p>
                    {interval === 'year' && <p className="text-xs text-muted-foreground tabular-nums">{formatPrice(price / 12)} al mes</p>}
                  </div>
                  {canBuy && (
                    <form action={formAction}>
                      <input type="hidden" name="plan" value={plan} />
                      <input type="hidden" name="interval" value={interval} />
                      <Button type="submit" variant="outline" className="min-w-24" disabled={pending || isCurrent}
                        aria-label={isCurrent ? undefined : `${current ? 'Cambiar a' : 'Contratar'} ${PLAN_LABELS[plan]} ${interval === 'month' ? 'mensual' : 'anual'}`}>
                        {isCurrent ? 'Tu plan' : current ? 'Cambiar' : 'Contratar'}
                      </Button>
                    </form>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      </section>
    </>
  );
}
