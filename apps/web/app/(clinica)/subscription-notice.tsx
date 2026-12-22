'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';
import type { PaidPeriod, Trial } from '@medicalos/types';

/** Con estos días o menos, el aviso sale en todas las pantallas y para todo el equipo. */
const LAST_DAYS = 3;
/** Con cuánta anticipación se recuerda renovar un pago hecho por fuera: hay que dar tiempo a la transferencia. */
const RENEWAL_DAYS = 5;
/** `2027-01-10` → `10 de enero` */
const dayAndMonth = (day: string) => new Date(`${day}T12:00:00Z`).toLocaleDateString('es-MX', { day: 'numeric', month: 'long', timeZone: 'UTC' });

const PLAN_PATH = '/configuracion/plan';

interface Props {
  tenant:  { status: string; trial: Trial | null; paidPeriod: PaidPeriod | null; readOnly: boolean };
  isAdmin: boolean;
}

function noticeFor({ tenant: { status, trial, paidPeriod, readOnly }, isAdmin }: Props, isHome: boolean): { text: ReactNode; action: string } | null {
  if (readOnly) {
    return {
      text:   <><strong className="font-medium">{trial ? 'La prueba gratis terminó.' : 'La suscripción terminó.'}</strong> Puedes consultar y descargar todo, pero no registrar nada nuevo.</>,
      action: 'Contratar un plan',
    };
  }
  // Se sigue trabajando mientras se reintenta el cobro: solo le toca a quien puede arreglarlo
  if (status === 'PAST_DUE') return isAdmin ? { text: 'No pudimos cobrar tu suscripción. Revisa tu forma de pago para no perder el acceso.', action: 'Revisar pago' } : null;
  if (paidPeriod) {
    const { daysLeft, paidUntil, graceEndsOn } = paidPeriod;
    if (!isAdmin || daysLeft > RENEWAL_DAYS) return null;
    return {
      text: daysLeft < 0 ? `Tu pago venció el ${dayAndMonth(paidUntil)}. Renueva a más tardar el ${dayAndMonth(graceEndsOn)} para seguir trabajando.`
        : daysLeft === 0 ? 'Tu plan está pagado hasta hoy.'
        : `Tu plan está pagado hasta el ${dayAndMonth(paidUntil)}.`,
      action: 'Renovar',
    };
  }
  if (!trial || (trial.daysLeft > LAST_DAYS && !(isAdmin && isHome))) return null;
  return {
    text: trial.daysLeft === 0 ? 'Tu prueba gratis termina hoy.'
      : trial.daysLeft === 1 ? 'Tu prueba gratis termina mañana.'
      : `Te quedan ${trial.daysLeft} días de prueba gratis.`,
    action: 'Ver planes',
  };
}

/** Días que quedan de prueba (en el inicio, al administrador), pago pendiente o por renovar, o clínica en solo lectura (en todas partes). */
export function SubscriptionNotice(props: Props) {
  const pathname = usePathname();
  const notice   = noticeFor(props, pathname === '/');
  if (!notice || pathname === PLAN_PATH) return null;

  return (
    <div role="status" className="mb-6 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 rounded-xl bg-secondary px-4 py-2.5 text-sm text-accent-foreground print:hidden">
      <p>{notice.text}</p>
      {props.isAdmin
        ? <Link href={PLAN_PATH} className="font-medium underline underline-offset-4">{notice.action}</Link>
        : props.tenant.readOnly && <span>Avisa a tu administrador.</span>}
    </div>
  );
}
