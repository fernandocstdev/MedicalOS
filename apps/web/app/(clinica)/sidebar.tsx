'use client';

import { CalendarDaysIcon, ChartColumnIcon, ChevronDownIcon, HouseIcon, LifeBuoyIcon, PanelLeftIcon, ScrollTextIcon, SettingsIcon, ShieldCheckIcon, UsersIcon, WalletIcon, type LucideIcon } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useId, useState } from 'react';
import { LogoMark, Wordmark } from '@/components/logo';
import { cn } from '@/lib/utils';

/** Foco visible de los controles del marco. */
export const FOCUS_RING = 'outline-none focus-visible:ring-2 focus-visible:ring-ring';

interface NavChild { href: string; label: string; /** Solo se marca en esa ruta exacta */ exact?: boolean }
interface NavItem  { href: string; label: string; icon: LucideIcon; children?: NavChild[] }

/** Qué secciones ve quien entra, según su rol. */
export interface NavAccess { isAdmin: boolean; showAgenda: boolean; showBilling: boolean; showReports: boolean }

/** Las subsecciones son las mismas que las pestañas (`SectionTabs`) de cada sección. */
function navItems({ isAdmin, showAgenda, showBilling, showReports }: NavAccess): { main: NavItem[]; settings: NavItem[] } {
  return {
    main: [
      { href: '/', label: 'Inicio', icon: HouseIcon },
      ...(showAgenda ? [{ href: '/agenda', label: 'Agenda', icon: CalendarDaysIcon, children: [
        { href: '/agenda', label: 'Calendario', exact: true }, { href: '/agenda/medicos', label: 'Médicos' },
      ] }] : []),
      { href: '/pacientes', label: 'Pacientes', icon: UsersIcon },
      ...(showBilling ? [{ href: '/cobros', label: 'Cobros', icon: WalletIcon, children: [
        { href: '/cobros', label: 'Cobros', exact: true }, { href: '/cobros/caja', label: 'Caja' },
      ] }] : []),
      ...(showReports ? [{ href: '/reportes', label: 'Reportes', icon: ChartColumnIcon, children: isAdmin ? [
        { href: '/reportes', label: 'Ingresos', exact: true }, { href: '/reportes/actividad', label: 'Actividad' },
      ] : undefined }] : []),
    ],
    // Configuración la ven todos (Apariencia es personal); lo de la clínica, solo administradores
    settings: [
      ...(isAdmin ? [
        { href: '/bitacora', label: 'Bitácora', icon: ScrollTextIcon },
        { href: '/solicitudes-arco', label: 'Solicitudes ARCO', icon: ShieldCheckIcon },
      ] : []),
      { href: '/configuracion', label: 'Configuración', icon: SettingsIcon, children: isAdmin ? [
        { href: '/configuracion/sucursales', label: 'Sucursales' }, { href: '/configuracion/servicios', label: 'Servicios' },
        { href: '/configuracion/usuarios', label: 'Usuarios' }, { href: '/configuracion/etiquetas', label: 'Etiquetas' },
        { href: '/configuracion/formularios', label: 'Formularios' }, { href: '/configuracion/documentos', label: 'Documentos' },
        { href: '/configuracion/consentimientos', label: 'Consentimientos' }, { href: '/configuracion/recordatorios', label: 'Recordatorios' },
        { href: '/configuracion/aviso-de-privacidad', label: 'Aviso de privacidad' },
        { href: '/configuracion/plan', label: 'Plan' },
        { href: '/configuracion/apariencia', label: 'Apariencia' },
      ] : undefined },
      { href: '/soporte', label: 'Soporte', icon: LifeBuoyIcon },
    ],
  };
}

interface SidebarProps {
  access:     NavAccess;
  tenantName: string;
  userName:   string;
  roleLabel:  string;
  /** Barra fija de tablet/escritorio: en tablet siempre va solo con íconos. */
  compact?:   boolean;
  /** En escritorio, cerrada por el usuario: solo íconos. */
  collapsed?: boolean;
  onToggle?:  () => void;
  /** Panel móvil: se cierra al elegir una opción. */
  onNavigate?: () => void;
}

export function Sidebar({ access, tenantName, userName, roleLabel, compact = false, collapsed = false, onToggle, onNavigate }: SidebarProps) {
  // Cuándo la barra va solo con íconos: en tablet siempre; en escritorio, si el usuario la cerró
  const railHidden = !compact ? '' : collapsed ? 'md:sr-only' : 'md:max-lg:sr-only';
  const railGone   = !compact ? '' : collapsed ? 'md:hidden' : 'md:max-lg:hidden';
  const railCenter = !compact ? '' : collapsed ? 'md:justify-center md:px-0' : 'md:max-lg:justify-center md:max-lg:px-0';
  const { main, settings } = navItems(access);
  const group = (items: NavItem[]) => items.map((item) => (
    <NavEntry key={item.href} item={item} rail={compact} railHidden={railHidden} railGone={railGone} railCenter={railCenter} onNavigate={onNavigate} />
  ));

  return (
    <div className="relative flex h-full flex-col overflow-y-auto px-3 py-4">
      <div className={cn('mb-6 flex items-center gap-2.5 px-2', railCenter, !compact && 'pr-11', collapsed && 'md:flex-col md:gap-3')}>
        <LogoMark />
        <span className={cn('min-w-0 flex-1', railHidden)}>
          <Wordmark className="h-3.5" />
          <span className="mt-0.5 block truncate text-xs text-muted-foreground">{tenantName}</span>
        </span>
        {onToggle && (
          <button type="button" onClick={onToggle} aria-label={collapsed ? 'Abrir barra lateral' : 'Cerrar barra lateral'}
            aria-expanded={!collapsed} title={collapsed ? 'Abrir barra lateral' : 'Cerrar barra lateral'}
            className={cn('hidden size-9 shrink-0 items-center justify-center rounded-full bg-card text-muted-foreground transition-colors duration-150 hover:text-foreground lg:flex dark:bg-sidebar-accent', FOCUS_RING)}>
            <PanelLeftIcon className="size-4" strokeWidth={1.75} />
          </button>
        )}
      </div>

      <nav aria-label="Principal" className="flex flex-1 flex-col gap-6">
        <div>
          <p className={cn('px-3 pb-2 text-[13px] text-muted-foreground', railHidden)}>Clínica</p>
          <ul className="flex flex-col gap-1">{group(main)}</ul>
        </div>
        <div className="mt-auto">
          <p className={cn('px-3 pb-2 text-[13px] text-muted-foreground', railHidden)}>Ajustes</p>
          <ul className="flex flex-col gap-1">{group(settings)}</ul>
        </div>
      </nav>

      <div className={cn('mt-4 border-t border-sidebar-border px-3 pt-4', railGone)}>
        <span className="block min-w-0">
          <span className="block truncate text-sm font-medium">{userName}</span>
          <span className="block truncate text-xs text-muted-foreground">{roleLabel}</span>
        </span>
      </div>
    </div>
  );
}

interface NavEntryProps { item: NavItem; rail: boolean; railHidden: string; railGone: string; railCenter: string; onNavigate?: () => void }

/** Una sección y, si tiene, sus subsecciones: la actual se abre sola; las demás, con la flecha. */
function NavEntry({ item: { href, label, icon: Icon, children }, rail, railHidden, railGone, railCenter, onNavigate }: NavEntryProps) {
  const pathname = usePathname();
  const listId = useId();
  const active = href === '/' ? pathname === '/' : pathname === href || pathname.startsWith(`${href}/`);
  // Lo que la persona eligió vale mientras siga en la misma sección; al entrar o salir manda la ruta
  const [choice, setChoice] = useState<{ active: boolean; open: boolean } | null>(null);
  const open = children !== undefined && (choice?.active === active ? choice.open : active);
  // Más específica primero: en /cobros/caja se marca Caja, no Cobros
  const current = children?.find((child) => !child.exact && (pathname === child.href || pathname.startsWith(`${child.href}/`)))
    ?? (active ? children?.find((child) => child.exact) : undefined);

  return (
    <li>
      <div className={cn(
        'group/nav flex items-center rounded-lg text-sidebar-foreground transition-colors duration-150 hover:bg-card/60 dark:hover:bg-sidebar-accent/60',
        active && 'bg-card text-sidebar-accent-foreground shadow-xs hover:bg-card dark:bg-sidebar-accent dark:hover:bg-sidebar-accent',
      )}>
        <Link href={href} onClick={onNavigate} title={rail ? label : undefined} aria-current={active && !current ? 'page' : undefined}
          className={cn('flex min-w-0 flex-1 items-center gap-3 rounded-lg px-3 py-3 text-sm lg:py-2.5', active && 'font-medium', FOCUS_RING, railCenter)}>
          <Icon className={cn('size-[18px] shrink-0', active && 'text-primary')} strokeWidth={1.75} aria-hidden />
          <span className={cn('truncate', railHidden)}>{label}</span>
        </Link>
        {children && (
          <button type="button" aria-expanded={open} aria-controls={listId} aria-label={`Subsecciones de ${label}`}
            onClick={() => setChoice({ active, open: !open })}
            className={cn('mr-1 flex size-9 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors duration-150 hover:text-foreground lg:size-7', FOCUS_RING, railGone)}>
            <ChevronDownIcon aria-hidden className={cn('size-4 transition-transform duration-150 motion-reduce:transition-none', open && 'rotate-180')} strokeWidth={1.75} />
          </button>
        )}
      </div>
      {children && (
        <ul id={listId} hidden={!open} className={cn('relative mt-1 ml-[21px]', open && railGone)}>
          {children.map((child, index) => {
            const isCurrent = child === current;
            return (
              <li key={child.href} className="relative pl-5">
                {/* Rama que une la subsección con su sección; la última termina en curva */}
                <span aria-hidden className={cn('absolute top-0 left-0 h-1/2 w-3.5 border-b border-l border-sidebar-branch', index === children.length - 1 && 'rounded-bl-lg', isCurrent && 'border-b-primary')} />
                {index < children.length - 1 && <span aria-hidden className="absolute top-1/2 bottom-0 left-0 border-l border-sidebar-branch" />}
                <Link href={child.href} onClick={onNavigate} aria-current={isCurrent ? 'page' : undefined}
                  className={cn('block truncate rounded-lg px-2.5 py-2.5 text-sm text-sidebar-foreground transition-colors duration-150 hover:text-foreground lg:py-1.5', isCurrent && 'font-medium text-foreground', FOCUS_RING)}>
                  {child.label}
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </li>
  );
}
