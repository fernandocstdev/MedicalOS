'use client';

import { UserButton } from '@clerk/nextjs';
import { CalendarDaysIcon, ChartColumnIcon, ChevronRightIcon, FileTextIcon, HouseIcon, LifeBuoyIcon, MenuIcon, ScrollTextIcon, SearchIcon, SettingsIcon, ShieldCheckIcon, StethoscopeIcon, UsersIcon, WalletIcon, XIcon, type LucideIcon } from 'lucide-react';
import Form from 'next/form';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Fragment, useEffect, useRef, useState, type ReactNode } from 'react';
import { ThemeToggle } from '@/components/theme-toggle';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import { FOCUS_RING, Sidebar, type NavAccess } from './sidebar';

interface Props extends NavAccess {
  tenantName: string;
  userName:   string;
  roleLabel:  string;
  /** Estado guardado de la barra lateral en escritorio (cookie `sidebar`). */
  sidebarCollapsed: boolean;
  /** Aviso sobre la suscripción, arriba del contenido */
  notice?:    ReactNode;
  children:   ReactNode;
}

const PILL_BUTTON = `flex size-8 pointer-coarse:size-11 items-center justify-center rounded-full transition-colors duration-150 hover:bg-muted ${FOCUS_RING}`;

/** Cookie que recuerda si la barra lateral está cerrada; la lee el layout para no parpadear al cargar. */
const SIDEBAR_COOKIE = 'sidebar';

/** Nombres de los segmentos de ruta para la ruta de navegación (breadcrumb). */
const SEGMENT_LABELS: Record<string, string> = {
  agenda: 'Agenda',
  medicos: 'Médicos',
  citas: 'Citas',
  consultas: 'Consultas',
  formularios: 'Formularios', documentos: 'Documentos',
  cobros: 'Cobros',
  caja: 'Caja',
  recibo: 'Recibo',
  presupuestos: 'Presupuestos',
  reportes: 'Reportes',
  actividad: 'Actividad',
  nueva: 'Nueva',
  pacientes: 'Pacientes',
  nuevo: 'Nuevo',
  imprimir: 'Imprimir',
  estudios: 'Estudios pendientes',
  editar: 'Editar',
  configuracion: 'Configuración',
  recordatorios: 'Recordatorios',
  'aviso-de-privacidad': 'Aviso de privacidad',
  sucursales: 'Sucursales',
  servicios: 'Servicios',
  apariencia: 'Apariencia',
  usuarios: 'Usuarios',
  'solicitudes-arco': 'Solicitudes ARCO',
  bitacora: 'Bitácora',
  datos: 'Datos del paciente',
  antecedentes: 'Antecedentes',
  cambios: 'Historial de cambios',
  pagos: 'Historial de pagos',
  etiquetas: 'Etiquetas', consentimientos: 'Consentimientos',
  plan: 'Plan',
  soporte: 'Soporte',
};
/** Segmentos sin página propia: se muestran pero no enlazan. */
const UNLINKED_SEGMENTS = new Set(['citas', 'consultas', 'documentos', 'presupuestos']);
/** Etiqueta de un id dinámico según la colección que lo contiene. */
const ID_LABELS: Record<string, string> = { pacientes: 'Ficha', medicos: 'Horario', citas: 'Cita', consultas: 'Consulta', documentos: 'Documento', presupuestos: 'Presupuesto', cobros: 'Cobro', caja: 'Turno', 'solicitudes-arco': 'Solicitud', sucursales: 'Sucursal', servicios: 'Servicio', usuarios: 'Usuario', formularios: 'Especialidad', consentimientos: 'Consentimiento' };
/** Ícono de la sección, al inicio de la ruta de navegación. */
const SECTION_ICONS: Record<string, LucideIcon> = {
  agenda: CalendarDaysIcon, consultas: StethoscopeIcon, estudios: FileTextIcon, documentos: FileTextIcon, presupuestos: FileTextIcon, cobros: WalletIcon, reportes: ChartColumnIcon, pacientes: UsersIcon, configuracion: SettingsIcon, 'solicitudes-arco': ShieldCheckIcon, bitacora: ScrollTextIcon, soporte: LifeBuoyIcon,
};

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
export function ClinicShell({ tenantName, userName, roleLabel, sidebarCollapsed, notice, children, ...access }: Props) {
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

  const crumbs = breadcrumbs(pathname);
  // La lista de pacientes ya trae su propio buscador
  const ownSearch = pathname === '/pacientes';
  const SectionIcon = SECTION_ICONS[pathname.split('/')[1] ?? ''] ?? HouseIcon;

  return (
    <div data-sidebar={collapsed ? 'collapsed' : 'open'} className="group/shell relative isolate min-h-svh bg-background md:flex print:bg-transparent">
      <a href="#contenido" className={cn('sr-only rounded-lg bg-card px-3 py-2 text-sm font-medium focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50', FOCUS_RING)}>
        Saltar al contenido
      </a>

      {/* Luz difusa detrás de la barra lateral; el vidrio esmerilado la suaviza */}
      <div aria-hidden className="pointer-events-none fixed inset-y-0 left-0 -z-10 hidden w-96 overflow-hidden md:block print:hidden">
        <div className="absolute top-[8%] -left-28 h-[45%] w-64 rounded-full bg-accent blur-3xl" />
        <div className="absolute top-[45%] -left-24 h-[40%] w-52 rounded-full bg-sidebar-glow blur-3xl" />
      </div>

      {/* Tablet y escritorio */}
      <aside className={cn('sticky top-0 hidden h-svh shrink-0 bg-sidebar backdrop-blur-2xl print:hidden transition-[width] duration-200 motion-reduce:transition-none md:block md:w-[76px]', !collapsed && 'lg:w-64')}>
        <Sidebar access={access} tenantName={tenantName} userName={userName} roleLabel={roleLabel}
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
            <Sidebar access={access} tenantName={tenantName} userName={userName} roleLabel={roleLabel} onNavigate={() => setMenuOpen(false)} />
          </aside>
        </div>
      )}

      <div inert={menuOpen} className="flex min-h-svh min-w-0 flex-1 flex-col p-2 sm:p-3 md:pl-0 print:p-0">
        <div className="flex-1 rounded-3xl border bg-panel p-3 sm:p-6 print:border-0 print:bg-transparent print:p-0">
          {/* El calendario aprovecha las pantallas anchas */}
          <div className={cn('mx-auto w-full', pathname === '/agenda' ? 'max-w-[100rem]' : 'max-w-6xl')}>
            <header className={cn('mb-6 flex items-center gap-2 print:hidden', ownSearch && 'mb-4')}>
              <button ref={menuButton} type="button" aria-label="Abrir menú" aria-expanded={menuOpen} onClick={() => setMenuOpen(true)}
                className={cn('flex size-11 shrink-0 items-center justify-center rounded-lg hover:bg-sidebar-accent md:hidden', FOCUS_RING)}>
                <MenuIcon className="size-4" strokeWidth={1.75} />
              </button>
              {!ownSearch && (
                <Form action="/pacientes" role="search" className="relative w-full max-w-md">
                  <SearchIcon aria-hidden className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" strokeWidth={1.75} />
                  <Input type="search" name="q" required placeholder="Buscar paciente" aria-label="Buscar paciente" className="h-10 border-transparent bg-muted/60 pl-9 dark:bg-muted" />
                </Form>
              )}
              <div className="ml-auto flex shrink-0 items-center gap-0.5 rounded-full border border-border/60 p-1">
                {access.showAgenda && (
                  <Link href="/agenda" aria-label="Abrir agenda" title="Abrir agenda" className={cn(PILL_BUTTON, 'max-sm:hidden')}><CalendarDaysIcon aria-hidden className="size-4" strokeWidth={1.75} /></Link>
                )}
                <ThemeToggle className={cn(PILL_BUTTON, 'max-sm:hidden')} />
                <span className="flex size-8 items-center justify-center"><UserButton /></span>
              </div>
            </header>
            {notice}
            {/* En el inicio la ruta solo repetiría el título */}
            {pathname !== '/' && (
              <nav aria-label="Ruta" className="mb-4 min-w-0 print:hidden">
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
            )}
            <main id="contenido" tabIndex={-1} className="outline-none">{children}</main>
          </div>
        </div>
      </div>
    </div>
  );
}
