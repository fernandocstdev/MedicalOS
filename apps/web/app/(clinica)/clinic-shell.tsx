'use client';

import { UserButton } from '@clerk/nextjs';
import { CalendarDaysIcon, ChartColumnIcon, ChevronRightIcon, FileTextIcon, HouseIcon, MenuIcon, PanelLeftIcon, SettingsIcon, ShieldCheckIcon, StethoscopeIcon, UsersIcon, WalletIcon, XIcon, type LucideIcon } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Fragment, useEffect, useRef, useState, type ReactNode } from 'react';
import { cn } from '@/lib/utils';

interface NavItem  { href: string; label: string; icon: LucideIcon }
interface NavGroup { label: string; items: NavItem[] }

interface Props {
  tenantName: string;
  userName:   string;
  roleLabel:  string;
  isAdmin:    boolean;
  showAgenda: boolean;
  showBilling: boolean;
  showReports: boolean;
  /** Estado guardado de la barra lateral en escritorio (cookie `sidebar`). */
  sidebarCollapsed: boolean;
  children:   ReactNode;
}

/** Foco visible de los controles del marco. */
const FOCUS_RING = 'outline-none focus-visible:ring-2 focus-visible:ring-ring';

/** Cookie que recuerda si la barra lateral está cerrada; la lee el layout para no parpadear al cargar. */
const SIDEBAR_COOKIE = 'sidebar';

/** Nombres de los segmentos de ruta para la ruta de navegación (breadcrumb). */
const SEGMENT_LABELS: Record<string, string> = {
  agenda: 'Agenda',
  medicos: 'Médicos',
  citas: 'Citas',
  consultas: 'Consultas',
  documentos: 'Documentos',
  cobros: 'Cobros',
  caja: 'Caja',
  recibo: 'Recibo',
  reportes: 'Reportes',
  actividad: 'Actividad',
  nueva: 'Nueva',
  pacientes: 'Pacientes',
  nuevo: 'Nuevo',
  editar: 'Editar',
  configuracion: 'Configuración',
  'aviso-de-privacidad': 'Aviso de privacidad',
  sucursales: 'Sucursales',
  servicios: 'Servicios',
  apariencia: 'Apariencia',
  usuarios: 'Usuarios',
  'solicitudes-arco': 'Solicitudes ARCO',
  datos: 'Datos del paciente',
  antecedentes: 'Antecedentes',
};
/** Segmentos sin página propia: se muestran pero no enlazan. */
const UNLINKED_SEGMENTS = new Set(['citas', 'consultas', 'documentos']);
/** Etiqueta de un id dinámico según la colección que lo contiene. */
const ID_LABELS: Record<string, string> = { pacientes: 'Ficha', medicos: 'Horario', citas: 'Cita', consultas: 'Consulta', documentos: 'Documento', cobros: 'Cobro', caja: 'Turno', 'solicitudes-arco': 'Solicitud', sucursales: 'Sucursal', servicios: 'Servicio', usuarios: 'Usuario' };
/** Ícono de la sección, al inicio de la ruta de navegación. */
const SECTION_ICONS: Record<string, LucideIcon> = {
  agenda: CalendarDaysIcon, consultas: StethoscopeIcon, documentos: FileTextIcon, cobros: WalletIcon, reportes: ChartColumnIcon, pacientes: UsersIcon, configuracion: SettingsIcon, 'solicitudes-arco': ShieldCheckIcon,
};

function navGroups(isAdmin: boolean, showAgenda: boolean, showBilling: boolean, showReports: boolean): NavGroup[] {
  const groups: NavGroup[] = [{
    label: 'Clínica',
    items: [
      { href: '/', label: 'Inicio', icon: HouseIcon },
      ...(showAgenda ? [{ href: '/agenda', label: 'Agenda', icon: CalendarDaysIcon }] : []),
      { href: '/pacientes', label: 'Pacientes', icon: UsersIcon },
      ...(showBilling ? [{ href: '/cobros', label: 'Cobros', icon: WalletIcon }] : []),
      ...(showReports ? [{ href: '/reportes', label: 'Reportes', icon: ChartColumnIcon }] : []),
    ],
  }];
  // Configuración la ven todos (Apariencia es personal); lo de la clínica, solo administradores
  groups.push({
    label: 'Ajustes',
    items: [
      ...(isAdmin ? [{ href: '/solicitudes-arco', label: 'Solicitudes ARCO', icon: ShieldCheckIcon }] : []),
      { href: '/configuracion', label: 'Configuración', icon: SettingsIcon },
    ],
  });
  return groups;
}

function breadcrumbs(pathname: string) {
  const segments = pathname.split('/').filter(Boolean);
  if (segments.length === 0) return [{ label: 'Inicio', href: null as string | null }];
  return segments.map((segment, i) => {
    const label = SEGMENT_LABELS[segment] ?? ID_LABELS[segments[i - 1] ?? ''] ?? 'Detalle';
    const isLast = i === segments.length - 1;
    const href = isLast || UNLINKED_SEGMENTS.has(segment) ? null : `/${segments.slice(0, i + 1).join('/')}`;
    return { label, href };
  });
}

/**
 * Marco de las pantallas de la clínica (ver docs/desarrollo/linea-de-diseno.md):
 * barra lateral de vidrio esmerilado sobre el fondo; encabezado y contenido en un panel.
 * Escritorio: barra lateral completa. Tablet: solo íconos. Móvil: panel desplegable.
 */
export function ClinicShell({ tenantName, userName, roleLabel, isAdmin, showAgenda, showBilling, showReports, sidebarCollapsed, children }: Props) {
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(sidebarCollapsed);
  const menuButton = useRef<HTMLButtonElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);

  const toggleSidebar = () => {
    const next = !collapsed;
    setCollapsed(next);
    document.cookie = `${SIDEBAR_COOKIE}=${next ? 'collapsed' : 'open'}; path=/; max-age=31536000; samesite=lax`;
  };
  const groups = navGroups(isAdmin, showAgenda, showBilling, showReports);

  // Al navegar, el panel móvil se cierra
  useEffect(() => setMenuOpen(false), [pathname]);

  // Con el menú móvil abierto: foco dentro, página sin desplazamiento, y se cierra con Escape o al ensanchar
  useEffect(() => {
    if (!menuOpen) return;
    const trigger = menuButton.current;
    const desktop = window.matchMedia('(min-width: 48rem)');
    const close = () => setMenuOpen(false);
    const onKey = (event: KeyboardEvent) => event.key === 'Escape' && close();
    const { overflow } = document.body.style;
    document.body.style.overflow = 'hidden';
    closeButton.current?.focus();
    window.addEventListener('keydown', onKey);
    desktop.addEventListener('change', close);
    return () => {
      document.body.style.overflow = overflow;
      window.removeEventListener('keydown', onKey);
      desktop.removeEventListener('change', close);
      trigger?.focus();
    };
  }, [menuOpen]);

  const isActive = (href: string) => (href === '/' ? pathname === '/' : pathname.startsWith(href));
  const crumbs = breadcrumbs(pathname);
  const SectionIcon = SECTION_ICONS[pathname.split('/')[1] ?? ''] ?? HouseIcon;

  return (
    <div className="relative isolate min-h-svh bg-background md:flex print:bg-transparent">
      <a href="#contenido" className={cn('sr-only rounded-lg bg-card px-3 py-2 text-sm font-medium focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50', FOCUS_RING)}>
        Saltar al contenido
      </a>

      {/* Luz difusa detrás de la barra lateral; el vidrio esmerilado la suaviza */}
      <div aria-hidden className="pointer-events-none fixed inset-y-0 left-0 -z-10 hidden w-96 overflow-hidden md:block print:hidden">
        <div className="absolute top-[8%] -left-28 h-[45%] w-64 rounded-full bg-accent blur-3xl" />
        <div className="absolute top-[45%] -left-24 h-[40%] w-52 rounded-full bg-sidebar-glow blur-3xl" />
      </div>

      {/* Tablet y escritorio */}
      <aside className={cn('sticky top-0 hidden h-svh shrink-0 bg-sidebar backdrop-blur-2xl print:hidden transition-[width] duration-200 motion-reduce:transition-none md:block md:w-[76px]', !collapsed && 'lg:w-60')}>
        <Sidebar groups={groups} isActive={isActive} tenantName={tenantName} userName={userName} roleLabel={roleLabel}
          compact collapsed={collapsed} onToggle={toggleSidebar} />
      </aside>

      {/* Móvil */}
      {menuOpen && (
        <div className="fixed inset-0 z-40 md:hidden" role="dialog" aria-modal="true" aria-label="Menú">
          <div aria-hidden className="absolute inset-0 bg-black/30" onClick={() => setMenuOpen(false)} />
          <aside className="absolute inset-y-0 left-0 w-72 max-w-[85vw] border-r bg-background/95 shadow-sm backdrop-blur-2xl">
            <button ref={closeButton} type="button" aria-label="Cerrar menú" onClick={() => setMenuOpen(false)}
              className={cn('absolute top-2.5 right-2 z-10 flex size-11 items-center justify-center rounded-lg hover:bg-sidebar-accent', FOCUS_RING)}>
              <XIcon className="size-4" strokeWidth={1.75} />
            </button>
            <Sidebar groups={groups} isActive={isActive} tenantName={tenantName} userName={userName} roleLabel={roleLabel} onNavigate={() => setMenuOpen(false)} />
          </aside>
        </div>
      )}

      <div inert={menuOpen} className="flex min-h-svh min-w-0 flex-1 flex-col p-2 sm:p-3 md:pl-0 print:p-0">
        <div className="flex-1 rounded-3xl border bg-panel p-3 sm:p-4 print:border-0 print:bg-transparent print:p-0">
          <div className="mx-auto w-full max-w-6xl">
            <header className="mb-4 flex min-h-11 items-center gap-1 print:hidden">
              <button ref={menuButton} type="button" aria-label="Abrir menú" aria-expanded={menuOpen} onClick={() => setMenuOpen(true)}
                className={cn('flex size-11 shrink-0 items-center justify-center rounded-lg hover:bg-sidebar-accent md:hidden', FOCUS_RING)}>
                <MenuIcon className="size-4" strokeWidth={1.75} />
              </button>
              <nav aria-label="Ruta" className="min-w-0">
                <ol className="flex items-center gap-2 text-sm text-subtle-foreground">
                  <li aria-hidden className="shrink-0"><SectionIcon className="size-4" strokeWidth={1.75} /></li>
                  {crumbs.map(({ label, href }, i) => {
                    const isCurrent = i === crumbs.length - 1;
                    return (
                      <Fragment key={i}>
                        <li aria-hidden className={cn('shrink-0', !isCurrent && 'hidden sm:block')}><ChevronRightIcon className="size-3.5" strokeWidth={1.75} /></li>
                        <li className={cn('min-w-0', isCurrent ? 'truncate rounded-md bg-sidebar-accent px-2.5 py-1' : 'hidden shrink-0 px-1 sm:block')}>
                          {href ? (
                            <Link href={href} className={cn('rounded-sm transition-colors hover:text-foreground', FOCUS_RING)}>{label}</Link>
                          ) : (
                            <span aria-current={isCurrent ? 'page' : undefined} className={cn(isCurrent && 'font-medium text-foreground/80')}>{label}</span>
                          )}
                        </li>
                      </Fragment>
                    );
                  })}
                </ol>
              </nav>
            </header>
            <main id="contenido" tabIndex={-1} className="outline-none">{children}</main>
          </div>
        </div>
      </div>
    </div>
  );
}

interface SidebarProps {
  groups:     NavGroup[];
  isActive:   (href: string) => boolean;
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

function Sidebar({ groups, isActive, tenantName, userName, roleLabel, compact = false, collapsed = false, onToggle, onNavigate }: SidebarProps) {
  // Cuándo la barra va solo con íconos: en tablet siempre; en escritorio, si el usuario la cerró
  const tabletHidden = !compact ? '' : collapsed ? 'md:sr-only' : 'md:max-lg:sr-only';
  const railCenter   = !compact ? '' : collapsed ? 'md:justify-center md:px-0' : 'md:max-lg:justify-center md:max-lg:px-0';

  return (
    <div className="relative flex h-full flex-col gap-1 overflow-y-auto px-3 py-4">
      <div className={cn('mb-5 flex items-center gap-2.5 px-2', railCenter, !compact && 'pr-11', collapsed && 'md:flex-col md:gap-3')}>
        <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary text-sm font-semibold text-primary-foreground">M</span>
        <span className={cn('min-w-0 flex-1', tabletHidden)}>
          <span className="block text-[15px] leading-tight font-semibold">MedicalOS</span>
          <span className="block truncate text-xs text-muted-foreground">{tenantName}</span>
        </span>
        {onToggle && (
          <button type="button" onClick={onToggle} aria-label={collapsed ? 'Abrir barra lateral' : 'Cerrar barra lateral'}
            aria-expanded={!collapsed} title={collapsed ? 'Abrir barra lateral' : 'Cerrar barra lateral'}
            className={cn('hidden size-8 shrink-0 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-sidebar-accent hover:text-foreground lg:flex', FOCUS_RING)}>
            <PanelLeftIcon className="size-[18px]" strokeWidth={1.75} />
          </button>
        )}
      </div>

      <nav aria-label="Principal" className="flex flex-col">
        {groups.map((group, i) => (
          <div key={group.label} className="flex flex-col gap-0.5">
            {i > 0 && <div className="mx-2 my-3 h-px bg-sidebar-border" />}
            <span className={cn('px-2.5 pb-1.5 text-[11px] font-medium tracking-wider text-muted-foreground uppercase', tabletHidden)}>
              {group.label}
            </span>
            {group.items.map(({ href, label, icon: Icon }) => (
              <Link
                key={href}
                href={href}
                onClick={onNavigate}
                title={compact ? label : undefined}
                aria-current={isActive(href) ? 'page' : undefined}
                className={cn(
                  'flex items-center gap-2.5 rounded-lg px-2.5 py-3 text-sm text-sidebar-foreground transition-colors hover:bg-card/60 lg:py-2 dark:hover:bg-sidebar-accent/60',
                  FOCUS_RING,
                  railCenter,
                  isActive(href) && 'bg-card font-medium text-sidebar-accent-foreground shadow-xs hover:bg-card dark:bg-sidebar-accent dark:hover:bg-sidebar-accent',
                )}
              >
                <Icon className="size-[18px] shrink-0" strokeWidth={1.75} aria-hidden />
                <span className={tabletHidden}>{label}</span>
              </Link>
            ))}
          </div>
        ))}
      </nav>

      <div className={cn('mt-auto flex items-center gap-2.5 px-2 pt-4', railCenter)}>
        <span className="flex size-8 shrink-0 items-center justify-center"><UserButton /></span>
        <span className={cn('min-w-0', tabletHidden)}>
          <span className="block truncate text-sm font-medium">{userName}</span>
          <span className="block truncate text-xs text-muted-foreground">{roleLabel}</span>
        </span>
      </div>
    </div>
  );
}
