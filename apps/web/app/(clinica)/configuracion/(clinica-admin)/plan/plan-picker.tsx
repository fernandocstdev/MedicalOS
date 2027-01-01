'use client';

import { CheckIcon } from 'lucide-react';
import { useActionState, useState } from 'react';
import { PLAN_LABELS, PLAN_LIMITS, PLAN_PRICES, type BillingInterval, type PlanType } from '@medicalos/types';
import { SEGMENT, SEGMENTED } from '@/components/segmented';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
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
const MOST_DOCTORS = Math.max(...PLANS.map((plan) => PLAN_LIMITS[plan].maxDoctors));

function limitsOf(plan: PlanType): string[] {
  const { maxDoctors, maxBranches } = PLAN_LIMITS[plan];
  return [
    maxDoctors === 1 ? '1 médico' : `Hasta ${maxDoctors} médicos`,
    !Number.isFinite(maxBranches) ? 'Sucursales sin límite' : maxBranches === 1 ? '1 sucursal' : `Hasta ${maxBranches} sucursales`,
  ];
}

interface Props {
  /** El plan de hoy, aunque siga en prueba */
  plan:    string;
  /** Lo que ya paga la clínica; `null` si aún no contrata */
  current: { plan: string; interval: BillingInterval } | null;
  /** Hay cobro en línea; sin él solo se muestran los precios */
  canBuy:  boolean;
  /** Cómo contratar cuando no hay cobro en línea */
  hint?:   string;
}

/** Los tres planes lado a lado, con su precio por mes o por año. El botón lleva a la página de pago de Stripe. */
export function PlanPicker({ plan: mine, current, canBuy, hint }: Props) {
  const [interval, setInterval] = useState<BillingInterval>(current?.interval ?? 'month');
  const [state, formAction, pending] = useActionState(choosePlan, {});
  const yearly = interval === 'year';

  return (
    <section aria-labelledby="planes-titulo" className="@container">
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 id="planes-titulo" className="font-semibold">Elige tu plan</h2>
          <p className="text-muted-foreground">Mismas funciones en todos. Precios en pesos con IVA incluido.</p>
          {hint && <p className="text-muted-foreground">{hint}</p>}
        </div>
        <div role="group" aria-label="Cada cuánto pagar" className={SEGMENTED}>
          {INTERVALS.map(({ value, label }) => (
            <button key={value} type="button" aria-pressed={interval === value} onClick={() => setInterval(value)} className={SEGMENT}>{label}</button>
          ))}
        </div>
      </div>

      {state.error && <Alert variant="destructive" className="mb-3"><AlertDescription>{state.error}</AlertDescription></Alert>}

      <ul className="grid gap-3 @min-[38rem]:grid-cols-3">
        {PLANS.map((plan) => {
          const { month, year } = PLAN_PRICES[plan];
          const isMine     = mine === plan;
          const contracted = current?.plan === plan && current.interval === interval;
          const period     = yearly ? 'anual' : 'mensual';
          // El mismo plan con otro pago: «Cambiar» no diría a qué
          const label      = contracted ? 'Contratado' : !current ? 'Contratar' : current.plan === plan ? `Pasar a ${period}` : 'Cambiar';
          return (
            <li key={plan} className={cn('flex min-w-0 flex-col rounded-2xl border p-4.5', isMine && 'border-primary ring-1 ring-primary')}>
              <div className="flex min-h-5.5 items-center justify-between gap-2">
                <h3 className="text-lg font-semibold tracking-[-0.01em]">{PLAN_LABELS[plan]}</h3>
                {isMine && <span className="rounded-full bg-primary px-2 py-0.5 text-xs font-medium whitespace-nowrap text-primary-foreground">Tu plan</span>}
              </div>
              <p className="text-muted-foreground">{FOR_WHOM[plan]}</p>

              {/* Abajo de todo lo que puede ocupar dos líneas: los precios quedan a la misma altura */}
              <div className="mt-auto pt-5">
                <Doctors count={PLAN_LIMITS[plan].maxDoctors} />
                <p className="mt-5 flex flex-wrap items-baseline gap-x-1.5">
                  <span className="text-3xl font-semibold tracking-[-0.03em] tabular-nums">{formatPrice(yearly ? year : month)}</span>
                  <span className="text-muted-foreground">{yearly ? 'al año' : 'al mes'}</span>
                </p>
                <p className="text-xs text-muted-foreground tabular-nums">{yearly ? 'Equivale a' : 'Anual:'} {formatPrice(year / 12)} al mes</p>
                {canBuy && (
                  <form action={formAction} className="mt-4">
                    <input type="hidden" name="plan" value={plan} />
                    <input type="hidden" name="interval" value={interval} />
                    <Button type="submit" variant={isMine && !contracted ? 'default' : 'outline'} className="w-full" disabled={pending || contracted}
                      aria-label={`${label}: ${PLAN_LABELS[plan]} ${period}`}>
                      {label}
                    </Button>
                  </form>
                )}
              </div>

              <ul className="mt-4.5 flex flex-col gap-1.5 border-t pt-4">
                {limitsOf(plan).map((limit) => <Included key={limit} strong>{limit}</Included>)}
                <Included>Pacientes y demás usuarios sin límite</Included>
              </ul>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

const Included = ({ strong, children }: { strong?: boolean; children: string }) => (
  <li className="flex gap-2">
    <CheckIcon aria-hidden className="mt-0.75 size-3.5 shrink-0 text-muted-foreground" strokeWidth={2} />
    <span className={cn('min-w-0', strong && 'font-semibold')}>{children}</span>
  </li>
);

/** Cuántos médicos caben, de un vistazo: una persona por médico, de los que caben en el plan más grande. */
const Doctors = ({ count }: { count: number }) => (
  <div aria-hidden className="flex gap-0.75">
    {Array.from({ length: MOST_DOCTORS }, (_, index) => (
      <svg key={index} viewBox="0 0 13 15" className={cn('h-3.75 w-3.25 fill-current', index < count ? 'text-foreground' : 'text-foreground/15')}>
        <circle cx="6.5" cy="3.6" r="3.1" />
        <path d="M.6 15v-1.6a5.9 5.9 0 0 1 11.8 0V15z" />
      </svg>
    ))}
  </div>
);
