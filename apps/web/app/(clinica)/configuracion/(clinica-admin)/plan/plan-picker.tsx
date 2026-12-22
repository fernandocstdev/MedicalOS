'use client';

import { CheckIcon } from 'lucide-react';
import { useActionState, useState } from 'react';
import { PLAN_LABELS, PLAN_LIMITS, PLAN_PRICES, type BillingInterval, type PlanType } from '@medicalos/types';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { formatPrice } from '@/lib/subscription';
import { cn } from '@/lib/utils';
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
    !Number.isFinite(maxBranches) ? 'Sucursales sin límite' : maxBranches === 1 ? '1 sucursal' : `Hasta ${maxBranches} sucursales`,
    'Pacientes y demás usuarios sin límite',
  ];
}

interface Props {
  /** Lo que ya paga la clínica; `null` si aún no contrata */
  current: { plan: string; interval: BillingInterval } | null;
  /** Hay cobro en línea; sin él solo se muestran los precios */
  canBuy:  boolean;
}

/** Los tres planes con su precio por mes o por año. El botón lleva a la página de pago de Stripe. */
export function PlanPicker({ current, canBuy }: Props) {
  const [interval, setInterval] = useState<BillingInterval>(current?.interval ?? 'month');
  const [state, formAction, pending] = useActionState(choosePlan, {});

  return (
    <section aria-labelledby="planes" className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 id="planes" className="text-lg font-medium tracking-tight">Planes</h2>
          <p className="text-sm text-muted-foreground">Todos incluyen las mismas funciones. Precios en pesos con IVA incluido.</p>
        </div>
        <div role="group" aria-label="Cada cuánto pagar" className="flex rounded-lg bg-muted p-1">
          {INTERVALS.map(({ value, label }) => (
            <button key={value} type="button" aria-pressed={interval === value} onClick={() => setInterval(value)}
              className="h-8 rounded-md px-3 text-sm text-muted-foreground transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50 aria-pressed:bg-card aria-pressed:font-medium aria-pressed:text-foreground pointer-coarse:h-10">
              {label}
            </button>
          ))}
        </div>
      </div>

      {state.error && <Alert variant="destructive"><AlertDescription>{state.error}</AlertDescription></Alert>}

      <ul className="grid gap-4 md:grid-cols-3">
        {PLANS.map((plan) => {
          const price     = PLAN_PRICES[plan][interval];
          const isCurrent = current?.plan === plan && current.interval === interval;
          return (
            <li key={plan}>
              <Card className={cn('h-full', isCurrent && 'border-primary')}>
                <CardContent className="flex h-full flex-col gap-4">
                  <div>
                    <h3 className="font-medium">{PLAN_LABELS[plan]}</h3>
                    <p className="text-sm text-muted-foreground">{FOR_WHOM[plan]}</p>
                  </div>
                  <div>
                    <p><span className="text-3xl font-medium tracking-tight tabular-nums">{formatPrice(price)}</span> <span className="text-sm text-muted-foreground">{interval === 'month' ? 'al mes' : 'al año'}</span></p>
                    {interval === 'year' && <p className="text-sm text-muted-foreground">Equivale a {formatPrice(price / 12)} al mes</p>}
                  </div>
                  <ul className="flex flex-col gap-2 text-sm">
                    {featuresOf(plan).map((feature) => (
                      <li key={feature} className="flex gap-2"><CheckIcon aria-hidden strokeWidth={1.75} className="mt-0.5 size-4 shrink-0 text-primary" /> {feature}</li>
                    ))}
                  </ul>
                  {canBuy && (
                    <form action={formAction} className="mt-auto">
                      <input type="hidden" name="plan" value={plan} />
                      <input type="hidden" name="interval" value={interval} />
                      <Button type="submit" variant="outline" className="w-full" disabled={pending || isCurrent}
                        aria-label={isCurrent ? undefined : `${current ? 'Cambiar a' : 'Contratar'} ${PLAN_LABELS[plan]} ${interval === 'month' ? 'mensual' : 'anual'}`}>
                        {isCurrent ? 'Tu plan' : current ? 'Cambiar a este plan' : `Contratar ${PLAN_LABELS[plan]}`}
                      </Button>
                    </form>
                  )}
                </CardContent>
              </Card>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
