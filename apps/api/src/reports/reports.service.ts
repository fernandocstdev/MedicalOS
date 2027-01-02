import { Injectable } from '@nestjs/common';
import type { AppointmentStatus, PaymentMethod, Prisma, PrismaClient } from '@medicalos/db';
import type { ReportGroup, ReportQuery, ReportSeriesQuery } from '@medicalos/validations';
import { nextDate, zonedToUtc } from '../agenda/zoned-time';
import { cents, pesos } from '../billing/money';
import { NOT_CANCELLED } from '../encounters/encounter-dto';

/** Montos en pesos, como texto. Ingreso = pagos recibidos menos reembolsos hechos en el periodo. */
export interface IncomeReportDto {
  total:      string;
  refunded:   string;
  /** Por día (`2026-12-08`), por semana (su primer día dentro del periodo) o por mes (`2026-12`); incluye los vacíos */
  series:     { period: string; amount: string }[];
  byMethod:   Record<PaymentMethod, string>;
  /** Según el profesional de la cita cobrada; `null`: cobros sin cita */
  byProvider: { name: string | null; amount: string }[];
  /** Lo recibido, repartido entre los servicios de cada cobro según su importe; `null`: conceptos fuera del catálogo. Suma `total` */
  byService:  { name: string | null; amount: string }[];
  /** Conceptos de los cobros hechos en el periodo (no cancelados), antes de descuentos */
  byConcept:  { name: string; quantity: number; amount: string }[];
  /** Lo que se debe hoy a la clínica, de cualquier fecha */
  receivable: string;
}

export interface ActivityReportDto {
  /** Citas no canceladas y consultas iniciadas, agrupadas como `series` de ingresos; incluye los vacíos */
  series:       { period: string; appointments: number; encounters: number }[];
  /** Citas del periodo por estado */
  appointments: Record<AppointmentStatus, number>;
  /** `encounters`: consultas que inició, con o sin cita */
  byProvider:   { name: string; specialty: string; appointments: number; completed: number; cancelled: number; noShow: number; encounters: number }[];
  /** Citas no canceladas por servicio; `null`: sin servicio elegido */
  byService:    { name: string | null; appointments: number }[];
  /** Citas no canceladas por día de la semana (1 = lunes … 7 = domingo) y hora local de inicio; solo las horas con citas */
  byHour:       { weekday: number; hour: number; appointments: number }[];
  /** Consultas iniciadas por un profesional, con o sin cita; sin las canceladas */
  encounters:   number;
  /**
   * Consultas y pacientes distintos por diagnóstico, principal o secundario. Se agrupan por código y, sin él, por su texto.
   * Los de especialidades confidenciales no se cuentan: el administrador tampoco puede leerlos.
   */
  byDiagnosis:  { code: string | null; name: string; encounters: number; patients: number }[];
  /** Consultas de especialidades confidenciales, que faltan en `byDiagnosis` */
  confidential: number;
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

/** Hasta este número de días la serie va por día; después, por mes, si no se pide otra cosa. */
const DAILY_LIMIT = 31;

type Money = Prisma.Decimal;
type DayCount = { day: string; count: number };

/** Solo totales, calculados al momento, en la zona horaria de la clínica. */
@Injectable()
export class ReportsService {
  async income(db: PrismaClient, timeZone: string, query: ReportSeriesQuery): Promise<IncomeReportDto> {
    const { start, end, days } = rangeOf(query, timeZone);
    const [daily, methods, providers, concepts, [debt], services] = await Promise.all([
      db.$queryRaw<{ day: string; amount: Money }[]>`
        SELECT to_char(created_at AT TIME ZONE ${timeZone}, 'YYYY-MM-DD') AS day,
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
        WHERE c.cancelled_at IS NULL AND c.created_at >= ${start} AND c.created_at < ${end} GROUP BY 1 ORDER BY 3 DESC, 1`,
      db.$queryRaw<{ amount: Money | null }[]>`SELECT sum(total - paid) AS amount FROM charges WHERE cancelled_at IS NULL AND paid < total`,
      // A cada concepto le toca su parte del pago; el descuento y los pagos parciales se reparten igual
      db.$queryRaw<{ name: string | null; amount: Money }[]>`
        SELECT s.name, sum((CASE WHEN p.refund_of_id IS NULL THEN p.amount ELSE -p.amount END) * i.quantity * i.unit_price / c.subtotal) AS amount
        FROM payments p JOIN charges c ON c.id = p.charge_id JOIN charge_items i ON i.charge_id = c.id LEFT JOIN services s ON s.id = i.service_id
        WHERE p.created_at >= ${start} AND p.created_at < ${end} AND c.subtotal > 0 AND i.unit_price > 0 GROUP BY s.id ORDER BY 2 DESC`,
    ]);
    const amountOf = (method: PaymentMethod) => pesos(cents(methods.find((row) => row.method === method)?.amount));
    const sum = (values: (Money | null)[]) => pesos(values.reduce((total, value) => total + cents(value), 0));
    const total = methods.reduce((value, row) => value + cents(row.amount), 0);
    return {
      total:    pesos(total),
      refunded: sum(methods.map((row) => row.refunded)),
      series:   groupDays(days, query.group, daily, (row) => cents(row.amount)).map(({ period, value }) => ({ period, amount: pesos(value) })),
      byMethod:   { CASH: amountOf('CASH'), CARD: amountOf('CARD'), TRANSFER: amountOf('TRANSFER') },
      byProvider: providers.map((row) => ({ name: row.name, amount: pesos(cents(row.amount)) })),
      byService:  exactShares(services, total).map(({ name, value }) => ({ name, amount: pesos(value) })),
      byConcept:  concepts.map((row) => ({ ...row, amount: pesos(cents(row.amount)) })),
      receivable: pesos(cents(debt?.amount)),
    };
  }

  async activity(db: PrismaClient, timeZone: string, query: ReportSeriesQuery): Promise<ActivityReportDto> {
    const { start, end, days } = rangeOf(query, timeZone);
    const during = { gte: start, lt: end };
    const [statuses, providers, services, hours, newPatients, [seen], daily, started, diagnoses, confidential] = await Promise.all([
      db.appointment.groupBy({ by: ['status'], where: { startsAt: during }, _count: true }),
      db.$queryRaw<ActivityReportDto['byProvider']>`
        SELECT u.first_name || ' ' || u.last_name AS name, pr.specialty, coalesce(a.total, 0) AS appointments, coalesce(a.completed, 0) AS completed,
               coalesce(a.cancelled, 0) AS cancelled, coalesce(a.no_show, 0) AS "noShow", coalesce(e.total, 0) AS encounters
        FROM providers pr JOIN users u ON u.id = pr.user_id
        LEFT JOIN (
          SELECT provider_id, count(*)::int AS total, count(*) FILTER (WHERE status = 'COMPLETED')::int AS completed,
                 count(*) FILTER (WHERE status = 'CANCELLED')::int AS cancelled, count(*) FILTER (WHERE status = 'NO_SHOW')::int AS no_show
          FROM appointments WHERE starts_at >= ${start} AND starts_at < ${end} GROUP BY 1) a ON a.provider_id = pr.id
        LEFT JOIN (
          SELECT provider_id, count(*)::int AS total
          FROM encounters WHERE status <> 'CANCELLED' AND started_at >= ${start} AND started_at < ${end} GROUP BY 1) e ON e.provider_id = pr.id
        WHERE a.total > 0 OR e.total > 0 ORDER BY 3 DESC, 7 DESC, 1`,
      db.$queryRaw<ActivityReportDto['byService']>`
        SELECT s.name, count(*)::int AS appointments FROM appointments a LEFT JOIN services s ON s.id = a.service_id
        WHERE a.status <> 'CANCELLED' AND a.starts_at >= ${start} AND a.starts_at < ${end} GROUP BY s.id ORDER BY 2 DESC`,
      db.$queryRaw<ActivityReportDto['byHour']>`
        SELECT extract(isodow FROM starts_at AT TIME ZONE ${timeZone})::int AS weekday, extract(hour FROM starts_at AT TIME ZONE ${timeZone})::int AS hour,
               count(*)::int AS appointments
        FROM appointments WHERE status <> 'CANCELLED' AND starts_at >= ${start} AND starts_at < ${end} GROUP BY 1, 2 ORDER BY 1, 2`,
      db.patient.count({ where: { createdAt: during, deletedAt: null } }),
      db.$queryRaw<{ seen: number; returning: number }[]>`
        SELECT count(*)::int AS seen, (count(*) FILTER (WHERE first < ${start}))::int AS returning FROM (
          SELECT min(e.started_at) AS first FROM encounters e JOIN patient_specialty_records r ON r.id = e.specialty_record_id
          WHERE e.status <> 'CANCELLED' AND e.started_at < ${end} GROUP BY r.patient_id HAVING max(e.started_at) >= ${start}) patients`,
      db.$queryRaw<DayCount[]>`
        SELECT to_char(starts_at AT TIME ZONE ${timeZone}, 'YYYY-MM-DD') AS day, count(*)::int AS count
        FROM appointments WHERE status <> 'CANCELLED' AND starts_at >= ${start} AND starts_at < ${end} GROUP BY 1`,
      db.$queryRaw<DayCount[]>`
        SELECT to_char(started_at AT TIME ZONE ${timeZone}, 'YYYY-MM-DD') AS day, count(*)::int AS count
        FROM encounters WHERE status <> 'CANCELLED' AND started_at >= ${start} AND started_at < ${end} GROUP BY 1`,
      // El código es opcional: un texto que en otra consulta lleva un solo código se cuenta con él. Mismas reglas que `normalizeSearch`
      db.$queryRaw<ActivityReportDto['byDiagnosis']>`
        WITH found AS (
          SELECT e.id AS encounter_id, r.patient_id, d.cie10_code AS code, d.description,
                 trim(regexp_replace(lower(regexp_replace(normalize(d.description, NFD), '[\\u0300-\\u036f]', '', 'g')), '\\s+', ' ', 'g')) AS text
          FROM encounter_diagnoses d JOIN encounters e ON e.id = d.encounter_id
          JOIN patient_specialty_records r ON r.id = e.specialty_record_id JOIN specialties s ON s.id = r.specialty_id
          WHERE NOT s.confidential AND e.status <> 'CANCELLED' AND e.started_at >= ${start} AND e.started_at < ${end}
        ), coded AS (
          SELECT text, min(code) AS code FROM found WHERE code IS NOT NULL GROUP BY text HAVING count(DISTINCT code) = 1
        ), resolved AS (
          SELECT f.encounter_id, f.patient_id, f.description, f.text, coalesce(f.code, c.code) AS code FROM found f LEFT JOIN coded c ON c.text = f.text
        )
        SELECT code, mode() WITHIN GROUP (ORDER BY description) AS name, count(DISTINCT encounter_id)::int AS encounters, count(DISTINCT patient_id)::int AS patients
        FROM resolved GROUP BY code, CASE WHEN code IS NULL THEN text END ORDER BY 3 DESC, 2`,
      db.encounter.count({ where: { ...NOT_CANCELLED, startedAt: during, specialtyRecord: { specialty: { confidential: true } } } }),
    ]);
    const appointments: ActivityReportDto['appointments'] = { PENDING: 0, CONFIRMED: 0, WAITING: 0, IN_PROGRESS: 0, COMPLETED: 0, CANCELLED: 0, NO_SHOW: 0 };
    for (const row of statuses) appointments[row.status] = row._count;
    const encounters = groupDays(days, query.group, started, (row) => row.count);
    return {
      series: groupDays(days, query.group, daily, (row) => row.count)
        .map(({ period, value }, index) => ({ period, appointments: value, encounters: encounters[index].value })),
      appointments, byProvider: providers, byService: services, byHour: hours, newPatients, byDiagnosis: diagnoses, confidential,
      encounters: encounters.reduce((total, { value }) => total + value, 0),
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

/** Suma los renglones de cada día por día, semana o mes, con los periodos vacíos en cero. */
function groupDays<T extends { day: string }>(days: string[], group: ReportGroup = days.length <= DAILY_LIMIT ? 'day' : 'month', rows: T[], valueOf: (row: T) => number) {
  const keyOf  = (day: string) => (group === 'day' ? day : group === 'month' ? day.slice(0, 7) : weekStart(day, days[0]));
  const totals = new Map<string, number>(days.map((day) => [keyOf(day), 0]));
  for (const row of rows) totals.set(keyOf(row.day), (totals.get(keyOf(row.day)) ?? 0) + valueOf(row));
  return [...totals].map(([period, value]) => ({ period, value }));
}

/** Lunes de la semana de un día o, si cae antes del periodo, el primer día del periodo. */
function weekStart(day: string, first: string): string {
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() - ((date.getUTCDay() + 6) % 7));
  const monday = date.toISOString().slice(0, 10);
  return monday < first ? first : monday;
}

/** Redondea cada parte a centavos; lo que sobre o falte va a la mayor, para que sumen el total. */
function exactShares(rows: { name: string | null; amount: Money }[], total: number) {
  const shares = rows.map(({ name, amount }) => ({ name, value: cents(amount) }));
  if (shares.length > 0) shares[0].value += total - shares.reduce((sum, { value }) => sum + value, 0);
  return shares.filter(({ value }) => value !== 0);
}

function rangeOf({ from, to }: ReportQuery, timeZone: string) {
  const days: string[] = [];
  for (let day = from; day <= to; day = nextDate(day)) days.push(day);
  return { days, start: zonedToUtc(from, '00:00', timeZone), end: zonedToUtc(nextDate(to), '00:00', timeZone) };
}
