import { ArrowUpRightIcon, ClockIcon } from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { AppointmentStatusChip } from '@/components/appointment-status';
import { capitalize, doctorName, formatShortDay, formatTime, localDateOf, shiftDate, type Appointment } from '@/lib/agenda';
import type { ChargeSummary } from '@/lib/billing';
import { formatPhone } from '@/lib/patients';
import { formatPrice } from '@/lib/services';
import { cn } from '@/lib/utils';
import { OpenEncounterButton } from './consultas/open-button';
import { PANEL, PANEL_TITLE, ROUND } from './panel-styles';

/** Secciones del inicio. Los datos y qué ve cada rol los decide `page.tsx`. */

/** Más citas que estas ya no se leen de un vistazo: el resto está en la agenda. */
const TODAY_LIMIT = 6;

const FOCUS = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring';
/** Renglón que lleva a otra pantalla: el fondo aparece al pasar el cursor, alineado con el título de la tarjeta. */
const ROW = `-mx-2 rounded-lg px-2 transition-colors duration-150 hover:bg-muted ${FOCUS}`;

interface PanelProps {
  title:      string;
  /** Adónde lleva la flecha de la esquina, y su nombre */
  link?:      { href: string; label: string };
  /** En la esquina, en lugar de la flecha: el selector de periodo */
  aside?:     ReactNode;
  className?: string;
  children:   ReactNode;
}

/** Tarjeta del inicio: título, a lo más un control en la esquina, y el contenido con aire alrededor. */
export function Panel({ title, link, aside, className, children }: PanelProps) {
  return (
    <section className={cn(PANEL, 'gap-5', className)}>
      <div className="flex items-start justify-between gap-4">
        <h2 className={cn(PANEL_TITLE, 'pt-2 pointer-coarse:pt-3')}>{title}</h2>
        {aside}
        {link && <Link href={link.href} aria-label={link.label} title={link.label} className={ROUND}><ArrowUpRightIcon aria-hidden strokeWidth={1.75} /></Link>}
      </div>
      {children}
    </section>
  );
}

export interface Tile { label: string; value: string; /** Va más tenue, junto a la cifra: `%` */ unit?: string; hint: ReactNode; href?: string }

/** Tres cifras hermanas sobre un gris casi blanco. Con `href`, llevan al detalle. */
export function TilesPanel({ title, aside, tiles }: { title: string; aside?: ReactNode; tiles: Tile[] }) {
  return (
    <Panel title={title} aside={aside} className="gap-6">
      <dl className="grid gap-3 sm:grid-cols-3">
        {tiles.map(({ label, value, unit, hint, href }) => (
          <div key={label} className={cn('relative flex min-w-0 flex-col gap-4 rounded-2xl border border-border/50 bg-muted/40 p-4 sm:gap-6', href && 'transition-colors duration-150 hover:bg-muted/80')}>
            <dt className="text-muted-foreground">
              {href ? <Link href={href} className="after:absolute after:inset-0 after:rounded-2xl focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-ring">{label}</Link> : label}
            </dt>
            <dd className="@container">
              {/* La cifra se encoge con su recuadro: un monto no se parte en dos renglones */}
              <span className="block text-[clamp(17px,20cqw,22px)] leading-6 font-medium tracking-[-0.02em] wrap-anywhere">{value}{unit && <span className="text-muted-foreground/60">{unit}</span>}</span>
              <span className="mt-1.5 block text-xs text-muted-foreground">{hint}</span>
            </dd>
          </div>
        ))}
      </dl>
    </Panel>
  );
}

/** Líneas que caben en la barra sin encimarse. */
const MAX_LINES = 28;

interface OverviewPanelProps {
  title:  string;
  aside?: ReactNode;
  value:  string;
  label:  ReactNode;
  /** Lo que ya pasó, a la izquierda, y lo que falta, a la derecha */
  done:   { value: string; label: string };
  left:   { value: string; label: string };
  /** Cuántos van y cuántos faltan: el bloque crece y cada línea es uno que falta */
  progress: { done: number; left: number };
}

/** La cifra principal del inicio y cuánto se lleva avanzado. */
export function OverviewPanel({ title, aside, value, label, done, left, progress }: OverviewPanelProps) {
  const total = progress.done + progress.left;
  return (
    <Panel title={title} aside={aside} className="border-transparent shadow-[0_10px_44px_rgba(0,0,0,0.06)] dark:border-border/60">
      <div>
        <p className="text-4xl leading-none font-medium tracking-[-0.04em] wrap-anywhere">{value}</p>
        <p className="mt-2 text-muted-foreground">{label}</p>
      </div>
      <div>
        <dl className="mb-4 flex justify-between gap-4">
          {[done, left].map((side, index) => (
            <div key={side.label} className={cn('flex flex-col-reverse', index === 1 && 'text-right')}>
              <dt className="mt-1.5 text-[13px] text-muted-foreground">{side.label}</dt>
              <dd className="text-xl leading-none tracking-[-0.02em] text-foreground/80">{side.value}</dd>
            </div>
          ))}
        </dl>
        <div aria-hidden className="flex h-12 gap-2.5">
          {progress.done > 0 && <span className="bg-linear-to-r from-progress-from from-50% to-progress-to" style={{ width: progress.left > 0 ? `${Math.max((progress.done / total) * 100, 4)}%` : '100%' }} />}
          {(progress.left > 0 || total === 0) && (
            <span className="flex flex-1 justify-between">
              {Array.from({ length: total === 0 ? MAX_LINES : Math.min(progress.left, MAX_LINES) }, (_, index) => <span key={index} className={cn(index === 0 && total > 0 ? 'w-0.5 bg-foreground' : 'w-px bg-chart-4')} />)}
            </span>
          )}
        </div>
      </div>
    </Panel>
  );
}

const encounterLabel = ({ status }: Appointment) => (status === 'IN_PROGRESS' ? 'Continuar consulta' : 'Iniciar consulta');

export const isOpen = ({ status }: Appointment) => status === 'PENDING' || status === 'CONFIRMED' || status === 'WAITING' || status === 'IN_PROGRESS';

/** A quién toca atender: quien está en consulta, si no quien espera, si no la siguiente cita. */
export function nextPatient(items: Appointment[]): Appointment | undefined {
  const pending = items.filter(({ encounter }) => encounter?.status !== 'SIGNED');
  return pending.find(({ status }) => status === 'IN_PROGRESS') ?? pending.find(({ status }) => status === 'WAITING') ?? pending[0];
}

/** La que sigue para la clínica: la próxima por llegar; si ya no falta ninguna, quien espera o está en consulta. */
export function nextToArrive(items: Appointment[], now = Date.now()): Appointment | undefined {
  return items.find(({ status, startsAt }) => (status === 'PENDING' || status === 'CONFIRMED') && Date.parse(startsAt) >= now)
    ?? items.find(({ status }) => status === 'WAITING' || status === 'IN_PROGRESS') ?? items[items.length - 1];
}

const initials = ({ firstName, lastName }: Appointment['patient']) => `${[...firstName][0] ?? ''}${[...lastName][0] ?? ''}`.toUpperCase();
const FOLLOWING = 3;

interface NextPanelProps {
  item?:        Appointment;
  /** Las que vienen después de esa */
  following:    Appointment[];
  when:         (iso: string) => string;
  showProvider: boolean;
  /** Quien la ve es quien la atiende: puede iniciar la consulta */
  canStart:     boolean;
}

/** A quién toca: nombre y hora; abajo, quiénes siguen. */
export function NextPanel({ item, following, when, showProvider, canStart }: NextPanelProps) {
  if (!item) return (
    <Panel title="Siguiente cita" link={{ href: '/agenda', label: 'Abrir agenda' }} className="flex-1">
      <p className="-mt-2 text-muted-foreground">No hay citas por atender en los próximos días.</p>
    </Panel>
  );
  const { patient, provider, status, startsAt, reason } = item;
  return (
    <Panel title={`${patient.firstName} ${patient.lastName}`} className="flex-1"
      link={canStart ? { href: `/pacientes/${patient.id}`, label: 'Abrir expediente' } : { href: `/agenda/citas/${item.id}`, label: 'Abrir cita' }}>
      <div className="-mt-5 pr-11">
        <p className="flex items-center gap-2 text-muted-foreground"><ClockIcon aria-hidden className="size-4 shrink-0 text-foreground" strokeWidth={1.75} /><span className="line-clamp-1">{when(startsAt)}{showProvider && ` · ${doctorName(provider)}`}</span></p>
        {canStart && reason && <p className="mt-2 line-clamp-2 text-muted-foreground wrap-anywhere">{reason}</p>}
      </div>
      <div className="mt-auto flex flex-wrap items-center justify-between gap-3 border-t border-border/60 pt-4">
        {following.length > 0 ? (
          <p className="flex items-center">
            <span className="sr-only">Después: {following.slice(0, FOLLOWING).map(({ patient: { firstName, lastName } }) => `${firstName} ${lastName}`).join(', ')}{following.length > FOLLOWING && ` y ${following.length - FOLLOWING} más`}</span>
            {following.slice(0, FOLLOWING).map(({ id, patient: person, startsAt: at }) => (
              <span key={id} aria-hidden title={`${person.firstName} ${person.lastName}, ${when(at).toLowerCase()}`}
                className="-mr-2 flex size-9 items-center justify-center rounded-full bg-sidebar-accent text-xs font-medium ring-2 ring-card">{initials(person)}</span>
            ))}
            {following.length > FOLLOWING && (
              <span aria-hidden className="flex h-9 min-w-9 items-center justify-center rounded-full bg-muted px-2 text-xs text-muted-foreground ring-2 ring-card tabular-nums">{(following.length - FOLLOWING).toLocaleString('es-MX')}+</span>
            )}
          </p>
        ) : <p className="text-muted-foreground">Es la última</p>}
        {canStart
          ? <div className="flex flex-wrap gap-2"><OpenEncounterButton target={{ appointmentId: item.id }} label={encounterLabel(item)} /></div>
          : <AppointmentStatusChip status={status} className="rounded-lg px-3 py-1.5 text-[13px] font-normal" />}
      </div>
    </Panel>
  );
}

interface AgendaPanelProps {
  today:        string;
  timeZone:     string;
  /** Citas de hoy, en cualquier estado */
  ofToday:      Appointment[];
  /** Citas por atender de los días siguientes */
  upcoming:     Appointment[];
  /** La que ya se muestra aparte, en `NextPanel` */
  featured?:    Appointment;
  showProvider: boolean;
  /** Profesional que puede iniciar sus consultas desde la lista */
  startAs:      string | null;
}

export function AgendaPanel({ today, timeZone, ofToday, upcoming, featured, showProvider, startAs }: AgendaPanelProps) {
  const open     = ofToday.filter((item) => isOpen(item) && item.id !== featured?.id);
  const finished = ofToday.filter(({ status }) => status === 'COMPLETED' || status === 'NO_SHOW');
  const shown    = open.length > TODAY_LIMIT ? aroundNow(open) : open;
  const days     = [...new Set(upcoming.map((item) => localDateOf(item.startsAt, timeZone)))];

  return (
    <Panel title="Próximas citas">
      <section>
        <DayHeading>Hoy</DayHeading>
        {shown.length > 0
          ? <AppointmentList items={shown} timeZone={timeZone} showProvider={showProvider} startAs={startAs} />
          : <p className="py-1 text-muted-foreground">{featured ? 'No hay más citas por atender hoy.' : ofToday.length > 0 ? 'No quedan citas para hoy.' : 'No hay citas para hoy.'}</p>}
        {open.length > shown.length && (
          <Link href="/agenda" className={cn('mt-1 inline-block rounded-sm py-1 font-medium text-primary hover:underline', FOCUS)}>Ver {(open.length - shown.length).toLocaleString('es-MX')} más de hoy</Link>
        )}
        {finished.length > 0 && (
          <details className="mt-1">
            <summary className={cn('w-fit cursor-pointer rounded-sm py-1 text-muted-foreground transition-colors duration-150 hover:text-foreground', FOCUS)}>Terminadas hoy ({finished.length})</summary>
            <AppointmentList items={finished.slice(-TODAY_LIMIT)} timeZone={timeZone} showProvider={showProvider} />
          </details>
        )}
      </section>
      {days.map((day) => (
        <section key={day}>
          <DayHeading>{day === shiftDate(today, 1) ? 'Mañana' : capitalize(formatShortDay(day))}</DayHeading>
          <AppointmentList items={upcoming.filter((item) => localDateOf(item.startsAt, timeZone) === day)} timeZone={timeZone} showProvider={showProvider} />
        </section>
      ))}
    </Panel>
  );
}

const DayHeading = ({ children }: { children: ReactNode }) => <h3 className="mb-1 text-xs text-muted-foreground">{children}</h3>;

/** Cuando no caben todas: primero las que siguen o ya llegaron; si sobra lugar, las últimas que pasaron de hora sin llegar. */
function aroundNow(open: Appointment[], now = Date.now()): Appointment[] {
  const isCurrent = ({ status, endsAt }: Appointment) => status === 'WAITING' || status === 'IN_PROGRESS' || Date.parse(endsAt) >= now;
  const current = open.filter(isCurrent).slice(0, TODAY_LIMIT);
  const room    = TODAY_LIMIT - current.length;
  const late    = room > 0 ? open.filter((item) => !isCurrent(item)).slice(-room) : [];
  return open.filter((item) => current.includes(item) || late.includes(item));
}

function AppointmentList({ items, timeZone, showProvider, startAs = null }: { items: Appointment[]; timeZone: string; showProvider: boolean; startAs?: string | null }) {
  return (
    <ul className="flex flex-col">
      {items.map((item) => (
        <li key={item.id} className="flex flex-wrap items-center gap-x-4">
          <Link href={`/agenda/citas/${item.id}`} className={cn(ROW, 'flex min-h-10 pointer-coarse:min-h-11 min-w-56 flex-1 items-center gap-4 py-1.5')}>
            <span className="w-10 shrink-0 text-muted-foreground tabular-nums">{formatTime(item.startsAt, timeZone)}</span>
            <span className="min-w-0 flex-1 wrap-anywhere">
              <span className="font-medium">{item.patient.firstName} {item.patient.lastName}</span>
              {showProvider && <span className="line-clamp-1 text-xs text-muted-foreground">{doctorName(item.provider)}</span>}
            </span>
            <AppointmentStatusChip status={item.status} />
          </Link>
          {startAs === item.provider.id && item.encounter?.status !== 'SIGNED' && (
            <div className="flex flex-wrap gap-2 max-sm:pb-2 max-sm:pl-14">
              <OpenEncounterButton target={{ appointmentId: item.id }} size="sm" variant="outline" label={encounterLabel(item)} />
            </div>
          )}
        </li>
      ))}
    </ul>
  );
}

/** Citas sin confirmar, con el teléfono a la mano para llamar. */
export function ToConfirmPanel({ items, when }: { items: Appointment[]; when: (iso: string) => string }) {
  return (
    <Panel title="Por confirmar">
      {items.length === 0 ? <p className="text-muted-foreground">Todas las citas de los próximos días están confirmadas.</p> : (
        <ul className="-mt-1 flex flex-col">
          {items.map(({ id, startsAt, patient }) => (
            <li key={id}>
              <Link href={`/agenda/citas/${id}`} className={cn(ROW, 'flex min-h-10 pointer-coarse:min-h-11 items-center justify-between gap-4 py-1.5')}>
                <span className="min-w-0 wrap-anywhere"><span className="font-medium">{patient.firstName} {patient.lastName}</span><span className="block text-xs text-muted-foreground tabular-nums">{formatPhone(patient.phone)}</span></span>
                <span className="shrink-0 text-muted-foreground tabular-nums">{when(startsAt)}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

/** Lo que se debe a la clínica y las cuentas más antiguas. */
export function ReceivablePanel({ total, partial, charges }: { total: number; /** Se debe más de lo que suma `total` */ partial: boolean; charges: ChargeSummary[] }) {
  return (
    <Panel title="Por cobrar" link={{ href: '/cobros', label: 'Abrir cobros' }}>
      <div>
        {partial && <p className="mb-1 text-muted-foreground">Más de</p>}
        <p className="text-[28px] leading-none font-medium tracking-[-0.03em] wrap-anywhere">{formatPrice(total)}</p>
      </div>
      {charges.length > 0 ? (
        <ul className="flex flex-col">
          {charges.map(({ id, patient, concept, balance }) => (
            <li key={id}>
              <Link href={`/cobros/${id}`} className={cn(ROW, 'flex min-h-10 pointer-coarse:min-h-11 items-center justify-between gap-4 py-1.5')}>
                <span className="min-w-0 wrap-anywhere"><span className="font-medium">{patient.firstName} {patient.lastName}</span><span className="line-clamp-1 text-xs text-muted-foreground">{concept}</span></span>
                <span className="shrink-0 tabular-nums">{formatPrice(balance)}</span>
              </Link>
            </li>
          ))}
        </ul>
      ) : <p className="text-muted-foreground">No hay cuentas pendientes de pago.</p>}
    </Panel>
  );
}

export interface LinkItem { id: string; href: string; label: ReactNode; value: ReactNode }

/** Lista corta de enlaces con un dato a la derecha: consultas por firmar, expedientes recientes. */
export function LinkListPanel({ title, items }: { title: string; items: LinkItem[] }) {
  return (
    <Panel title={title}>
      <ul className="-mt-1 flex flex-col">
        {items.map(({ id, href, label, value }) => (
          <li key={id}>
            <Link href={href} className={cn(ROW, 'flex min-h-10 pointer-coarse:min-h-11 items-center justify-between gap-4 py-1.5')}>
              <span className="min-w-0 wrap-anywhere">{label}</span>
              <span className="shrink-0 text-right text-muted-foreground tabular-nums">{value}</span>
            </Link>
          </li>
        ))}
      </ul>
    </Panel>
  );
}
