'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { Trial } from '@medicalos/types';

/** Con estos días o menos, el aviso sale en todas las pantallas y para todo el equipo. */
const LAST_DAYS = 3;
const PLAN_PATH = '/configuracion/plan';

interface Props { trial: Trial | null; readOnly: boolean; isAdmin: boolean }

/** Días que quedan de prueba (en el inicio, al administrador) o que la clínica quedó en solo lectura (en todas partes). */
export function SubscriptionNotice({ trial, readOnly, isAdmin }: Props) {
  const pathname = usePathname();
  if (!trial || pathname === PLAN_PATH) return null;
  const { daysLeft } = trial;
  if (!readOnly && daysLeft > LAST_DAYS && !(isAdmin && pathname === '/')) return null;

  return (
    <div role="status" className="mb-6 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 rounded-xl bg-secondary px-4 py-2.5 text-sm text-accent-foreground print:hidden">
      <p>
        {readOnly ? (
          <><strong className="font-medium">La prueba gratis terminó.</strong> Puedes consultar y descargar todo, pero no registrar nada nuevo.</>
        ) : daysLeft === 0 ? 'Tu prueba gratis termina hoy.'
          : daysLeft === 1 ? 'Tu prueba gratis termina mañana.'
          : `Te quedan ${daysLeft} días de prueba gratis.`}
      </p>
      {isAdmin
        ? <Link href={PLAN_PATH} className="font-medium underline underline-offset-4">{readOnly ? 'Activar la clínica' : 'Ver plan'}</Link>
        : readOnly && <span>Avisa a tu administrador.</span>}
    </div>
  );
}
