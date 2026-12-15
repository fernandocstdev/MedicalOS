import { ArrowRightIcon } from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { AppointmentStatusChip } from '@/components/appointment-status';
import { BarChart } from '@/components/bar-chart';
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { capitalize, doctorName, formatShortDay, formatTime, localDateOf, shiftDate, type Appointment } from '@/lib/agenda';
import { formatPeriod, type IncomeReport } from '@/lib/reports';
import { formatPrice } from '@/lib/services';
import { cn } from '@/lib/utils';
import { OpenEncounterButton } from './consultas/open-button';

/** Secciones del inicio. Los datos y qué ve cada rol los decide `page.tsx`. */

/** Más citas que estas ya no se leen de un vistazo: el resto está en la agenda. */
const TODAY_LIMIT = 8;

/** Renglón que lleva a otra pantalla: el fondo aparece al pasar el cursor, alineado con el título de la tarjeta. */
const ROW = '-mx-2 rounded-lg px-2 transition-colors duration-150 hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring';

function MoreLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} className="inline-flex items-center gap-1 rounded-sm text-sm text-muted-foreground transition-colors duration-150 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
      {children} <ArrowRightIcon aria-hidden className="size-3.5" strokeWidth={1.75} />
    </Link>
  );
}

const encounterLabel = ({ status }: Appointment) => (status === 'IN_PROGRESS' ? 'Continuar consulta' : 'Iniciar consulta');

/** A quién toca atender: quien está en consulta, si no quien espera, si no la siguiente cita. */
export function nextPatient(items: Appointment[]): Appointment | undefined {
  const pending = items.filter(({ encounter }) => encounter?.status !== 'SIGNED');
  return pending.find(({ status }) => status === 'IN_PROGRESS') ?? pending.find(({ status }) => status === 'WAITING') ?? pending[0];
}

export function NextPatient({ item, timeZone }: { item: Appointment; timeZone: string }) {
  return (
    <Card>
      <CardContent className="flex flex-wrap items-center justify-between gap-x-6 gap-y-4">
        <div className="min-w-0 flex-1 basis-64">
          <h2 className="text-[22px] leading-tight font-semibold tracking-tight text-balance wrap-anywhere">
            <Link href={`/pacientes/${item.patient.id}`} className="rounded-sm hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
              {item.patient.firstName} {item.patient.lastName}
            </Link>
          </h2>
          <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-muted-foreground">
            <span>{item.status === 'IN_PROGRESS' ? 'En consulta ahora' : 'Siguiente paciente'}, <span className="tabular-nums">{formatTime(item.startsAt, timeZone)}</span></span>
            {item.status !== 'IN_PROGRESS' && <AppointmentStatusChip status={item.status} />}
          </p>
          {item.reason && <p className="mt-1 line-clamp-2 text-muted-foreground wrap-anywhere">Motivo: {item.reason}</p>}
        </div>
        <div className="flex flex-wrap gap-2 max-sm:w-full max-sm:*:w-full">
          <OpenEncounterButton target={{ appointmentId: item.id }} label={encounterLabel(item)} />
        </div>
      </CardContent>
    </Card>
  );
}

interface DayCardProps {
  today:        string;
  timeZone:     string;
  /** Citas de hoy, en cualquier estado */
  ofToday:      Appointment[];
  /** Citas por atender de los días siguientes */
  upcoming:     Appointment[];
  /** La que ya se muestra aparte, en `NextPatient` */
  featured?:    Appointment;
  showProvider: boolean;
  /** Profesional que puede iniciar sus consultas desde la lista */
  startAs:      string | null;
}

export const isOpen = ({ status }: Appointment) => status === 'PENDING' || status === 'CONFIRMED' || status === 'WAITING' || status === 'IN_PROGRESS';

/** El día en una sola superficie: cuántas citas van, las que faltan y lo que sigue en la semana. */
export function DayCard({ today, timeZone, ofToday, upcoming, featured, showProvider, startAs }: DayCardProps) {
  const count = (...statuses: Appointment['status'][]) => ofToday.filter(({ status }) => statuses.includes(status)).length;
  const open     = ofToday.filter((item) => isOpen(item) && item.id !== featured?.id);
  const finished = ofToday.filter(({ status }) => status === 'COMPLETED' || status === 'NO_SHOW');
  const shown    = open.length > TODAY_LIMIT ? aroundNow(open) : open;
  const details  = ([
    [count('IN_PROGRESS'), 'en consulta'], [count('WAITING'), 'en espera'], [count('PENDING'), 'por confirmar'], [count('NO_SHOW'), 'no asistió'],
  ] as const).filter(([total]) => total > 0).map(([total, text]) => `${total} ${text}`).join(' · ');
  const figures: [string, number][] = [
    ['Citas', ofToday.length - count('CANCELLED')], ['Pendientes', count('PENDING', 'CONFIRMED', 'WAITING')],
    ['Atendidos', count('COMPLETED')], ['Canceladas', count('CANCELLED')],
  ];
  const days = [...new Set(upcoming.map((item) => localDateOf(item.startsAt, timeZone)))];

  return (
    <Card>
      <CardHeader>
        <CardTitle><h2>{showProvider ? 'Hoy' : 'Mi día'}</h2></CardTitle>
        {details && <CardDescription>{details}</CardDescription>}
        <CardAction><MoreLink href="/agenda">Agenda</MoreLink></CardAction>
      </CardHeader>
      <CardContent className="flex flex-col gap-6">
        <dl className="grid grid-cols-4 gap-2 border-b pb-5">
          {figures.map(([label, value]) => (
            <div key={label} className="flex min-w-0 flex-col-reverse justify-end">
              <dt className="truncate text-xs text-muted-foreground sm:text-sm">{label}</dt>
              <dd className={cn('text-2xl font-semibold tracking-tight', value === 0 && 'text-muted-foreground')}>{value}</dd>
            </div>
          ))}
        </dl>

        <div className="flex flex-col gap-1">
          {shown.length > 0
            ? <AppointmentList items={shown} timeZone={timeZone} showProvider={showProvider} startAs={startAs} />
            : <p className="text-muted-foreground">{featured ? 'No hay más citas por atender hoy.' : ofToday.length > 0 ? 'No quedan citas para hoy.' : 'No hay citas para hoy.'}</p>}
          {open.length > shown.length && (
            <p className="mt-2"><MoreLink href="/agenda">Ver otras {open.length - shown.length} de hoy</MoreLink></p>
          )}
          {finished.length > 0 && (
            <details className="mt-2">
              <summary className="w-fit cursor-pointer rounded-sm py-1 text-sm text-muted-foreground transition-colors duration-150 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                Terminadas hoy ({finished.length})
              </summary>
              <AppointmentList items={finished.slice(-TODAY_LIMIT)} timeZone={timeZone} showProvider={showProvider} />
            </details>
          )}
        </div>

        {days.map((day) => (
          <section key={day}>
            <h3 className="mb-1 text-[13px] font-medium text-muted-foreground">{day === shiftDate(today, 1) ? 'Mañana' : capitalize(formatShortDay(day))}</h3>
            <AppointmentList items={upcoming.filter((item) => localDateOf(item.startsAt, timeZone) === day)} timeZone={timeZone} showProvider={showProvider} />
          </section>
        ))}
      </CardContent>
    </Card>
  );
}

/** Cuando no caben todas: deja fuera las que ya pasaron de hora sin que llegara el paciente. */
function aroundNow(open: Appointment[], now = Date.now()): Appointment[] {
  const current = open.filter(({ status, endsAt }) => status === 'WAITING' || status === 'IN_PROGRESS' || Date.parse(endsAt) >= now);
  return (current.length > 0 ? current : open).slice(0, TODAY_LIMIT);
}

function AppointmentList({ items, timeZone, showProvider, startAs = null }: { items: Appointment[]; timeZone: string; showProvider: boolean; startAs?: string | null }) {
  return (
    <ul className="flex flex-col">
      {items.map((item) => (
        <li key={item.id} className="flex flex-wrap items-center gap-x-4">
          <Link href={`/agenda/citas/${item.id}`} className={cn(ROW, 'flex min-h-11 min-w-56 flex-1 items-center gap-4 py-2')}>
            <span className="w-10 shrink-0 text-muted-foreground tabular-nums">{formatTime(item.startsAt, timeZone)}</span>
            <span className="min-w-0 flex-1 wrap-anywhere">
              <span className="font-medium">{item.patient.firstName} {item.patient.lastName}</span>
              {showProvider && <span className="line-clamp-1 text-[13px] text-muted-foreground">{doctorName(item.provider)}</span>}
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

/** Ingresos: el mes manda; hoy y la semana lo acompañan. `series` trae los últimos días, uno por uno. */
export function IncomeCard({ series, today, week, month }: { series: IncomeReport['series']; today: string; week: string; month: string }) {
  const since = (from: string) => series.reduce((sum, { period, amount }) => (period >= from ? sum + Number(amount) : sum), 0);
  return (
    <Card>
      <CardHeader>
        <CardTitle><h2>Ingresos</h2></CardTitle>
        <CardAction><MoreLink href="/reportes">Reporte</MoreLink></CardAction>
      </CardHeader>
      <CardContent className="flex flex-col gap-5">
        <dl className="flex flex-col gap-1">
          <div className="mb-2 flex flex-col-reverse">
            <dt className="text-muted-foreground">Este mes</dt>
            <dd className="text-2xl font-semibold tracking-tight wrap-anywhere">{formatPrice(since(month))}</dd>
          </div>
          <Figure label="Esta semana" value={formatPrice(since(week))} />
          <Figure label="Hoy" value={formatPrice(since(today))} />
        </dl>
        {series.some(({ amount }) => Number(amount) !== 0) ? (
          <div>
            <h3 className="mb-2 text-[13px] font-medium text-muted-foreground">Últimos {series.length} días</h3>
            <BarChart compact label={`Ingresos de los últimos ${series.length} días`} format={formatPrice}
              bars={series.map(({ period, amount }) => ({ label: formatPeriod(period), value: Number(amount) }))} />
          </div>
        ) : <p className="text-muted-foreground">Sin ingresos en los últimos {series.length} días.</p>}
      </CardContent>
    </Card>
  );
}

function Figure({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-4 py-1">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="font-medium tabular-nums">{value}</dd>
    </div>
  );
}

export interface RailItem { id: string; href: string; label: ReactNode; value: ReactNode }

/** Lista corta de enlaces con un dato a la derecha: pendientes, expedientes o saldos. */
export function LinkListCard({ title, items }: { title: string; items: RailItem[] }) {
  if (items.length === 0) return null;
  return (
    <Card>
      <CardHeader><CardTitle><h2>{title}</h2></CardTitle></CardHeader>
      <CardContent>
        <ul className="-my-2 flex flex-col">
          {items.map(({ id, href, label, value }) => (
            <li key={id}>
              <Link href={href} className={cn(ROW, 'flex min-h-11 items-center justify-between gap-4 py-2')}>
                <span className="min-w-0 wrap-anywhere">{label}</span>
                <span className="shrink-0 text-right text-muted-foreground tabular-nums">{value}</span>
              </Link>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}
