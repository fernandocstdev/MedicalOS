import { ChevronRightIcon } from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';
import { DayRow, type DayItem } from './day-selection';

/** Secciones del inicio. Los datos y qué ve cada rol los decide `page.tsx`. */

const FOCUS = 'outline-none focus-visible:ring-2 focus-visible:ring-ring';
/** Renglón que lleva a otra pantalla: el fondo aparece al pasar el cursor, alineado con el título de la sección. */
const ROW = `-mx-2.5 flex min-h-10 items-center justify-between gap-3 rounded-lg px-2.5 py-1.5 transition-colors duration-150 hover:bg-muted pointer-coarse:min-h-11 ${FOCUS}`;

export interface Figure { label: string; value: string; hint: ReactNode; href?: string }

/** Las cifras del día, separadas por una línea. Con `href`, llevan al detalle. */
export function Figures({ items }: { items: Figure[] }) {
  return (
    <dl className="grid grid-cols-2 gap-x-5 gap-y-5 md:grid-cols-4">
      {items.map(({ label, value, hint, href }) => (
        <div key={label} className="group relative min-w-0 md:not-first:border-l md:not-first:pl-5">
          <dt className="text-xs text-muted-foreground">
            {href ? <Link href={href} className={`rounded-sm after:absolute after:inset-0 group-hover:text-foreground ${FOCUS}`}>{label}</Link> : label}
          </dt>
          <dd className="mt-0.5">
            <span className="block text-2xl font-semibold tracking-[-0.02em] tabular-nums wrap-anywhere">{value}</span>
            <span className="block text-xs text-muted-foreground">{hint}</span>
          </dd>
        </div>
      ))}
    </dl>
  );
}

/** Sección del inicio: título y, a lo más, un enlace en la esquina. Sin tarjeta: la separa el espacio. */
export function HomeSection({ title, link, children }: { title: string; link?: { href: string; label: string }; children: ReactNode }) {
  return (
    <section className="min-w-0">
      <div className="mb-1 flex items-baseline justify-between gap-3">
        <h2 className="font-semibold">{title}</h2>
        {link && <Link href={link.href} className={`rounded-sm text-xs text-muted-foreground transition-colors duration-150 hover:text-foreground pointer-coarse:py-2 ${FOCUS}`}>{link.label}</Link>}
      </div>
      {children}
    </section>
  );
}

interface DayListProps {
  /** Citas de hoy por atender que caben, y cuántas quedaron fuera */
  today:    DayItem[];
  more:     number;
  /** Las que ya terminaron hoy */
  finished: DayItem[];
  /** De los días siguientes, cuando hoy ya queda poco */
  upcoming: { day: string; items: DayItem[] }[];
  /** Hubo citas hoy, aunque ya no quede ninguna */
  hadToday: boolean;
  showProvider: boolean;
}

/** Lo que falta por atender hoy; si queda poco, también lo de los días siguientes. */
export function DayList({ today, more, finished, upcoming, hadToday, showProvider }: DayListProps) {
  const rows = (items: DayItem[]) => <ul>{items.map((item) => <li key={item.id}><DayRow item={item} showProvider={showProvider} /></li>)}</ul>;
  return (
    <HomeSection title="Lo que sigue hoy" link={{ href: '/agenda', label: 'Ver agenda' }}>
      {today.length > 0 ? rows(today) : <p className="py-2 text-muted-foreground">{hadToday ? 'No quedan citas para hoy.' : 'No hay citas para hoy.'}</p>}
      {more > 0 && <Link href="/agenda?vista=dia" className={`mt-1 inline-block rounded-sm py-1 font-medium hover:underline ${FOCUS}`}>Ver {more.toLocaleString('es-MX')} más de hoy</Link>}
      {finished.length > 0 && (
        <details className="mt-1">
          <summary className={`w-fit cursor-pointer rounded-sm py-1 text-xs text-muted-foreground transition-colors duration-150 hover:text-foreground pointer-coarse:py-2 ${FOCUS}`}>Terminadas hoy ({finished.length})</summary>
          {rows(finished)}
        </details>
      )}
      {upcoming.map(({ day, items }) => (
        <div key={day} className="mt-3">
          <h3 className="mb-0.5 text-xs text-muted-foreground">{day}</h3>
          {rows(items)}
        </div>
      ))}
    </HomeSection>
  );
}

export interface LinkItem { id: string; href: string; label: string; /** Debajo del nombre, más tenue */ note?: string; value: string }

/** Lista corta de enlaces con un dato a la derecha: cuentas por cobrar, expedientes recientes. */
export function LinkList({ items }: { items: LinkItem[] }) {
  return (
    <ul>
      {items.map(({ id, href, label, note, value }) => (
        <li key={id}>
          <Link href={href} className={ROW}>
            <span className="min-w-0 wrap-anywhere">{label}{note && <span className="line-clamp-1 text-xs text-muted-foreground">{note}</span>}</span>
            <span className="shrink-0 text-right text-muted-foreground tabular-nums">{value}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

export interface Todo { label: string; value: string; /** Adónde lleva; sin él, se despliega `items` */ href?: string; items?: LinkItem[]; overdue?: boolean }

/** Lo que espera a que alguien haga algo. Con varios de lo mismo, el renglón se despliega. */
export function Todos({ items }: { items: Todo[] }) {
  return (
    <HomeSection title="Por resolver">
      {items.length === 0 && <p className="py-2 text-muted-foreground">Todo está al día.</p>}
      <ul>
        {items.map(({ label, value, href, items: list, overdue }) => {
          const amount = <span className={cn('shrink-0 text-muted-foreground tabular-nums', overdue && 'text-destructive')}>{value}</span>;
          return (
            <li key={label}>
              {href ? <Link href={href} className={cn(ROW, overdue && 'text-destructive')}><span>{label}</span>{amount}</Link> : (
                <details className="group/todo">
                  <summary className={cn(ROW, 'cursor-pointer list-none [&::-webkit-details-marker]:hidden')}>
                    <span className="flex items-center gap-1.5">{label}<ChevronRightIcon aria-hidden className="size-3.5 text-muted-foreground transition-transform duration-150 group-open/todo:rotate-90" strokeWidth={1.75} /></span>{amount}
                  </summary>
                  <div className="mb-1 ml-1 border-l pl-4"><LinkList items={list ?? []} /></div>
                </details>
              )}
            </li>
          );
        })}
      </ul>
    </HomeSection>
  );
}
