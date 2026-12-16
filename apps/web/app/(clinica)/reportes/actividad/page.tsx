import { ACTIVITY_REPORT_ROLES, APPOINTMENT_STATUS_LABELS, hasRole, type AppointmentStatusName } from '@medicalos/types';
import { HourHeatmap } from '@/components/hour-heatmap';
import { PrintButton } from '@/components/print-button';
import { Stat, StatGrid } from '@/components/stat';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { todayIn, WEEK_DAYS } from '@/lib/agenda';
import { apiFetch } from '@/lib/api-client';
import { periodOf, type ActivityReport } from '@/lib/reports';
import { getMe } from '@/lib/session';
import { ReportHeader } from '../report-header';
import { ReportTable } from '../report-table';

export default async function ActivityReportPage(props: PageProps<'/reportes/actividad'>) {
  const [params, me] = await Promise.all([props.searchParams, getMe()]);
  if (!hasRole(me.user.role, ACTIVITY_REPORT_ROLES)) return <Alert><AlertDescription>Tu rol no tiene acceso a este reporte.</AlertDescription></Alert>;
  const today = todayIn(me.tenant.timezone);
  const { period, error } = periodOf(params, today);
  const report = await apiFetch<ActivityReport>(`/reports/activity?${new URLSearchParams({ ...period })}`);
  const statuses = (Object.entries(report.appointments) as [AppointmentStatusName, number][]).filter(([, count]) => count > 0);
  const total = statuses.reduce((sum, [, count]) => sum + count, 0);
  const busiest = report.byHour.reduce<ActivityReport['byHour'][number] | null>((top, cell) => (top && top.appointments >= cell.appointments ? top : cell), null);
  const percent = (count: number) => `${Math.round((count / total) * 100)} %`;

  return (
    <>
      <ReportHeader title="Actividad" path="/reportes/actividad" period={period} error={error} today={today} actions={<PrintButton />} />
      <StatGrid>
        <Stat label="Citas" value={total} />
        <Stat label="Consultas iniciadas" value={report.encounters} hint="Con o sin cita" />
        <Stat label="Pacientes atendidos" value={report.patientsSeen} hint={report.patientsSeen > 0 ? `${report.returning} ya habían venido` : undefined} />
        <Stat label="Pacientes nuevos" value={report.newPatients} hint="Registrados en el periodo" />
      </StatGrid>
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader><CardTitle>Citas por estado</CardTitle></CardHeader>
          <CardContent><ReportTable head={['Estado', 'Citas', '%']} rows={statuses.map(([status, count]) => [APPOINTMENT_STATUS_LABELS[status], count, percent(count)])} /></CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle>Citas por servicio</CardTitle></CardHeader>
          <CardContent><ReportTable head={['Servicio', 'Citas']} rows={report.byService.map(({ name, appointments }) => [name ?? 'Sin servicio', appointments])} /></CardContent>
        </Card>
        <Card className="overflow-visible lg:col-span-2">
          <CardHeader>
            <CardTitle>Horas con más citas</CardTitle>
            {busiest && <CardDescription>Lo más ocupado: {WEEK_DAYS[busiest.weekday - 1].label.toLowerCase()} a las {busiest.hour}:00, con {busiest.appointments} {busiest.appointments === 1 ? 'cita' : 'citas'}.</CardDescription>}
          </CardHeader>
          <CardContent>{busiest ? <HourHeatmap cells={report.byHour} /> : <p className="text-muted-foreground">Sin datos en el periodo.</p>}</CardContent>
        </Card>
        <Card className="lg:col-span-2">
          <CardHeader><CardTitle>Citas por profesional</CardTitle></CardHeader>
          <CardContent>
            <ReportTable head={['Profesional', 'Citas', 'Completadas', 'Canceladas', 'No asistió']}
              rows={report.byProvider.map((row) => [`${row.name} · ${row.specialty}`, row.appointments, row.completed, row.cancelled, row.noShow])} />
          </CardContent>
        </Card>
      </div>
    </>
  );
}
