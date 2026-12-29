import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, type PaymentMethod, type PrismaClient } from '@medicalos/db';
import type { ChargeStatus } from '@medicalos/types';
import type {
  CancelChargeInput, CreateChargeInput, CreatePaymentInput, CreateRefundInput, ListChargesQuery, UpdateDiscountInput,
} from '@medicalos/validations';
import { resolveBranch } from '../branches/resolve-branch';
import { cents, conflict, decimal, pesos } from './money';

const NAME = { select: { firstName: true, lastName: true } } as const;
const SUMMARY = {
  patient: { select: { id: true, firstName: true, lastName: true } },
  branch:  { select: { id: true, name: true, address: true, phone: true } },
  items:   { orderBy: { position: 'asc' } },
} satisfies Prisma.ChargeInclude;
const DETAIL = {
  ...SUMMARY,
  createdBy: NAME, cancelledBy: NAME, quote: { select: { id: true, folio: true } },
  payments: { include: { createdBy: NAME, refunds: { select: { amount: true } } }, orderBy: { createdAt: 'asc' } },
} satisfies Prisma.ChargeInclude;
type SummaryRow = Prisma.ChargeGetPayload<{ include: typeof SUMMARY }>;
type DetailRow  = Prisma.ChargeGetPayload<{ include: typeof DETAIL }>;
type Tx = Prisma.TransactionClient;
type PersonName = { firstName: string; lastName: string };

/** Montos en pesos, como texto (`"600.00"`). */
export interface ChargeSummaryDto {
  id:            string;
  folio:         number;
  createdAt:     string;
  patient:       PersonName & { id: string };
  appointmentId: string | null;
  /** Conceptos, en una línea */
  concept:       string;
  total:         string;
  paid:          string;
  balance:       string;
  status:        ChargeStatus;
}

export interface PaymentDto {
  id:         string;
  folio:      number;
  /** Pago que reembolsa; `null` si es un pago */
  refundOfId: string | null;
  amount:     string;
  /** Lo que aún se puede reembolsar; `"0.00"` en un reembolso */
  refundable: string;
  method:     PaymentMethod;
  notes:      string | null;
  createdAt:  string;
  createdBy:  PersonName;
}

export interface ChargeDto extends ChargeSummaryDto {
  branch:         { id: string; name: string; address: string | null; phone: string | null };
  items:          { description: string; quantity: number; unitPrice: string; amount: string }[];
  /** Presupuesto del que salió */
  quote:          { id: string; folio: number } | null;
  subtotal:       string;
  discount:       string;
  discountReason: string | null;
  payments:       PaymentDto[];
  createdBy:      PersonName;
  cancelledAt:    string | null;
  cancelledBy:    PersonName | null;
  cancelReason:   string | null;
}

const LIST_LIMIT = 200;
/** Tope de las columnas DECIMAL(10,2) */
const MAX_CENTS = 9_999_999_999;
/** Tope de `charge_items.description` */
const MAX_DESCRIPTION = 200;

/** Cobros: cuentas por cobrar, pagos (también parciales), reembolsos y descuentos. */
@Injectable()
export class ChargesService {
  /** Los más recientes primero; `status=pending`, solo los que deben, los más antiguos primero. */
  async list(db: PrismaClient, query: ListChargesQuery): Promise<ChargeSummaryDto[]> {
    const pending = query.status === 'pending';
    const rows = await db.charge.findMany({
      where: {
        ...(query.patientId ? { patientId: query.patientId } : {}),
        ...(query.appointmentId ? { appointmentId: query.appointmentId } : {}),
        ...(pending ? { cancelledAt: null, paid: { lt: db.charge.fields.total } } : {}),
      },
      include: SUMMARY, orderBy: { createdAt: pending ? 'asc' : 'desc' }, take: LIST_LIMIT,
    });
    return rows.map(toSummary);
  }

  async get(db: PrismaClient, id: string): Promise<ChargeDto> {
    const row = await db.charge.findUnique({ where: { id }, include: DETAIL });
    if (!row) throw new NotFoundException('Charge not found');
    return toDetail(row);
  }

  async create(db: PrismaClient, userId: string, input: CreateChargeInput): Promise<ChargeDto> {
    const target = input.appointmentId ? await this.fromAppointment(db, input.appointmentId) : await this.fromPatient(db, input);
    const items  = await this.priceItems(db, input.items);
    const subtotal = items.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0);
    const discount = cents(input.discount);
    if (subtotal > MAX_CENTS) throw conflict('AMOUNT_TOO_HIGH');
    if (discount > subtotal) throw conflict('DISCOUNT_TOO_HIGH');
    try {
      const { id } = await db.charge.create({
        data: {
          ...target, createdById: userId,
          subtotal: decimal(subtotal), discount: decimal(discount), total: decimal(subtotal - discount),
          discountReason: discount > 0 ? input.discountReason : null,
          items: { create: items.map((item, position) => ({ ...item, unitPrice: decimal(item.unitPrice), position })) },
        },
        select: { id: true },
      });
      return await this.get(db, id);
    } catch (error) {
      if (!(error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002' && target.appointmentId)) throw error;
      throw await this.alreadyCharged(db, { appointmentId: target.appointmentId });
    }
  }

  /** La cuenta de un presupuesto aceptado, con sus conceptos, precios y descuento. Se paga completa o en partes. */
  async createFromQuote(db: PrismaClient, userId: string, quoteId: string): Promise<ChargeDto> {
    const id = await db.$transaction(async (tx) => {
      await lockQuote(tx, quoteId);
      const quote = await tx.quote.findFirst({
        where: { id: quoteId, patient: { deletedAt: null } }, include: { items: { orderBy: { position: 'asc' } } },
      });
      if (!quote) throw new NotFoundException('Quote not found');
      if (quote.cancelledAt || quote.response !== 'ACCEPTED') throw conflict('QUOTE_NOT_ACCEPTED');
      if (await tx.charge.count({ where: { quoteId, cancelledAt: null } }) > 0) throw await this.alreadyCharged(tx, { quoteId });
      const { patientId, branchId, subtotal, discount, discountReason, total } = quote;
      const charge = await tx.charge.create({
        data: {
          quoteId, patientId, branchId, subtotal, discount, discountReason, total, createdById: userId,
          items: {
            create: quote.items.map(({ serviceId, description, detail, quantity, unitPrice, position }) => ({
              serviceId, quantity, unitPrice, position, description: (detail ? `${description} (${detail})` : description).slice(0, MAX_DESCRIPTION),
            })),
          },
        },
        select: { id: true },
      });
      return charge.id;
    });
    return this.get(db, id);
  }

  async pay(db: PrismaClient, userId: string, id: string, input: CreatePaymentInput): Promise<ChargeDto> {
    await db.$transaction(async (tx) => {
      const charge = await this.lock(tx, id);
      const amount = cents(input.amount);
      if (cents(charge.paid) + amount > cents(charge.total)) throw conflict('AMOUNT_TOO_HIGH');
      const cashSessionId = await openSession(tx, charge.branchId, input.method === 'CASH');
      await tx.payment.create({
        data: { chargeId: id, amount: decimal(amount), method: input.method, notes: input.notes ?? null, cashSessionId, createdById: userId },
      });
      await tx.charge.update({ where: { id }, data: { paid: { increment: decimal(amount) } } });
    });
    return this.get(db, id);
  }

  /** Devuelve todo o parte de un pago: la cuenta vuelve a deber ese monto (se ajusta con descuento o cancelando). */
  async refund(db: PrismaClient, userId: string, id: string, input: CreateRefundInput): Promise<ChargeDto> {
    await db.$transaction(async (tx) => {
      const charge  = await this.lock(tx, id);
      const payment = await tx.payment.findFirst({
        where: { id: input.paymentId, chargeId: id, refundOfId: null }, include: { refunds: { select: { amount: true } } },
      });
      if (!payment) throw new NotFoundException('Payment not found');
      const amount = cents(input.amount);
      if (amount > refundable(payment)) throw conflict('AMOUNT_TOO_HIGH');
      const cashSessionId = await openSession(tx, charge.branchId, input.method === 'CASH');
      await tx.payment.create({
        data: {
          chargeId: id, refundOfId: payment.id, amount: decimal(amount), method: input.method, notes: input.reason, cashSessionId, createdById: userId,
        },
      });
      await tx.charge.update({ where: { id }, data: { paid: { decrement: decimal(amount) } } });
    });
    return this.get(db, id);
  }

  /** Cambia el descuento de un cobro; nunca por debajo de lo ya pagado. */
  async updateDiscount(db: PrismaClient, id: string, input: UpdateDiscountInput): Promise<ChargeDto> {
    await db.$transaction(async (tx) => {
      const charge   = await this.lock(tx, id);
      const discount = cents(input.discount);
      const total    = cents(charge.subtotal) - discount;
      if (total < cents(charge.paid)) throw conflict('DISCOUNT_TOO_HIGH');
      await tx.charge.update({
        where: { id }, data: { discount: decimal(discount), total: decimal(total), discountReason: discount > 0 ? input.discountReason : null },
      });
    });
    return this.get(db, id);
  }

  /** Cancela un cobro sin pagos (o con todo reembolsado). */
  async cancel(db: PrismaClient, userId: string, id: string, input: CancelChargeInput, now = new Date()): Promise<ChargeDto> {
    await db.$transaction(async (tx) => {
      const charge = await this.lock(tx, id);
      if (cents(charge.paid) > 0) throw conflict('HAS_PAYMENTS');
      await tx.charge.update({ where: { id }, data: { cancelledAt: now, cancelledById: userId, cancelReason: input.reason } });
    });
    return this.get(db, id);
  }

  /** Bloquea la cuenta: dos pagos a la vez no pueden cobrar de más. */
  private async lock(tx: Tx, id: string) {
    await tx.$queryRaw`SELECT id FROM charges WHERE id = ${id}::uuid FOR UPDATE`;
    const charge = await tx.charge.findUnique({ where: { id } });
    if (!charge) throw new NotFoundException('Charge not found');
    if (charge.cancelledAt) throw conflict('CHARGE_CANCELLED');
    return charge;
  }

  private async fromAppointment(db: PrismaClient, appointmentId: string) {
    const appointment = await db.appointment.findFirst({
      where:  { id: appointmentId, patient: { deletedAt: null } },
      select: { patientId: true, branchId: true },
    });
    if (!appointment) throw new NotFoundException('Appointment not found');
    return { ...appointment, appointmentId };
  }

  private async fromPatient(db: PrismaClient, { patientId, branchId }: CreateChargeInput) {
    const patient = await db.patient.findFirst({ where: { id: patientId, deletedAt: null }, select: { id: true } });
    if (!patient) throw new NotFoundException('Patient not found');
    return { patientId: patient.id, branchId: (await resolveBranch(db, branchId)).id, appointmentId: null };
  }

  private async alreadyCharged(db: Tx, source: { appointmentId: string } | { quoteId: string }) {
    const charge = await db.charge.findFirst({ where: { ...source, cancelledAt: null }, select: { id: true } });
    return conflict('ALREADY_CHARGED', { chargeId: charge?.id });
  }

  /** Nombre y precio de los servicios salen del catálogo, no de quien cobra; para bajar el precio está el descuento. */
  private async priceItems(db: PrismaClient, items: CreateChargeInput['items']) {
    const ids = items.flatMap((item) => ('serviceId' in item ? [item.serviceId] : []));
    const services = ids.length > 0 ? await db.service.findMany({ where: { id: { in: ids }, isActive: true } }) : [];
    return items.map((item) => {
      if (!('serviceId' in item)) return { serviceId: null, description: item.description, unitPrice: cents(item.unitPrice), quantity: item.quantity };
      const service = services.find(({ id }) => id === item.serviceId);
      if (!service) throw conflict('SERVICE_UNAVAILABLE');
      return { serviceId: service.id, description: service.name, unitPrice: cents(service.price), quantity: item.quantity };
    });
  }
}

/** Bloquea el presupuesto: no se cobra dos veces ni se rechaza o cancela mientras se cobra. */
export const lockQuote = (tx: Tx, id: string) => tx.$queryRaw`SELECT id FROM quotes WHERE id = ${id}::uuid FOR UPDATE`;

/** Caja abierta de la sucursal. Se bloquea para que no se cierre mientras se registra el movimiento. */
async function openSession(tx: Tx, branchId: string, required: boolean): Promise<string | null> {
  const [session] = await tx.$queryRaw<{ id: string }[]>`
    SELECT id FROM cash_sessions WHERE branch_id = ${branchId}::uuid AND closed_at IS NULL FOR SHARE`;
  if (!session && required) throw conflict('CASH_CLOSED');
  return session?.id ?? null;
}

const refundable = (payment: { amount: Prisma.Decimal; refunds: { amount: Prisma.Decimal }[] }) =>
  cents(payment.amount) - payment.refunds.reduce((sum, { amount }) => sum + cents(amount), 0);

export function statusOf({ cancelledAt, paid, total }: { cancelledAt: Date | null; paid: Prisma.Decimal; total: Prisma.Decimal }): ChargeStatus {
  if (cancelledAt) return 'CANCELLED';
  if (cents(paid) >= cents(total)) return 'PAID';
  return cents(paid) > 0 ? 'PARTIAL' : 'PENDING';
}

function toSummary(row: SummaryRow): ChargeSummaryDto {
  return {
    id: row.id, folio: row.folio, createdAt: row.createdAt.toISOString(), patient: row.patient, appointmentId: row.appointmentId,
    concept: row.items.map((item) => item.description).join(', '),
    total: pesos(cents(row.total)), paid: pesos(cents(row.paid)),
    balance: pesos(row.cancelledAt ? 0 : cents(row.total) - cents(row.paid)), status: statusOf(row),
  };
}

function toDetail(row: DetailRow): ChargeDto {
  return {
    ...toSummary(row),
    branch: row.branch, quote: row.quote,
    items: row.items.map(({ description, quantity, unitPrice }) => ({
      description, quantity, unitPrice: pesos(cents(unitPrice)), amount: pesos(cents(unitPrice) * quantity),
    })),
    subtotal: pesos(cents(row.subtotal)), discount: pesos(cents(row.discount)), discountReason: row.discountReason,
    payments: row.payments.map((payment) => ({
      id: payment.id, folio: payment.folio, refundOfId: payment.refundOfId, amount: pesos(cents(payment.amount)),
      refundable: pesos(payment.refundOfId ? 0 : refundable(payment)), method: payment.method, notes: payment.notes,
      createdAt: payment.createdAt.toISOString(), createdBy: payment.createdBy,
    })),
    createdBy: row.createdBy, cancelledAt: row.cancelledAt?.toISOString() ?? null, cancelledBy: row.cancelledBy, cancelReason: row.cancelReason,
  };
}
