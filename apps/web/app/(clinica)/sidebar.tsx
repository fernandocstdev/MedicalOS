'use client';

import { UserButton } from '@clerk/nextjs';
import { CalendarDaysIcon, ChartColumnIcon, ChevronDownIcon, HouseIcon, LifeBuoyIcon, PanelLeftIcon, ScrollTextIcon, SearchIcon, SettingsIcon, ShieldCheckIcon, UsersIcon, WalletIcon, type LucideIcon } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useId, useState } from 'react';
import { LogoMark, Wordmark } from '@/components/logo';
import { ThemeToggle } from '@/components/theme-toggle';
import { cn } from '@/lib/utils';

/** Foco visible de los controles del marco. */
export const FOCUS_RING = 'outline-none focus-visible:ring-2 focus-visible:ring-ring';

const ICON_BUTTON = `size-7 pointer-coarse:size-10 shrink-0 items-center justify-center rounded-lg text-muted-foreground transition-colors duration-150 hover:bg-sidebar-accent hover:text-foreground ${FOCUS_RING}`;

interface NavChild { href: string; label: string; /** Solo se marca en esa ruta exacta */ exact?: boolean }
interface NavItem  { href: string; label: string; icon: LucideIcon; children?: NavChild[] }

/** Qué secciones ve quien entra, según su rol. */
export interface NavAccess { isAdmin: boolean; showAgenda: boolean; showBilling: boolean; showReports: boolean; /** Abre fichas de pacientes */ canOpenRecords: boolean }

interface NavGroup { title: string; items: NavItem[] }

/** Las subsecciones son las mismas que las pestañas (`SectionTabs`) de cada sección. */
function navGroups({ isAdmin, showAgenda, showBilling, showReports }: NavAccess): NavGroup[] {
  const groups: NavGroup[] = [
    { title: 'Consultorio', items: [
      { href: '/', label: 'Inicio', icon: HouseIcon },
      ...(showAgenda ? [{ href: '/agenda', label: 'Agenda', icon: CalendarDaysIcon, children: [
        { href: '/agenda', label: 'Calendario', exact: true }, { href: '/agenda/medicos', label: 'Médicos' },
      ] }] : []),
      { href: '/pacientes', label: 'Pacientes', icon: UsersIcon },
    ] },
    { title: 'Administración', items: [
      ...(showBilling ? [{ href: '/cobros', label: 'Cobros', icon: WalletIcon, children: [
        { href: '/cobros', label: 'Cobros', exact: true }, { href: '/cobros/caja', label: 'Caja' },
      ] }] : []),
      ...(showReports ? [{ href: '/reportes', label: 'Reportes', icon: ChartColumnIcon, children: isAdmin ? [
        { href: '/reportes', label: 'Ingresos', exact: true }, { href: '/reportes/actividad', label: 'Actividad' },
      ] : undefined }] : []),
    ] },
    // Configuración la ven todos (Apariencia es personal); lo de la clínica, solo administradores
    { title: 'Ajustes', items: [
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
    ] },
  ];
  // Un médico no cobra ni ve reportes: sin opciones, la sección no sale
  return groups.filter(({ items }) => items.length > 0);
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
  onSearch:   () => void;
  /** Panel móvil: se cierra al elegir una opción. */
  onNavigate?: () => void;
}

export function Sidebar({ access, tenantName, userName, roleLabel, compact = false, collapsed = false, onToggle, onSearch, onNavigate }: SidebarProps) {
  // Cuándo la barra va solo con íconos: en tablet siempre; en escritorio, si el usuario la cerró
  const railHidden = !compact ? '' : collapsed ? 'md:sr-only' : 'md:max-lg:sr-only';
  const railGone   = !compact ? '' : collapsed ? 'md:hidden' : 'md:max-lg:hidden';
  const railCenter = !compact ? '' : collapsed ? 'md:justify-center md:px-0' : 'md:max-lg:justify-center md:max-lg:px-0';
  const railStack  = !compact ? '' : collapsed ? 'md:flex-col' : 'md:max-lg:flex-col';

  return (
    <div className="flex h-full flex-col gap-5 overflow-y-auto px-3 py-4">
      <div className={cn('flex items-center gap-2 px-2', railCenter, !compact && 'pr-11', collapsed && 'md:flex-col md:gap-3')}>
        <LogoMark className="size-8" />
        <span className={cn('min-w-0 flex-1', railHidden)}>
          <Wordmark className="h-3" />
          <span className="mt-1 block truncate text-xs leading-4 text-muted-foreground">{tenantName}</span>
        </span>
        {onToggle && (
          <button type="button" onClick={onToggle} aria-label={collapsed ? 'Abrir barra lateral' : 'Cerrar barra lateral'}
            aria-expanded={!collapsed} title={collapsed ? 'Abrir barra lateral' : 'Cerrar barra lateral'} className={cn(ICON_BUTTON, 'hidden lg:flex')}>
            <PanelLeftIcon className="size-4" strokeWidth={1.75} />
          </button>
        )}
      </div>

      <button type="button" onClick={onSearch} aria-keyshortcuts="Meta+K Control+K" title={compact ? 'Buscar paciente' : undefined}
        className={cn('flex h-10 shrink-0 items-center gap-2.5 rounded-lg bg-sidebar-accent px-2.5 text-left text-sm text-sidebar-foreground transition-colors duration-150 hover:text-foreground lg:h-8', FOCUS_RING, railCenter)}>
        <SearchIcon aria-hidden className="size-4 shrink-0" strokeWidth={1.75} />
        <span className={cn('flex-1 truncate', railHidden)}>Buscar paciente</span>
        <kbd aria-hidden className={cn('font-sans text-xs text-muted-foreground pointer-coarse:hidden', railGone)}>⌘K</kbd>
      </button>

      <nav aria-label="Principal" className="flex flex-1 flex-col gap-5">
        {navGroups(access).map(({ title, items }) => (
          <div key={title}>
            <p className={cn('px-2.5 pb-1 text-xs text-muted-foreground', railHidden)}>{title}</p>
            <ul aria-label={title} className="flex flex-col gap-0.5">
              {items.map((item) => (
                <NavEntry key={item.href} item={item} rail={compact} railHidden={railHidden} railGone={railGone} railCenter={railCenter} onNavigate={onNavigate} />
              ))}
            </ul>
          </div>
        ))}
      </nav>

      <div className={cn('flex items-center gap-2.5 px-2', railCenter, railStack)}>
        <span className="flex size-7 shrink-0 items-center justify-center"><UserButton /></span>
        <span className={cn('min-w-0 flex-1 leading-4', railHidden)}>
          <span className="block truncate text-sm leading-[1.125rem] font-medium">{userName}</span>
          <span className="block truncate text-xs text-muted-foreground">{roleLabel}</span>
        </span>
        <ThemeToggle className={cn(ICON_BUTTON, 'flex')} />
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
        'flex items-center rounded-lg text-sidebar-foreground transition-colors duration-150 hover:bg-sidebar-accent',
        active && 'bg-card text-sidebar-accent-foreground shadow-xs hover:bg-card dark:bg-sidebar-accent dark:hover:bg-sidebar-accent',
      )}>
        <Link href={href} onClick={onNavigate} title={rail ? label : undefined} aria-current={active && !current ? 'page' : undefined}
          className={cn('flex h-11 min-w-0 flex-1 items-center gap-2.5 rounded-lg px-2.5 text-sm lg:h-8', active && 'font-medium', FOCUS_RING, railCenter)}>
          <Icon className="size-4 shrink-0" strokeWidth={1.75} aria-hidden />
          <span className={cn('truncate', railHidden)}>{label}</span>
        </Link>
        {children && (
          <button type="button" aria-expanded={open} aria-controls={listId} aria-label={`Subsecciones de ${label}`}
            onClick={() => setChoice({ active, open: !open })}
            className={cn('mr-0.5 flex size-10 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors duration-150 hover:text-foreground lg:size-7', FOCUS_RING, railGone)}>
            <ChevronDownIcon aria-hidden className={cn('size-3.5 transition-transform duration-150 motion-reduce:transition-none', open && 'rotate-180')} strokeWidth={1.75} />
          </button>
        )}
      </div>
      {children && (
        <ul id={listId} hidden={!open} className={cn('mt-0.5 ml-[17px] border-l border-sidebar-branch pl-2.5', open && railGone)}>
          {children.map((child) => {
            const isCurrent = child === current;
            return (
              <li key={child.href}>
                <Link href={child.href} onClick={onNavigate} aria-current={isCurrent ? 'page' : undefined}
                  className={cn('flex h-10 items-center rounded-lg px-2.5 text-sm text-sidebar-foreground transition-colors duration-150 hover:bg-sidebar-accent hover:text-foreground lg:h-7', isCurrent && 'font-medium text-foreground', FOCUS_RING)}>
                  <span className="truncate">{child.label}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </li>
  );
}
