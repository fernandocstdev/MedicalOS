'use client';

import { CalendarIcon, ChartColumnIcon, ChevronRightIcon, FileTextIcon, HouseIcon, LifeBuoyIcon, MenuIcon, SearchIcon, Settings2Icon, ShieldCheckIcon, StethoscopeIcon, UsersIcon, WalletIcon, XIcon, type LucideIcon } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Fragment, useEffect, useRef, useState, type ReactNode } from 'react';
import { Logo } from '@/components/logo';
import { cn } from '@/lib/utils';
import { SearchPalette } from './search-palette';
import { FOCUS_RING, Sidebar, type NavAccess } from './sidebar';

interface Props extends NavAccess {
  tenantName: string;
  userName:   string;
  userInitials: string;
  /** Estado guardado de la barra lateral en escritorio (cookie `sidebar`). */
  sidebarCollapsed: boolean;
  /** Aviso sobre la suscripción, arriba del contenido */
  notice?:    ReactNode;
  children:   ReactNode;
}

const MOBILE_BUTTON = `flex size-11 shrink-0 items-center justify-center rounded-lg hover:bg-sidebar-accent ${FOCUS_RING}`;

/** Cookie que recuerda si la barra lateral está cerrada; la lee el layout para no parpadear al cargar. */
const SIDEBAR_COOKIE = 'sidebar';

/** Nombres de los segmentos de ruta para la ruta de navegación (breadcrumb). */
const SEGMENT_LABELS: Record<string, string> = {
  agenda: 'Agenda',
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
const ID_LABELS: Record<string, string> = { pacientes: 'Ficha', citas: 'Cita', consultas: 'Consulta', documentos: 'Documento', presupuestos: 'Presupuesto', cobros: 'Cobro', caja: 'Turno', 'solicitudes-arco': 'Solicitud', sucursales: 'Sucursal', servicios: 'Servicio', usuarios: 'Usuario', formularios: 'Especialidad', consentimientos: 'Consentimiento' };
/** Ícono de la sección, al inicio de la ruta de navegación. */
const SECTION_ICONS: Record<string, LucideIcon> = {
  agenda: CalendarIcon, consultas: StethoscopeIcon, estudios: FileTextIcon, documentos: FileTextIcon, presupuestos: FileTextIcon, cobros: WalletIcon, reportes: ChartColumnIcon, pacientes: UsersIcon, configuracion: Settings2Icon, 'solicitudes-arco': ShieldCheckIcon, soporte: LifeBuoyIcon,
};

/** Vistas que van de borde a borde del panel y ponen su propio encabezado: el calendario, las citas, los médicos, las listas de pacientes, de cobros y de solicitudes ARCO con su detalle, los historiales y el presupuesto de un paciente, la consulta, los estudios pendientes, la configuración y todo lo que se imprime. */
const isFullBleed = (pathname: string) => pathname === '/agenda' || /^\/agenda\/(citas|medicos)(\/|$)/.test(pathname) || pathname === '/pacientes' || (/^\/pacientes\/[^/]+(\/(pagos|cambios|datos|presupuestos\/nuevo))?$/.test(pathname) && pathname !== '/pacientes/nuevo')
  || (/^\/solicitudes-arco(\/[^/]+)?$/.test(pathname) && pathname !== '/solicitudes-arco/nueva') || /^\/consultas\/[^/]+(\/(documentos\/nuevo|imprimir))?$/.test(pathname) || /^\/(cobros|configuracion|documentos|estudios|presupuestos)(\/|$)/.test(pathname);
/** Donde la ruta solo repetiría el título. */
const hidesTrail = (pathname: string) => pathname === '/' || isFullBleed(pathname) || pathname.startsWith('/reportes') || pathname === '/soporte' || pathname === '/solicitudes-arco/nueva' || pathname === '/pacientes/nuevo' || /^\/pacientes\/[^/]+\/(editar|antecedentes)$/.test(pathname);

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
 * barra lateral sobre el fondo gris y el contenido en un panel blanco. La búsqueda de pacientes vive en la barra.
 * Escritorio: barra lateral completa. Tablet: solo íconos. Móvil: panel desplegable.
 */
export function ClinicShell({ tenantName, userName, userInitials, sidebarCollapsed, notice, children, ...access }: Props) {
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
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

  // ⌘K o Ctrl+K desde cualquier pantalla
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key.toLowerCase() !== 'k' || !(event.metaKey || event.ctrlKey) || event.shiftKey || event.altKey) return;
      event.preventDefault();
      setMenuOpen(false);
      setSearchOpen((open) => !open);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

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
  const SectionIcon = SECTION_ICONS[pathname.split('/')[1] ?? ''] ?? HouseIcon;

  return (
    <div className="relative isolate min-h-svh bg-background md:flex print:bg-transparent">
      <a href="#contenido" className={cn('sr-only rounded-lg bg-card px-3 py-2 text-sm font-medium focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50', FOCUS_RING)}>
        Saltar al contenido
      </a>

      {/* Tablet y escritorio */}
      <aside className={cn('sticky top-0 hidden h-svh shrink-0 bg-sidebar print:hidden transition-[width] duration-200 motion-reduce:transition-none md:block md:w-16', !collapsed && 'lg:w-50')}>
        <Sidebar access={access} tenantName={tenantName} userName={userName} userInitials={userInitials}
          compact collapsed={collapsed} onToggle={toggleSidebar} onSearch={() => setSearchOpen(true)} />
      </aside>

      {/* Móvil */}
      {menuOpen && (
        <div className="fixed inset-0 z-40 md:hidden" role="dialog" aria-modal="true" aria-label="Menú">
          <div aria-hidden className="absolute inset-0 bg-black/30" onClick={() => setMenuOpen(false)} />
          <aside className="absolute inset-y-0 left-0 w-72 max-w-[85vw] bg-sidebar shadow-[0_16px_48px_rgb(0_0_0/0.2)]">
            <button ref={closeButton} type="button" aria-label="Cerrar menú" onClick={() => setMenuOpen(false)}
              className={cn('absolute top-2.5 right-2 z-10 flex size-11 items-center justify-center rounded-lg hover:bg-sidebar-accent', FOCUS_RING)}>
              <XIcon className="size-4" strokeWidth={1.75} />
            </button>
            <Sidebar access={access} tenantName={tenantName} userName={userName} userInitials={userInitials}
              onSearch={() => { setMenuOpen(false); setSearchOpen(true); }} onNavigate={() => setMenuOpen(false)} />
          </aside>
        </div>
      )}

      <SearchPalette open={searchOpen} onOpenChange={setSearchOpen} canOpenRecords={access.canOpenRecords} />

      <div inert={menuOpen} className="flex min-h-svh min-w-0 flex-1 flex-col md:py-2.5 md:pr-2.5 print:p-0">
        {/* Móvil: menú, marca y búsqueda */}
        <header className="flex items-center justify-between gap-2 px-2 py-1.5 md:hidden print:hidden">
          <button ref={menuButton} type="button" aria-label="Abrir menú" aria-expanded={menuOpen} onClick={() => setMenuOpen(true)} className={MOBILE_BUTTON}>
            <MenuIcon className="size-[18px]" strokeWidth={1.75} />
          </button>
          <Logo className="[&>svg:first-child]:size-7 [&>svg:last-child]:h-3.5" />
          <button type="button" aria-label="Buscar paciente" onClick={() => setSearchOpen(true)} className={MOBILE_BUTTON}>
            <SearchIcon className="size-[18px]" strokeWidth={1.75} />
          </button>
        </header>
        <div className="relative isolate flex-1 rounded-t-2xl bg-panel px-4 pt-5 pb-8 shadow-panel sm:px-6 md:rounded-2xl md:px-8 md:py-7 dark:shadow-none print:bg-transparent print:p-0 print:shadow-none">
          {/* El inicio aprovecha las pantallas anchas */}
          <div className={cn('mx-auto w-full', pathname === '/' ? 'max-w-[100rem]' : !isFullBleed(pathname) && 'max-w-6xl')}>
            {/* Estas vistas se salen del relleno del panel: el aviso guarda ese espacio */}
            <div className={cn('empty:hidden', isFullBleed(pathname) && 'pb-5 md:pb-7')}>{notice}</div>
            {!hidesTrail(pathname) && (
              <nav aria-label="Ruta" className="mb-4 min-w-0 print:hidden">
                <ol className="flex items-center gap-1.5 text-xs text-subtle-foreground">
                  <li aria-hidden className="shrink-0"><SectionIcon className="size-3.5" strokeWidth={1.75} /></li>
                  {crumbs.map(({ label, href }, i) => {
                    const isCurrent = i === crumbs.length - 1;
                    return (
                      <Fragment key={i}>
                        <li aria-hidden className={cn('shrink-0', !isCurrent && 'hidden sm:block')}><ChevronRightIcon className="size-3" strokeWidth={1.75} /></li>
                        <li className={cn('min-w-0', isCurrent ? 'truncate rounded-md bg-secondary px-2 py-0.5' : 'hidden shrink-0 px-1 sm:block')}>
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
