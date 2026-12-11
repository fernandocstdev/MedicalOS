import { DownloadIcon } from 'lucide-react';
import { hasRole, INCOME_REPORT_ROLES, PAYMENT_METHOD_LABELS, PAYMENT_METHODS } from '@medicalos/types';
import { BarChart } from '@/components/bar-chart';
import { PrintButton } from '@/components/print-button';
import { Stat, StatGrid } from '@/components/stat';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { todayIn } from '@/lib/agenda';
import { apiFetch } from '@/lib/api-client';
import { formatPeriod, periodOf, type IncomeReport } from '@/lib/reports';
import { formatPrice } from '@/lib/services';
import { getMe } from '@/lib/session';
import { ReportHeader } from './report-header';
import { ReportTable } from './report-table';

export default async function IncomeReportPage(props: PageProps<'/reportes'>) {
  const [params, me] = await Promise.all([props.searchParams, getMe()]);
  if (!hasRole(me.user.role, INCOME_REPORT_ROLES)) return null; // El layout ya avisa
  const today = todayIn(me.tenant.timezone);
  const { period, error } = periodOf(params, today);
  const query  = new URLSearchParams({ ...period });
  const report = await apiFetch<IncomeReport>(`/reports/income?${query}`);

  return (
    <>
      <ReportHeader title="Ingresos" path="/reportes" period={period} error={error} today={today} actions={
        <>
          {/* Descarga: un enlace normal, para que no lo precargue la navegación */}
          <Button asChild variant="outline"><a href={`/reportes/descargar?${query}`}><DownloadIcon /> Descargar pagos</a></Button>
          <PrintButton />
        </>
      } />
      <StatGrid>
        <Stat label="Ingresos" value={formatPrice(report.total)} hint={Number(report.refunded) > 0 ? `Ya sin ${formatPrice(report.refunded)} de reembolsos` : undefined} />
        {PAYMENT_METHODS.map((method) => <Stat key={method} label={PAYMENT_METHOD_LABELS[method]} value={formatPrice(report.byMethod[method])} />)}
      </StatGrid>
      <div className="grid gap-4 lg:grid-cols-2">
        {report.series.length > 1 && (
          <Card className="lg:col-span-2">
            <CardHeader><CardTitle>Ingresos por {report.series[0].period.length === 7 ? 'mes' : 'día'}</CardTitle></CardHeader>
            <CardContent>
              <BarChart label="Ingresos del periodo" format={formatPrice} bars={report.series.map(({ period: key, amount }) => ({ label: formatPeriod(key), value: Number(amount) }))} />
              <details className="mt-3 text-sm print:hidden">
                <summary className="cursor-pointer text-muted-foreground">Ver en tabla</summary>
                <ReportTable head={['Fecha', 'Ingresos']} rows={report.series.map(({ period: key, amount }) => [formatPeriod(key), formatPrice(amount)])} />
              </details>
            </CardContent>
          </Card>
        )}
        <Card>
          <CardHeader><CardTitle>Por profesional</CardTitle></CardHeader>
          <CardContent><ReportTable head={['Profesional', 'Ingresos']} rows={report.byProvider.map(({ name, amount }) => [name ?? 'Cobros sin cita', formatPrice(amount)])} /></CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Por concepto</CardTitle>
            <CardDescription>Cobros hechos en el periodo, antes de descuentos y aunque no estén pagados.</CardDescription>
          </CardHeader>
          <CardContent><ReportTable head={['Concepto', 'Cantidad', 'Importe']} rows={report.byConcept.map(({ name, quantity, amount }) => [name, quantity, formatPrice(amount)])} /></CardContent>
        </Card>
      </div>
      <p className="mt-4 text-sm text-muted-foreground">Por cobrar hoy, de cualquier fecha: <strong className="font-medium text-foreground tabular-nums">{formatPrice(report.receivable)}</strong></p>
    </>
  );
}
