import Link from 'next/link';
import type { ReactNode } from 'react';
import { Card, CardContent } from '@/components/ui/card';

/** Indicador numérico. Con `href`, lleva al detalle. */
export function Stat({ label, value, hint, href }: { label: string; value: ReactNode; hint?: string; href?: string }) {
  return (
    <Card className="relative py-4">
      <CardContent className="px-4">
        <p className="text-xs text-muted-foreground">
          {href ? <Link href={href} className="after:absolute after:inset-0 after:rounded-xl hover:text-foreground focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-ring">{label}</Link> : label}
        </p>
        <p className="mt-1 text-2xl font-semibold tracking-[-0.02em] tabular-nums">{value}</p>
        {hint && <p className="mt-0.5 text-xs text-muted-foreground">{hint}</p>}
      </CardContent>
    </Card>
  );
}

export function StatGrid({ children }: { children: ReactNode }) {
  return <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">{children}</div>;
}
