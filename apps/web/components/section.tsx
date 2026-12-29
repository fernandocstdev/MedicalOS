import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

/** Apartado sin tarjeta: título, acción opcional a la derecha y su contenido. */
export function Section({ title, action, className, children }: { title: ReactNode; action?: ReactNode; className?: string; children: ReactNode }) {
  return (
    <section className={cn('min-w-0', className)}>
      <div className="mb-2 flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
        <h2 className="min-w-0 font-semibold">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

/** Recuadro de datos. */
export function Facts({ className, children }: { className?: string; children: ReactNode }) {
  return <dl className={cn('divide-y rounded-xl bg-muted px-4', className)}>{children}</dl>;
}

/** Un dato: su nombre a la izquierda y el valor a la derecha; si no caben, el valor va abajo. */
export function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex min-h-11 flex-wrap items-center justify-between gap-x-4 gap-y-1 py-2.5">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="max-w-full min-w-0 wrap-anywhere tabular-nums">{children}</dd>
    </div>
  );
}
