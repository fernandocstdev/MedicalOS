import { ChevronLeftIcon } from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { Button } from '@/components/ui/button';

/** Fila al pie de un paso: `nav` (regresar, saltar) y a la derecha el botón principal. */
export function StepActions({ nav, children }: { nav?: ReactNode; children?: ReactNode }) {
  return (
    <div className="mt-1.5 flex flex-wrap items-center justify-end gap-2 border-t pt-4.5">
      {nav}{children}
    </div>
  );
}

/** Regresar al paso anterior y avanzar sin guardar. */
export function StepNav({ backHref, backLabel = 'Atrás', skipHref }: { backHref?: string; backLabel?: string; skipHref?: string }) {
  return (
    <>
      <div className="mr-auto">
        {backHref && (
          <Button asChild variant="outline">
            <Link href={backHref}><ChevronLeftIcon data-icon="inline-start" aria-hidden strokeWidth={1.75} /><span className="max-sm:sr-only">{backLabel}</span></Link>
          </Button>
        )}
      </div>
      {skipHref && <Button asChild variant="ghost"><Link href={skipHref}><span>Saltar<span className="max-sm:hidden"> este paso</span></span></Link></Button>}
    </>
  );
}
