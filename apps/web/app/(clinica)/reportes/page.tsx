import { ACTIVITY_REPORT_ROLES, hasRole, INCOME_REPORT_ROLES, type PaymentMethodName } from '@medicalos/types';
import { BarChart } from '@/components/bar-chart';
import { Figures } from '@/components/figures';
import { RankBars } from '@/components/rank-bars';
import { Section } from '@/components/section';
import { todayIn } from '@/lib/agenda';
import { apiFetch } from '@/lib/api-client';
import { GROUP_LABELS, groupOf, periodOf, periodText, previousPeriod, toBars, UNNAMED, type IncomeReport } from '@/lib/reports';
import { formatPrice } from '@/lib/services';
import { getMe } from '@/lib/session';
import { ReportHeader } from './report-header';

/** Los conceptos que se ven en pantalla; en el Excel van todos. */
const TOP = 20;

const METHODS: { method: PaymentMethodName; label: string }[] = [{ method: 'CARD', label: 'Con tarjeta' }, { method: 'CASH', label: 'En efectivo' }, { method: 'TRANSFER', label: 'Por transferencia' }];

/** Los centavos solo se escriben si los hay. */
const figure = (amount: number) => formatPrice(amount).replace(/\.00$/, '');

export default async function IncomeReportPage(props: PageProps<'/reportes'>) {
  const [params, me] = await Promise.all([props.searchParams, getMe()]);
  if (!hasRole(me.user.role, INCOME_REPORT_ROLES)) return null; // El layout ya avisa
  const today = todayIn(me.tenant.timezone);
  const { period, error } = periodOf(params, today);
  const group = groupOf(params, period);
  // Hoy apenas va: compararlo con un día completo siempre diría que se cobró menos
  const before = period.from === today ? null : previousPeriod(period);
  const [report, previous] = await Promise.all([
    apiFetch<IncomeReport>(`/reports/income?${new URLSearchParams({ ...period, group })}`),
    before && apiFetch<IncomeReport>(`/reports/income?${new URLSearchParams({ ...before })}`),
  ]);
  const total   = Number(report.total);
  const amounts = METHODS.map(({ method, label }) => ({ label, amount: Number(report.byMethod[method]) }));
  // Con más reembolsos que pagos, las partes no suman un entero
  const shares  = total > 0 && amounts.every(({ amount }) => amount >= 0);
  const title   = `Ingresos por ${GROUP_LABELS[group]}`;

  return (
    <>
      <ReportHeader report="income" period={period} group={group} error={error} today={today} seesActivity={hasRole(me.user.role, ACTIVITY_REPORT_ROLES)} />
      <Figures items={[
        {
          label: 'Cobrado', value: figure(total), hint: (
            <>
              {before && previous && <span className="block">{change(total, Number(previous.total), periodText(before).replaceAll(` de ${today.slice(0, 4)}`, ''))}</span>}
              {Number(report.refunded) > 0 && <span className="block">Ya sin {formatPrice(report.refunded)} de reembolsos</span>}
            </>
          ),
        },
        ...amounts.map(({ label, amount }) => ({ label, value: figure(amount), hint: shares && `${Math.round((amount / total) * 100)} %` })),
      ]} />
      {report.series.length > 1 && report.series.some(({ amount }) => Number(amount) !== 0) && (
        <Section title={title}>
          <BarChart label={title} kind="money" bars={toBars(report.series.map((row) => ({ period: row.period, value: Number(row.amount) })), today, group, period.to)} />
        </Section>
      )}
      <div className="grid gap-x-10 gap-y-6.5 md:grid-cols-2 xl:grid-cols-3">
        <Section title="Por servicio">
          <p className="mb-1.5 text-xs text-muted-foreground">Los pagos recibidos, repartidos entre lo que incluía cada cobro.</p>
          <RankBars items={report.byService.map(({ name, amount }, index) => ({ key: `${name}-${index}`, label: name ?? UNNAMED.chargeItem, value: Number(amount), text: formatPrice(amount) }))} />
        </Section>
        <Section title="Por concepto cobrado">
          <p className="mb-1.5 text-xs text-muted-foreground">Lo que se cobró en el periodo, pagado o no, antes de descuentos.{report.byConcept.length > TOP && ` Los ${TOP} mayores; todos, en el Excel.`}</p>
          <RankBars items={report.byConcept.slice(0, TOP).map(({ name, quantity, amount }) => ({ key: name, label: name, note: quantity > 1 ? `× ${quantity.toLocaleString('es-MX')}` : undefined, value: Number(amount), text: formatPrice(amount) }))} />
        </Section>
        <Section title="Por profesional">
          <p className="mb-1.5 text-xs text-muted-foreground">Los pagos recibidos, según quién atendió la cita.</p>
          <RankBars items={report.byProvider.map(({ name, amount }, index) => ({ key: `${name}-${index}`, label: name ?? UNNAMED.provider, value: Number(amount), text: formatPrice(amount) }))} />
        </Section>
      </div>
      <p className="text-muted-foreground">Por cobrar hoy, de cualquier fecha: <strong className="font-semibold text-foreground tabular-nums">{formatPrice(report.receivable)}</strong></p>
    </>
  );
}

/** `6 % más que en noviembre` */
function change(current: number, previous: number, against: string): string {
  const when = /^\d+ /.test(against) ? (against.includes(' al ') ? `del ${against}` : `el ${against}`) : `en ${against}`;
  if (previous <= 0) return `Sin cobros ${when}`;
  const percent = Math.round(((current - previous) / previous) * 100);
  return percent === 0 ? `Igual que ${when}` : `${Math.abs(percent).toLocaleString('es-MX')} % ${percent > 0 ? 'más' : 'menos'} que ${when}`;
}
