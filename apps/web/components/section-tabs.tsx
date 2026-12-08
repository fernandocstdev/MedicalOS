'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { cn } from '@/lib/utils';

export interface SectionTab {
  href:   string;
  label:  string;
  /** Solo se marca en esa ruta exacta (la pestaña raíz de la sección) */
  exact?: boolean;
}

/** Pestañas de una sección (Agenda, Configuración) que siguen la ruta actual. */
export function SectionTabs({ label, tabs }: { label: string; tabs: SectionTab[] }) {
  const pathname = usePathname();
  const isActive = ({ href, exact }: SectionTab) => (exact ? pathname === href : pathname.startsWith(href));
  return (
    <nav aria-label={label} className="mb-6 inline-flex gap-1 rounded-full bg-muted p-1 text-sm">
      {tabs.map((tab) => (
        <Link
          key={tab.href}
          href={tab.href}
          aria-current={isActive(tab) ? 'page' : undefined}
          className={cn(
            'rounded-full px-4 py-1.5 text-muted-foreground transition-colors hover:text-foreground',
            isActive(tab) && 'bg-card font-medium text-foreground shadow-xs',
          )}
        >
          {tab.label}
        </Link>
      ))}
    </nav>
  );
}
