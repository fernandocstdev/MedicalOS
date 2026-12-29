'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useRef } from 'react';
import { cn } from '@/lib/utils';

export interface SectionTab {
  href:   string;
  label:  string;
  /** Solo se marca en esa ruta exacta (la pestaña raíz de la sección) */
  exact?: boolean;
}

/** Pestañas de una sección (Agenda, Cobros, Configuración) que siguen la ruta actual. La barra lateral solo lleva a la sección. */
export function SectionTabs({ label, tabs }: { label: string; tabs: SectionTab[] }) {
  const pathname = usePathname();
  const isActive = ({ href, exact }: SectionTab) => (exact ? pathname === href : pathname.startsWith(href));
  const strip = useRef<HTMLElement>(null);
  // Si no caben todas, la actual se deja a la vista
  useEffect(() => {
    const current = strip.current?.querySelector<HTMLElement>('[aria-current]');
    if (strip.current && current) strip.current.scrollLeft = current.offsetLeft - (strip.current.clientWidth - current.offsetWidth) / 2;
  }, [pathname]);
  return (
    <nav ref={strip} aria-label={label} className="relative mb-6 flex w-fit max-w-full gap-0.5 overflow-x-auto rounded-lg bg-secondary p-0.5 text-sm">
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
