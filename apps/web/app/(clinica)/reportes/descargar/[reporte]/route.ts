import { APPOINTMENT_STATUS_LABELS, PAYMENT_METHOD_LABELS, type AppointmentStatusName, type PaymentMethodName } from '@medicalos/types';
import { reportSeriesQuerySchema, type ReportGroup } from '@medicalos/validations';
import { todayIn, WEEK_DAYS } from '@/lib/agenda';
import { ApiError, apiFetch } from '@/lib/api-client';
import { GROUP_LABELS, groupOf, periodText, UNNAMED, weekEnd, type ActivityReport, type IncomeReport, type Period } from '@/lib/reports';
import { getMe } from '@/lib/session';
import { toXlsx, type Cell, type Sheet } from '@/lib/xlsx';

/** El reporte completo en Excel: un resumen y una hoja por desglose. Solo lleva totales; los permisos los revisa la API. */
export async function GET(request: Request, { params }: RouteContext<'/reportes/descargar/[reporte]'>) {
  const { reporte } = await params;
  if (reporte !== 'ingresos' && reporte !== 'actividad') return new Response('No existe ese reporte', { status: 404 });
  const query = reportSeriesQuerySchema.safeParse(Object.fromEntries(new URL(request.url).searchParams));
  if (!query.success) return new Response('Periodo inválido', { status: 400 });
  try {
    const { from, to } = query.data, period = { from, to };
    const group  = groupOf(query.data, period);
    const search = new URLSearchParams({ ...period, group });
    const { tenant } = await getMe();
    const about: Cell[][] = [['Clínica', tenant.name], ['Periodo', periodText(period)], ['Descargado', { date: todayIn(tenant.timezone) }]];
    const sheets = reporte === 'ingresos'
      ? incomeSheets(await apiFetch<IncomeReport>(`/reports/income?${search}`), about, group, period)
      : activitySheets(await apiFetch<ActivityReport>(`/reports/activity?${search}`), about, group, period);
    return new Response(toXlsx(sheets), {
      headers: {
        'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'Cache-Control': 'no-store',
        'Content-Disposition': `attachment; filename="${reporte}-${from}-a-${to}.xlsx"`,
      },
    });
  } catch (error) {
    if (error instanceof ApiError) return new Response('No se pudo descargar', { status: error.status });
    throw error;
  }
}

function incomeSheets(report: IncomeReport, about: Cell[][], group: ReportGroup, period: Period): Sheet[] {
  return [
    { name: 'Resumen', rows: [
      ...about,
      ['Cobrado', { money: report.total }], ['Reembolsos (ya restados)', { money: report.refunded }],
      ...Object.entries(report.byMethod).map(([method, amount]): Cell[] => [PAYMENT_METHOD_LABELS[method as PaymentMethodName], { money: amount }]),
      ['Por cobrar hoy, de cualquier fecha', { money: report.receivable }],
    ] },
    seriesSheet(report.series, group, period, ['Ingresos'], ({ amount }) => [{ money: amount }]),
    { name: 'Por servicio', header: ['Servicio', 'Recibido'], rows: report.byService.map(({ name, amount }) => [name ?? UNNAMED.chargeItem, { money: amount }]) },
    { name: 'Por concepto cobrado', header: ['Concepto', 'Cantidad', 'Cobrado antes de descuentos'], rows: report.byConcept.map(({ name, quantity, amount }) => [name, quantity, { money: amount }]) },
    { name: 'Por profesional', header: ['Profesional', 'Recibido'], rows: report.byProvider.map(({ name, amount }) => [name ?? UNNAMED.provider, { money: amount }]) },
  ];
}

function activitySheets(report: ActivityReport, about: Cell[][], group: ReportGroup, period: Period): Sheet[] {
  return [
    { name: 'Resumen', rows: [
      ...about,
      ['Consultas', report.encounters], ['Pacientes atendidos', report.patientsSeen], ['De ellos, ya habían venido', report.returning], ['Pacientes nuevos', report.newPatients],
      ...(report.confidential > 0 ? [['Consultas confidenciales, sin diagnóstico en este archivo', report.confidential]] : []),
    ] },
    seriesSheet(report.series, group, period, ['Consultas', 'Citas sin canceladas'], ({ encounters, appointments }) => [encounters, appointments]),
    { name: 'Citas por estado', header: ['Estado', 'Citas'], rows: Object.entries(report.appointments).map(([status, count]) => [APPOINTMENT_STATUS_LABELS[status as AppointmentStatusName], count]) },
    { name: 'Por profesional', header: ['Profesional', 'Especialidad', 'Citas', 'Completadas', 'Canceladas', 'No asistió', 'Consultas'],
      rows: report.byProvider.map((row) => [row.name, row.specialty, row.appointments, row.completed, row.cancelled, row.noShow, row.encounters]) },
    { name: 'Por servicio', header: ['Servicio', 'Citas'], rows: report.byService.map(({ name, appointments }) => [name ?? UNNAMED.appointment, appointments]) },
    { name: 'Por diagnóstico', header: ['Código', 'Diagnóstico', 'Consultas', 'Pacientes'], rows: report.byDiagnosis.map(({ code, name, encounters, patients }) => [code, name, encounters, patients]) },
    { name: 'Por hora', header: ['Día', 'Hora', 'Citas'], rows: report.byHour.map(({ weekday, hour, appointments }) => [WEEK_DAYS[weekday - 1].label, `${String(hour).padStart(2, '0')}:00`, appointments]) },
  ];
}

/** `Por día`, `Por semana` (con su primer y último día) o `Por mes`. */
function seriesSheet<T extends { period: string }>(series: T[], group: ReportGroup, { to }: Period, columns: string[], cells: (row: T) => Cell[]): Sheet {
  const start = { day: ['Día'], week: ['Del', 'Al'], month: ['Mes'] }[group];
  return { name: `Por ${GROUP_LABELS[group]}`, header: [...start, ...columns], rows: series.map((row) => [
    ...(group === 'month' ? [{ month: row.period }] : group === 'week' ? [{ date: row.period }, { date: weekEnd(row.period, to) }] : [{ date: row.period }]),
    ...cells(row),
  ]) };
}
