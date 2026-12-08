'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { cn } from '@/lib/utils';

const HOME_LINK   = { href: '/', label: 'Inicio' };
const AGENDA_LINK = { href: '/agenda', label: 'Agenda' };
const PATIENTS_LINK = { href: '/pacientes', label: 'Pacientes' };
const ADMIN_LINKS = [{ href: '/configuracion/aviso-de-privacidad', label: 'Configuración' }];

/** Navegación principal; marca la sección activa. */
export function MainNav({ isAdmin, showAgenda }: { isAdmin: boolean; showAgenda: boolean }) {
  const pathname = usePathname();
  const isActive = (href: string) => (href === '/' ? pathname === '/' : pathname.startsWith(href));

  return (
    <nav aria-label="Principal" className="-mx-1 flex min-w-0 flex-1 gap-1 overflow-x-auto px-1 text-sm">
      {[HOME_LINK, ...(showAgenda ? [AGENDA_LINK] : []), PATIENTS_LINK, ...(isAdmin ? ADMIN_LINKS : [])].map(({ href, label }) => (
        <Link
          key={href}
          href={href}
          aria-current={isActive(href) ? 'page' : undefined}
          className={cn(
            'shrink-0 rounded-md px-3 py-1.5 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground',
            isActive(href) && 'bg-muted font-medium text-foreground',
          )}
        >
          {label}
        </Link>
      ))}
    </nav>
  );
}
