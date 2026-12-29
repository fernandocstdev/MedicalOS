import { TriangleAlertIcon } from 'lucide-react';
import type { ReactNode } from 'react';

/** Alergias: lo más contrastado de la pantalla, siempre con ícono. */
export function AllergyChip({ children }: { children: ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1 rounded-2xl bg-primary px-2.5 py-0.5 text-xs font-medium text-primary-foreground">
      <TriangleAlertIcon aria-hidden className="size-3.5 shrink-0" strokeWidth={1.75} />{children}
    </span>
  );
}
