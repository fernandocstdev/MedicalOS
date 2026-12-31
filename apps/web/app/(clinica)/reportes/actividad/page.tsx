import { ACTIVITY_REPORT_ROLES, hasRole, type AppointmentStatusName } from '@medicalos/types';
import { AppointmentStatusChip } from '@/components/appointment-status';
import { BarChart } from '@/components/bar-chart';
import { Figures } from '@/components/figures';
import { RankBars } from '@/components/rank-bars';
import { Section } from '@/components/section';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { todayIn, WEEK_DAYS } from '@/lib/agenda';
import { apiFetch } from '@/lib/api-client';
import { periodOf, toBars, type ActivityReport } from '@/lib/reports';
import { getMe } from '@/lib/session';
import { ReportHeader } from '../report-header';

const text = (value: number) => value.toLocaleString('es-MX');

export default async function ActivityReportPage(props: PageProps<'/reportes/actividad'>) {
  const [params, me] = await Promise.all([props.searchParams, getMe()]);
  if (!hasRole(me.user.role, ACTIVITY_REPORT_ROLES)) return <Alert><AlertDescription>Tu rol no tiene acceso a este reporte.</AlertDescription></Alert>;
  const today = todayIn(me.tenant.timezone);
  const { period, error } = periodOf(params, today);
  const report = await apiFetch<ActivityReport>(`/reports/activity?${new URLSearchParams({ ...period })}`);

  const { PENDING, CONFIRMED, WAITING, IN_PROGRESS, COMPLETED, CANCELLED, NO_SHOW } = report.appointments;
  const statuses = (Object.entries(report.appointments) as [AppointmentStatusName, number][]).filter(([, count]) => count > 0).sort(([, a], [, b]) => b - a);
  const total    = statuses.reduce((sum, [, count]) => sum + count, 0);
  const open     = PENDING + CONFIRMED + WAITING + IN_PROGRESS;
  const due      = COMPLETED + NO_SHOW;
  const busiest  = report.byHour.reduce<ActivityReport['byHour'][number] | null>((top, cell) => (top && top.appointments >= cell.appointments ? top : cell), null);
  const hours    = [...new Set(report.byHour.map(({ hour }) => hour))].sort((a, b) => a - b)
    .map((hour) => ({ hour, count: report.byHour.filter((cell) => cell.hour === hour).reduce((sum, { appointments }) => sum + appointments, 0) }));
  const byMonth  = report.series[0]?.period.length === 7;

  return (
    <>
      <ReportHeader report="activity" period={period} error={error} today={today} seesActivity />
      <Figures items={[
        { label: 'Citas', value: text(total), hint: open > 0 && (open === 1 ? '1 sigue pendiente' : `${text(open)} siguen pendientes`) },
        { label: 'Asistencia', value: due > 0 ? `${Math.round((COMPLETED / due) * 100)} %` : '—', hint: due > 0 ? `${text(COMPLETED)} ${COMPLETED === 1 ? 'atendida' : 'atendidas'}, ${NO_SHOW === 1 ? '1 faltó' : `${text(NO_SHOW)} faltaron`}` : 'Aún no hay citas terminadas' },
        { label: 'Pacientes atendidos', value: text(report.patientsSeen), hint: report.encounters > 0 && `En ${report.encounters === 1 ? '1 consulta' : `${text(report.encounters)} consultas`}${report.returning === 0 ? '' : report.returning === 1 ? '; 1 ya había venido' : `; ${text(report.returning)} ya habían venido`}` },
        { label: 'Pacientes nuevos', value: text(report.newPatients), hint: 'Registrados en el periodo' },
      ]} />
      {report.series.length > 1 && report.series.some(({ appointments }) => appointments > 0) && (
        <Section title={`Citas por ${byMonth ? 'mes' : 'día'}`}>
          <BarChart label={`Citas por ${byMonth ? 'mes' : 'día'}`} kind="appointments" note={CANCELLED > 0 ? ', sin las canceladas' : undefined}
            bars={toBars(report.series.map((row) => ({ period: row.period, value: row.appointments })), today)} />
        </Section>
      )}
      <div className="grid gap-x-10 gap-y-6.5 md:grid-cols-2 xl:grid-cols-3">
        <Section title="Horas con más citas">
          {busiest && <p className="mb-1.5 text-xs text-muted-foreground">Lo más ocupado: {WEEK_DAYS[busiest.weekday - 1].label.toLowerCase()} a las {busiest.hour}:00, con {busiest.appointments === 1 ? '1 cita' : `${text(busiest.appointments)} citas`}.</p>}
          <RankBars all items={hours.map(({ hour, count }) => ({ key: String(hour), label: <span className="tabular-nums">{String(hour).padStart(2, '0')}:00</span>, value: count, text: text(count) }))} />
        </Section>
        <Section title="Citas por servicio">
          <RankBars items={report.byService.map(({ name, appointments }, index) => ({ key: `${name}-${index}`, label: name ?? 'Consulta estándar', value: appointments, text: text(appointments) }))} />
        </Section>
        <Section title="Citas por estado">
          <RankBars items={statuses.map(([status, count]) => ({ key: status, label: <AppointmentStatusChip status={status} />, value: count, text: text(count) }))} />
        </Section>
      </div>
      <Section title="Citas por profesional">
        {report.byProvider.length === 0 ? <p className="text-muted-foreground">Sin datos en el periodo.</p> : (
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead className="pl-0">Profesional</TableHead>
                <TableHead className="pr-0 text-right sm:pr-2">Citas</TableHead>
                {['Completadas', 'Canceladas', 'No asistió'].map((label) => <TableHead key={label} className="hidden text-right last:pr-0 sm:table-cell">{label}</TableHead>)}
              </TableRow>
            </TableHeader>
            <TableBody>
              {report.byProvider.map((row, index) => (
                <TableRow key={index} className="hover:bg-transparent">
                  <TableCell className="pl-0 whitespace-normal wrap-anywhere">
                    <span className="block font-medium">{row.name}</span>
                    <span className="block text-xs text-muted-foreground">{row.specialty}</span>
                    <span className="block text-xs text-muted-foreground tabular-nums sm:hidden">{text(row.completed)} completadas, {text(row.cancelled)} canceladas, {text(row.noShow)} no asistió</span>
                  </TableCell>
                  <TableCell className="pr-0 text-right tabular-nums sm:pr-2">{text(row.appointments)}</TableCell>
                  {[row.completed, row.cancelled, row.noShow].map((count, column) => <TableCell key={column} className="hidden text-right tabular-nums last:pr-0 sm:table-cell">{text(count)}</TableCell>)}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Section>
    </>
  );
}
