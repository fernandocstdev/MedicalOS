import { Injectable } from '@nestjs/common';
import type { AppointmentStatus, PaymentMethod, Prisma, PrismaClient } from '@medicalos/db';
import type { ReportQuery } from '@medicalos/validations';
import { nextDate, zonedToUtc } from '../agenda/zoned-time';
import { cents, pesos } from '../billing/money';

/** Montos en pesos, como texto. Ingreso = pagos recibidos menos reembolsos hechos en el periodo. */
export interface IncomeReportDto {
  total:      string;
  refunded:   string;
  /** Por día (`2026-12-08`) o, si el periodo pasa de un mes, por mes (`2026-12`); incluye los vacíos */
  series:     { period: string; amount: string }[];
  byMethod:   Record<PaymentMethod, string>;
  /** Según el profesional de la cita cobrada; `null`: cobros sin cita */
  byProvider: { name: string | null; amount: string }[];
  /** Conceptos de los cobros hechos en el periodo (no cancelados), antes de descuentos */
  byConcept:  { name: string; quantity: number; amount: string }[];
  /** Lo que se debe hoy a la clínica, de cualquier fecha */
  receivable: string;
}

export interface ActivityReportDto {
  /** Citas no canceladas por día o por mes, con la misma regla que `series` de ingresos; incluye los vacíos */
  series:       { period: string; appointments: number }[];
  /** Citas del periodo por estado */
  appointments: Record<AppointmentStatus, number>;
  byProvider:   { name: string; specialty: string; appointments: number; completed: number; cancelled: number; noShow: number }[];
  /** Citas no canceladas por servicio; `null`: sin servicio elegido */
  byService:    { name: string | null; appointments: number }[];
  /** Citas no canceladas por día de la semana (1 = lunes … 7 = domingo) y hora local de inicio; solo las horas con citas */
  byHour:       { weekday: number; hour: number; appointments: number }[];
  /** Consultas iniciadas por un profesional, con o sin cita */
  encounters:   number;
  newPatients:  number;
  /** Pacientes distintos con consulta en el periodo, y cuántos de ellos ya se habían consultado antes */
  patientsSeen: number;
  returning:    number;
}

export interface PaymentRowDto {
  folio: number; createdAt: string; kind: 'PAYMENT' | 'REFUND'; chargeFolio: number; patient: string; method: PaymentMethod;
  /** Negativo si es un reembolso */
  amount: string;
  by: string;
}

/** Hasta este número de días la serie va por día; después, por mes. */
const DAILY_LIMIT = 31;

type Money = Prisma.Decimal;

/** Reportes básicos: solo totales, calculados al momento, en la zona horaria de la clínica. */
@Injectable()
export class ReportsService {
  async income(db: PrismaClient, timeZone: string, query: ReportQuery): Promise<IncomeReportDto> {
    const { start, end, days } = rangeOf(query, timeZone);
    const { keyLength, periods } = seriesOf(days);
    const [series, methods, providers, concepts, [debt]] = await Promise.all([
      db.$queryRaw<{ period: string; amount: Money }[]>`
        SELECT left(to_char(created_at AT TIME ZONE ${timeZone}, 'YYYY-MM-DD'), ${keyLength}::int) AS period,
               sum(CASE WHEN refund_of_id IS NULL THEN amount ELSE -amount END) AS amount
        FROM payments WHERE created_at >= ${start} AND created_at < ${end} GROUP BY 1`,
      db.$queryRaw<{ method: PaymentMethod; amount: Money; refunded: Money }[]>`
        SELECT method::text AS method, sum(CASE WHEN refund_of_id IS NULL THEN amount ELSE -amount END) AS amount,
               sum(CASE WHEN refund_of_id IS NULL THEN 0 ELSE amount END) AS refunded
        FROM payments WHERE created_at >= ${start} AND created_at < ${end} GROUP BY 1`,
      db.$queryRaw<{ name: string | null; amount: Money }[]>`
        SELECT u.first_name || ' ' || u.last_name AS name, sum(CASE WHEN p.refund_of_id IS NULL THEN p.amount ELSE -p.amount END) AS amount
        FROM payments p JOIN charges c ON c.id = p.charge_id
        LEFT JOIN appointments a ON a.id = c.appointment_id LEFT JOIN providers pr ON pr.id = a.provider_id LEFT JOIN users u ON u.id = pr.user_id
        WHERE p.created_at >= ${start} AND p.created_at < ${end} GROUP BY pr.id, u.id ORDER BY 2 DESC`,
      db.$queryRaw<{ name: string; quantity: number; amount: Money }[]>`
        SELECT i.description AS name, sum(i.quantity)::int AS quantity, sum(i.quantity * i.unit_price) AS amount
        FROM charge_items i JOIN charges c ON c.id = i.charge_id
        WHERE c.cancelled_at IS NULL AND c.created_at >= ${start} AND c.created_at < ${end} GROUP BY 1 ORDER BY 3 DESC LIMIT 20`,
      db.$queryRaw<{ amount: Money | null }[]>`SELECT sum(total - paid) AS amount FROM charges WHERE cancelled_at IS NULL AND paid < total`,
    ]);
    const amountOf = (method: PaymentMethod) => pesos(cents(methods.find((row) => row.method === method)?.amount));
    const sum = (values: (Money | null)[]) => pesos(values.reduce((total, value) => total + cents(value), 0));
    return {
      total:    sum(methods.map((row) => row.amount)),
      refunded: sum(methods.map((row) => row.refunded)),
      series:   periods.map((period) => ({
        period, amount: pesos(cents(series.find((row) => row.period === period)?.amount)),
      })),
      byMethod:   { CASH: amountOf('CASH'), CARD: amountOf('CARD'), TRANSFER: amountOf('TRANSFER') },
      byProvider: providers.map((row) => ({ name: row.name, amount: pesos(cents(row.amount)) })),
      byConcept:  concepts.map((row) => ({ ...row, amount: pesos(cents(row.amount)) })),
      receivable: pesos(cents(debt?.amount)),
    };
  }

  async activity(db: PrismaClient, timeZone: string, query: ReportQuery): Promise<ActivityReportDto> {
    const { start, end, days } = rangeOf(query, timeZone);
    const { keyLength, periods } = seriesOf(days);
    const during = { gte: start, lt: end };
    const [statuses, providers, services, hours, encounters, newPatients, [seen], series] = await Promise.all([
      db.appointment.groupBy({ by: ['status'], where: { startsAt: during }, _count: true }),
      db.$queryRaw<ActivityReportDto['byProvider']>`
        SELECT u.first_name || ' ' || u.last_name AS name, pr.specialty, count(*)::int AS appointments,
               count(*) FILTER (WHERE a.status = 'COMPLETED')::int AS completed, count(*) FILTER (WHERE a.status = 'CANCELLED')::int AS cancelled,
               count(*) FILTER (WHERE a.status = 'NO_SHOW')::int AS "noShow"
        FROM appointments a JOIN providers pr ON pr.id = a.provider_id JOIN users u ON u.id = pr.user_id
        WHERE a.starts_at >= ${start} AND a.starts_at < ${end} GROUP BY pr.id, u.id ORDER BY 3 DESC`,
      db.$queryRaw<ActivityReportDto['byService']>`
        SELECT s.name, count(*)::int AS appointments FROM appointments a LEFT JOIN services s ON s.id = a.service_id
        WHERE a.status <> 'CANCELLED' AND a.starts_at >= ${start} AND a.starts_at < ${end} GROUP BY s.id ORDER BY 2 DESC`,
      db.$queryRaw<ActivityReportDto['byHour']>`
        SELECT extract(isodow FROM starts_at AT TIME ZONE ${timeZone})::int AS weekday, extract(hour FROM starts_at AT TIME ZONE ${timeZone})::int AS hour,
               count(*)::int AS appointments
        FROM appointments WHERE status <> 'CANCELLED' AND starts_at >= ${start} AND starts_at < ${end} GROUP BY 1, 2 ORDER BY 1, 2`,
      db.encounter.count({ where: { startedAt: during, status: { not: 'CANCELLED' } } }),
      db.patient.count({ where: { createdAt: during, deletedAt: null } }),
      db.$queryRaw<{ seen: number; returning: number }[]>`
        SELECT count(*)::int AS seen, (count(*) FILTER (WHERE first < ${start}))::int AS returning FROM (
          SELECT min(e.started_at) AS first FROM encounters e JOIN patient_specialty_records r ON r.id = e.specialty_record_id
          WHERE e.started_at < ${end} GROUP BY r.patient_id HAVING max(e.started_at) >= ${start}) patients`,
      db.$queryRaw<ActivityReportDto['series']>`
        SELECT left(to_char(starts_at AT TIME ZONE ${timeZone}, 'YYYY-MM-DD'), ${keyLength}::int) AS period, count(*)::int AS appointments
        FROM appointments WHERE status <> 'CANCELLED' AND starts_at >= ${start} AND starts_at < ${end} GROUP BY 1`,
    ]);
    const appointments: ActivityReportDto['appointments'] = { PENDING: 0, CONFIRMED: 0, WAITING: 0, IN_PROGRESS: 0, COMPLETED: 0, CANCELLED: 0, NO_SHOW: 0 };
    for (const row of statuses) appointments[row.status] = row._count;
    return {
      series: periods.map((period) => ({ period, appointments: series.find((row) => row.period === period)?.appointments ?? 0 })),
      appointments, byProvider: providers, byService: services, byHour: hours, encounters, newPatients,
      patientsSeen: seen?.seen ?? 0, returning: seen?.returning ?? 0,
    };
  }

  /** Pagos y reembolsos del periodo, uno por renglón, para descargarlos. */
  async payments(db: PrismaClient, timeZone: string, query: ReportQuery): Promise<PaymentRowDto[]> {
    const { start, end } = rangeOf(query, timeZone);
    const rows = await db.payment.findMany({
      where:   { createdAt: { gte: start, lt: end } },
      include: {
        createdBy: { select: { firstName: true, lastName: true } },
        charge:    { select: { folio: true, patient: { select: { firstName: true, lastName: true } } } },
      },
      orderBy: { createdAt: 'asc' },
    });
    return rows.map((row) => ({
      folio: row.folio, createdAt: row.createdAt.toISOString(), kind: row.refundOfId ? 'REFUND' : 'PAYMENT', chargeFolio: row.charge.folio,
      patient: `${row.charge.patient.firstName} ${row.charge.patient.lastName}`, method: row.method,
      amount: pesos(cents(row.amount) * (row.refundOfId ? -1 : 1)), by: `${row.createdBy.firstName} ${row.createdBy.lastName}`,
    }));
  }
}

/** Los periodos de una serie, por día o por mes, y cuántos caracteres de la fecha los identifican. */
function seriesOf(days: string[]) {
  const keyLength = days.length <= DAILY_LIMIT ? 10 : 7;
  return { keyLength, periods: [...new Set(days.map((day) => day.slice(0, keyLength)))] };
}

function rangeOf({ from, to }: ReportQuery, timeZone: string) {
  const days: string[] = [];
  for (let day = from; day <= to; day = nextDate(day)) days.push(day);
  return { days, start: zonedToUtc(from, '00:00', timeZone), end: zonedToUtc(nextDate(to), '00:00', timeZone) };
}
