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

/**
 * Pestañas de una sección (Agenda, Configuración) que siguen la ruta actual. En escritorio, con la barra lateral
 * abierta, las subsecciones ya están ahí: las pestañas solo salen cuando la barra va con íconos y en móvil.
 */
export function SectionTabs({ label, tabs }: { label: string; tabs: SectionTab[] }) {
  const pathname = usePathname();
  const isActive = ({ href, exact }: SectionTab) => (exact ? pathname === href : pathname.startsWith(href));
  return (
    <nav aria-label={label} className="mb-6 flex w-fit max-w-full gap-0.5 overflow-x-auto rounded-lg bg-secondary p-0.5 text-sm lg:group-data-[sidebar=open]/shell:hidden">
      {tabs.map((tab) => (
        <Link
          key={tab.href}
          href={tab.href}
          aria-current={isActive(tab) ? 'page' : undefined}
          className={cn(
            'shrink-0 whitespace-nowrap rounded-md px-3 py-1 text-muted-foreground transition-colors hover:text-foreground',
            isActive(tab) && 'bg-card font-medium text-foreground shadow-xs dark:bg-input',
          )}
        >
          {tab.label}
        </Link>
      ))}
    </nav>
  );
}
