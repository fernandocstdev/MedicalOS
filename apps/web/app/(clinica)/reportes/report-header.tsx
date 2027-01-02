import Link from 'next/link';
import { SEGMENT, SEGMENTED } from '@/components/segmented';
import { Alert, AlertDescription } from '@/components/ui/alert';
import type { ReportGroup } from '@medicalos/validations';
import { groupsOf, periodText, type Period } from '@/lib/reports';
import { DownloadMenu } from './download-menu';
import { PeriodPicker } from './period-picker';

interface Props {
  report:   'income' | 'activity';
  period:   Period;
  /** Cómo van las gráficas */
  group:    ReportGroup;
  error?:   string;
  today:    string;
  /** Contabilidad solo ve Ingresos */
  seesActivity: boolean;
}

const PATHS = { income: '/reportes', activity: '/reportes/actividad' };

/** Título con el periodo, cambio de reporte, descarga y selector de periodo. El periodo va en la URL y se conserva al cambiar de reporte. */
export function ReportHeader({ report, period, group, error, today, seesActivity }: Props) {
  const dates = new URLSearchParams({ ...period }).toString();
  const query = `${dates}&group=${group}`;
  return (
    <>
      <header className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3.5">
        <div className="min-w-0">
          <h1 className="text-2xl font-semibold tracking-[-0.02em]">Reportes<span className="hidden print:inline"> · {report === 'income' ? 'Ingresos' : 'Actividad'}</span></h1>
          <p className="text-muted-foreground first-letter:uppercase">{periodText(period)}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2 print:hidden">
          {seesActivity && (
            <nav aria-label="Reporte" className={SEGMENTED}>
              <Link href={`${PATHS.income}?${query}`} aria-current={report === 'income' ? 'page' : undefined} className={SEGMENT}>Ingresos</Link>
              <Link href={`${PATHS.activity}?${query}`} aria-current={report === 'activity' ? 'page' : undefined} className={SEGMENT}>Actividad</Link>
            </nav>
          )}
          <DownloadMenu excel={`/reportes/descargar/${report === 'income' ? 'ingresos' : 'actividad'}?${query}`} payments={report === 'income' ? `/reportes/descargar?${dates}` : undefined} />
        </div>
      </header>
      <PeriodPicker key={query} path={PATHS[report]} period={period} group={group} groups={groupsOf(period)} today={today} />
      {error && <Alert variant="destructive"><AlertDescription>{error} Se muestra el mes en curso.</AlertDescription></Alert>}
    </>
  );
}
