'use client';

import { UserButton } from '@clerk/nextjs';
import { CalendarIcon, ChartColumnIcon, HouseIcon, LifeBuoyIcon, PanelLeftIcon, SearchIcon, Settings2Icon, ShieldCheckIcon, UsersIcon, WalletIcon, type LucideIcon } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { LogoMark, Wordmark } from '@/components/logo';
import { PersonAvatar } from '@/components/person-avatar';
import { cn } from '@/lib/utils';

/** Foco visible de los controles del marco. */
export const FOCUS_RING = 'outline-none focus-visible:ring-2 focus-visible:ring-ring';

interface NavItem  { href: string; label: string; icon: LucideIcon }

/** Qué secciones ve quien entra, según su rol. */
export interface NavAccess { isAdmin: boolean; showAgenda: boolean; showBilling: boolean; showReports: boolean; /** Abre fichas de pacientes */ canOpenRecords: boolean }

interface NavGroup { title: string; items: NavItem[] }

/** Solo las secciones: sus subsecciones van dentro de cada vista. */
function navGroups({ isAdmin, showAgenda, showBilling, showReports }: NavAccess): NavGroup[] {
  const groups: NavGroup[] = [
    { title: 'Consultorio', items: [
      { href: '/', label: 'Inicio', icon: HouseIcon },
      ...(showAgenda ? [{ href: '/agenda', label: 'Agenda', icon: CalendarIcon }] : []),
      { href: '/pacientes', label: 'Pacientes', icon: UsersIcon },
    ] },
    { title: 'Administración', items: [
      ...(showBilling ? [{ href: '/cobros', label: 'Cobros', icon: WalletIcon }] : []),
      ...(showReports ? [{ href: '/reportes', label: 'Reportes', icon: ChartColumnIcon }] : []),
    ] },
    // Configuración la ven todos: Apariencia es personal
    { title: 'Ajustes', items: [
      ...(isAdmin ? [{ href: '/solicitudes-arco', label: 'Solicitudes ARCO', icon: ShieldCheckIcon }] : []),
      { href: '/configuracion', label: 'Configuración', icon: Settings2Icon },
      { href: '/soporte', label: 'Soporte', icon: LifeBuoyIcon },
    ] },
  ];
  // Un médico no cobra ni ve reportes: sin opciones, la sección no sale
  return groups.filter(({ items }) => items.length > 0);
}

interface SidebarProps {
  access:     NavAccess;
  tenantName: string;
  userName:   string;
  userInitials: string;
  /** Barra fija de tablet/escritorio: en tablet siempre va solo con íconos. */
  compact?:   boolean;
  /** En escritorio, cerrada por el usuario: solo íconos. */
  collapsed?: boolean;
  onToggle?:  () => void;
  onSearch:   () => void;
  /** Panel móvil: se cierra al elegir una opción. */
  onNavigate?: () => void;
}

/** Lo que no está en el menú marca la sección desde la que se llega. */
const PARENTS: Record<string, string> = { estudios: '/', consultas: '/agenda', documentos: '/agenda', presupuestos: '/pacientes' };

export function Sidebar({ access, tenantName, userName, userInitials, compact = false, collapsed = false, onToggle, onSearch, onNavigate }: SidebarProps) {
  const pathname = usePathname();
  // Cuándo la barra va solo con íconos: en tablet siempre; en escritorio, si el usuario la cerró
  const railHidden = !compact ? '' : collapsed ? 'md:sr-only' : 'md:max-lg:sr-only';
  const railGone   = !compact ? '' : collapsed ? 'md:hidden' : 'md:max-lg:hidden';
  const railCenter = !compact ? '' : collapsed ? 'md:justify-center md:px-0' : 'md:max-lg:justify-center md:max-lg:px-0';

  return (
    <div className="group/sidebar flex h-full flex-col gap-5.5 overflow-y-auto px-3 py-4.5">
      <div className={cn('flex min-h-7 items-center gap-2 px-2.5', railCenter, !compact && 'pr-11', collapsed && 'md:flex-col md:gap-3')}>
        <span title={tenantName} className="flex items-center gap-2">
          <LogoMark className="size-5.5" />
          <Wordmark className={cn('h-[11px]', railGone)} />
        </span>
        {/* Con la barra abierta solo sale al acercarse; con pantalla táctil no hay cursor y se queda a la vista */}
        {onToggle && (
          <button type="button" onClick={onToggle} aria-label={collapsed ? 'Abrir barra lateral' : 'Cerrar barra lateral'}
            aria-expanded={!collapsed} title={collapsed ? 'Abrir barra lateral' : 'Cerrar barra lateral'}
            className={cn('hidden size-7 shrink-0 items-center justify-center rounded-lg text-muted-foreground transition duration-150 hover:bg-sidebar-accent hover:text-foreground lg:flex pointer-coarse:size-10', FOCUS_RING,
              !collapsed && '-mr-1.5 ml-auto pointer-fine:opacity-0 pointer-fine:group-hover/sidebar:opacity-100 pointer-fine:focus-visible:opacity-100')}>
            <PanelLeftIcon className="size-4" strokeWidth={1.75} />
          </button>
        )}
      </div>

      <button type="button" onClick={onSearch} aria-label="Buscar paciente" aria-keyshortcuts="Meta+K Control+K" title={compact ? 'Buscar paciente' : undefined}
        className={cn('flex h-10 shrink-0 items-center gap-2.25 rounded-lg bg-sidebar-accent px-2.5 text-left text-sm text-sidebar-foreground transition-colors duration-150 hover:text-foreground lg:h-8', FOCUS_RING, railCenter)}>
        <SearchIcon aria-hidden className="size-4 shrink-0" strokeWidth={1.75} />
        <span className={cn('flex-1 truncate', railHidden)}>Buscar</span>
        <kbd aria-hidden className={cn('font-sans text-xs text-muted-foreground pointer-coarse:hidden', railGone)}>⌘K</kbd>
      </button>

      <nav aria-label="Principal" className="flex flex-1 flex-col gap-5.5">
        {navGroups(access).map(({ title, items }) => (
          <div key={title}>
            <p className={cn('mb-1 px-2.5 text-xs leading-4.5 text-muted-foreground', railHidden)}>{title}</p>
            <ul aria-label={title} className="flex flex-col gap-0.5">
              {items.map(({ href, label, icon: Icon }) => {
                const active = pathname === href || (href !== '/' && pathname.startsWith(`${href}/`)) || PARENTS[pathname.split('/')[1] ?? ''] === href;
                return (
                  <li key={href}>
                    <Link href={href} onClick={onNavigate} title={compact ? label : undefined} aria-current={active ? 'page' : undefined}
                      className={cn(
                        'flex h-11 items-center gap-2.25 rounded-lg px-2.5 text-sm text-sidebar-foreground transition-colors duration-150 hover:bg-sidebar-accent lg:h-8',
                        active && 'bg-card font-medium text-sidebar-accent-foreground shadow-xs hover:bg-card dark:bg-sidebar-accent dark:hover:bg-sidebar-accent', FOCUS_RING, railCenter,
                      )}>
                      <Icon className="size-4 shrink-0" strokeWidth={1.75} aria-hidden />
                      <span className={cn('truncate', railHidden)}>{label}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>

      <div className={cn('relative flex min-h-10 items-center gap-2.25 rounded-lg px-2.5 transition-colors duration-150 hover:bg-sidebar-accent has-focus-visible:ring-2 has-focus-visible:ring-ring lg:min-h-8', railCenter)}>
        <PersonAvatar initials={userInitials} className="size-6.5 bg-foreground/10 text-[10px]" />
        <span className={cn('min-w-0 truncate text-sm font-medium', railHidden)}>{userName}</span>
        {/* El menú de la cuenta es de Clerk: su botón, transparente, cubre el renglón completo */}
        <span className="absolute inset-0 opacity-0 [&_button]:size-full! [&_div]:size-full!"><UserButton /></span>
      </div>
    </div>
  );
}
