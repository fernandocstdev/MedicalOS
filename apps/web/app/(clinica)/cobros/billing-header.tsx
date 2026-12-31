import { PlusIcon } from 'lucide-react';
import Link from 'next/link';
import { SEGMENT, SEGMENTED } from '@/components/segmented';
import { Button } from '@/components/ui/button';

/** Título, cambio entre Cobros y Caja, y el botón principal. Es el mismo en las dos. */
export function BillingHeader({ section, description, canCharge }: { section: 'charges' | 'cash'; description: string; canCharge: boolean }) {
  return (
    <header className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3.5">
      <div className="min-w-0">
        <h1 className="text-2xl font-semibold tracking-[-0.02em]">Cobros</h1>
        <p className="text-muted-foreground tabular-nums">{description}</p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <nav aria-label="Sección" className={SEGMENTED}>
          <Link href="/cobros" aria-current={section === 'charges' ? 'page' : undefined} className={SEGMENT}>Cobros</Link>
          <Link href="/cobros/caja" aria-current={section === 'cash' ? 'page' : undefined} className={SEGMENT}>Caja</Link>
        </nav>
        {canCharge && <Button asChild><Link href="/cobros/nuevo"><PlusIcon data-icon="inline-start" strokeWidth={1.75} />Nuevo cobro</Link></Button>}
      </div>
    </header>
  );
}
