import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, type PaymentMethod, type PrismaClient } from '@medicalos/db';
import { PAYMENT_METHODS } from '@medicalos/types';
import type { CashMovementInput, CloseCashInput, OpenCashInput } from '@medicalos/validations';
import { cents, conflict, decimal, pesos } from './money';

const NAME = { select: { firstName: true, lastName: true } } as const;
const SUMMARY = { branch: { select: { id: true, name: true } }, openedBy: NAME, closedBy: NAME } satisfies Prisma.CashSessionInclude;
const DETAIL = {
  ...SUMMARY,
  payments:  { include: { createdBy: NAME, charge: { select: { id: true, folio: true, patient: NAME } } } },
  movements: { include: { createdBy: NAME } },
} satisfies Prisma.CashSessionInclude;
type SummaryRow = Prisma.CashSessionGetPayload<{ include: typeof SUMMARY }>;
type DetailRow  = Prisma.CashSessionGetPayload<{ include: typeof DETAIL }>;
type PersonName = { firstName: string; lastName: string };

export interface CashSessionDto {
  id:             string;
  branch:         { id: string; name: string };
  openedAt:       string;
  openedBy:       PersonName;
  openingAmount:  string;
  closedAt:       string | null;
  closedBy:       PersonName | null;
  /** Al cerrar: lo que debía haber, lo contado y la diferencia (negativa si faltó) */
  expectedAmount: string | null;
  countedAmount:  string | null;
  difference:     string | null;
  closingNotes:   string | null;
}

export interface CashEntryDto {
  at:      string;
  kind:    'PAYMENT' | 'REFUND' | 'IN' | 'OUT';
  method:  PaymentMethod;
  amount:  string;
  concept: string;
  /** Cobro del que sale, en pagos y reembolsos */
  charge:  { id: string; folio: number } | null;
  by:      PersonName;
}

export interface CashSessionDetailDto extends CashSessionDto {
  /** Cobrado menos reembolsado, por forma de pago */
  byMethod:    Record<PaymentMethod, string>;
  movementsIn:  string;
  movementsOut: string;
  /** Efectivo que debe haber ahora (o que debía haber al cerrar) */
  cash:    string;
  entries: CashEntryDto[];
}

const HISTORY_LIMIT = 30;

/** Caja: un turno abierto por sucursal, con sus cobros, entradas, salidas y corte. */
@Injectable()
export class CashService {
  /** Sucursales activas con su caja abierta, y los últimos cortes. */
  async overview(db: PrismaClient) {
    const [branches, open, history] = await Promise.all([
      db.branch.findMany({ where: { isActive: true }, select: { id: true, name: true }, orderBy: { createdAt: 'asc' } }),
      db.cashSession.findMany({ where: { closedAt: null }, include: SUMMARY }),
      db.cashSession.findMany({ where: { closedAt: { not: null } }, include: SUMMARY, orderBy: { closedAt: 'desc' }, take: HISTORY_LIMIT }),
    ]);
    // Una sucursal desactivada con la caja abierta también se muestra, para poder cerrarla
    const all = [...branches, ...open.map((row) => row.branch).filter(({ id }) => !branches.some((branch) => branch.id === id))];
    return {
      branches: all.map((branch) => {
        const session = open.find((row) => row.branchId === branch.id);
        return { ...branch, session: session ? toDto(session) : null };
      }),
      history: history.map(toDto),
    };
  }

  async get(db: PrismaClient, id: string): Promise<CashSessionDetailDto> {
    const row = await db.cashSession.findUnique({ where: { id }, include: DETAIL });
    if (!row) throw new NotFoundException('Cash session not found');
    return toDetail(row);
  }

  async open(db: PrismaClient, userId: string, input: OpenCashInput): Promise<CashSessionDetailDto> {
    const branch = await db.branch.findFirst({ where: { id: input.branchId, isActive: true }, select: { id: true } });
    if (!branch) throw new NotFoundException('Branch not found');
    try {
      const { id } = await db.cashSession.create({
        data: { branchId: branch.id, openingAmount: decimal(cents(input.openingAmount)), openedById: userId }, select: { id: true },
      });
      return await this.get(db, id);
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') throw conflict('CASH_OPEN');
      throw error;
    }
  }

  /** Entrada o salida de efectivo que no es un cobro; no se puede sacar más de lo que hay. */
  async addMovement(db: PrismaClient, userId: string, id: string, input: CashMovementInput): Promise<CashSessionDetailDto> {
    await db.$transaction(async (tx) => {
      const cash = await this.lock(tx, id);
      if (input.kind === 'OUT' && cents(input.amount) > cash) throw conflict('AMOUNT_TOO_HIGH');
      await tx.cashMovement.create({
        data: { cashSessionId: id, kind: input.kind, amount: decimal(cents(input.amount)), concept: input.concept, createdById: userId },
      });
    });
    return this.get(db, id);
  }

  /** Corte: guarda lo que debía haber y lo contado. Una caja cerrada ya no cambia. */
  async close(db: PrismaClient, userId: string, id: string, input: CloseCashInput, now = new Date()): Promise<CashSessionDetailDto> {
    await db.$transaction(async (tx) => {
      const cash = await this.lock(tx, id);
      await tx.cashSession.update({
        where: { id },
        data:  {
          expectedAmount: decimal(cash), countedAmount: decimal(cents(input.countedAmount)), closingNotes: input.notes ?? null,
          closedById: userId, closedAt: now,
        },
      });
    });
    return this.get(db, id);
  }

  /** Bloquea la caja abierta (ningún cobro entra a la vez) y calcula su efectivo, en centavos. */
  private async lock(tx: Prisma.TransactionClient, id: string): Promise<number> {
    await tx.$queryRaw`SELECT id FROM cash_sessions WHERE id = ${id}::uuid FOR UPDATE`;
    const row = await tx.cashSession.findUnique({ where: { id }, include: DETAIL });
    if (!row) throw new NotFoundException('Cash session not found');
    if (row.closedAt) throw conflict('CASH_CLOSED');
    return totals(row).cash;
  }
}

function totals(row: DetailRow) {
  const byMethod = Object.fromEntries(PAYMENT_METHODS.map((method) => [method, 0])) as Record<PaymentMethod, number>;
  for (const payment of row.payments) byMethod[payment.method] += cents(payment.amount) * (payment.refundOfId ? -1 : 1);
  const sum = (kind: 'IN' | 'OUT') => row.movements.filter((item) => item.kind === kind).reduce((total, { amount }) => total + cents(amount), 0);
  const movementsIn = sum('IN'), movementsOut = sum('OUT');
  return { byMethod, movementsIn, movementsOut, cash: cents(row.openingAmount) + byMethod.CASH + movementsIn - movementsOut };
}

function toDto(row: SummaryRow): CashSessionDto {
  const money = (value: Prisma.Decimal | null) => (value === null ? null : pesos(cents(value)));
  return {
    id: row.id, branch: row.branch, openedAt: row.openedAt.toISOString(), openedBy: row.openedBy, openingAmount: pesos(cents(row.openingAmount)),
    closedAt: row.closedAt?.toISOString() ?? null, closedBy: row.closedBy, closingNotes: row.closingNotes,
    expectedAmount: money(row.expectedAmount), countedAmount: money(row.countedAmount),
    difference: row.closedAt ? pesos(cents(row.countedAmount) - cents(row.expectedAmount)) : null,
  };
}

function toDetail(row: DetailRow): CashSessionDetailDto {
  const { byMethod, movementsIn, movementsOut, cash } = totals(row);
  const entries: CashEntryDto[] = [
    ...row.payments.map((payment) => ({
      at: payment.createdAt.toISOString(), kind: payment.refundOfId ? 'REFUND' as const : 'PAYMENT' as const, method: payment.method,
      amount: pesos(cents(payment.amount)), concept: `${payment.charge.patient.firstName} ${payment.charge.patient.lastName}`,
      charge: { id: payment.charge.id, folio: payment.charge.folio }, by: payment.createdBy,
    })),
    ...row.movements.map((item) => ({
      at: item.createdAt.toISOString(), kind: item.kind, method: 'CASH' as const, amount: pesos(cents(item.amount)),
      concept: item.concept, charge: null, by: item.createdBy,
    })),
  ].sort((a, b) => b.at.localeCompare(a.at));
  return {
    ...toDto(row), entries, cash: pesos(cash), movementsIn: pesos(movementsIn), movementsOut: pesos(movementsOut),
    byMethod: { CASH: pesos(byMethod.CASH), CARD: pesos(byMethod.CARD), TRANSFER: pesos(byMethod.TRANSFER) },
  };
}
