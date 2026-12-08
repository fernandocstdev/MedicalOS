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
    <nav aria-label="Secciones de la agenda" className="mb-6 flex gap-4 border-b text-sm">
      {TABS.map(({ href, label }) => (
        <Link
          key={href}
          href={href}
          aria-current={isActive(href) ? 'page' : undefined}
          className={cn(
            '-mb-px border-b-2 border-transparent px-1 pb-2 text-muted-foreground transition-colors hover:text-foreground',
            isActive(href) && 'border-primary font-medium text-foreground',
          )}
        >
          {label}
        </Link>
      ))}
    </nav>
  );
}
