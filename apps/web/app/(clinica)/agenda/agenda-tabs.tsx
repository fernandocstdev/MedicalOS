'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { cn } from '@/lib/utils';

const TABS = [
  { href: '/agenda', label: 'Disponibilidad' },
  { href: '/agenda/medicos', label: 'Médicos' },
];

export function AgendaTabs() {
  const pathname = usePathname();
  const isActive = (href: string) => (href === '/agenda' ? pathname === '/agenda' : pathname.startsWith(href));
  return (
    <nav aria-label="Secciones de la agenda" className="mb-6 inline-flex gap-1 rounded-full bg-muted p-1 text-sm">
      {TABS.map(({ href, label }) => (
        <Link
          key={href}
          href={href}
          aria-current={isActive(href) ? 'page' : undefined}
          className={cn(
            'rounded-full px-4 py-1.5 text-muted-foreground transition-colors hover:text-foreground',
            isActive(href) && 'bg-card font-medium text-foreground shadow-xs',
          )}
        >
          {label}
        </Link>
      ))}
    </nav>
  );
}
