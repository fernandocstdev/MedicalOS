import { ConflictException, ForbiddenException, NotFoundException, type ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Prisma, type PrismaClient } from '@medicalos/db';
import type { UserRoleName } from '@medicalos/types';
import { RolesGuard } from '../auth/roles.guard';
import { CashController } from './cash.controller';
import { CashService } from './cash.service';
import { ChargesController } from './charges.controller';
import { ChargesService, statusOf } from './charges.service';

const NOW = new Date('2026-12-10T16:00:00Z');
const D = (value: string) => new Prisma.Decimal(value);
const ana = { firstName: 'Ana', lastName: 'Ruiz' };
const codeOf = async (promise: Promise<unknown>) => {
  const error = await promise.then(() => { throw new Error('debió fallar'); }, (e: unknown) => e);
  if (!(error instanceof ConflictException)) throw error;
  return (error.getResponse() as { code: string }).code;
};

function chargeDb(overrides: object = {}, { session = true, refunds = [] as string[] } = {}) {
  const row = {
    id: 'c1', folio: 1, patientId: 'p1', branchId: 'b1', appointmentId: 'a1', subtotal: D('600.00'), discount: D('0'), discountReason: null,
    total: D('600.00'), paid: D('0.10'), createdAt: NOW, cancelledAt: null, cancelReason: null, cancelledBy: null, createdBy: ana,
    patient: { id: 'p1', ...ana }, branch: { id: 'b1', name: 'Centro', address: null, phone: null },
    items: [{ description: 'Consulta', quantity: 1, unitPrice: D('600.00') }], payments: [], ...overrides,
  };
  const db = {
    charge: {
      findUnique: jest.fn().mockResolvedValue(row), findFirst: jest.fn().mockResolvedValue({ id: 'c1' }),
      create: jest.fn().mockResolvedValue({ id: 'c1' }), update: jest.fn(),
    },
    payment: {
      findFirst: jest.fn().mockResolvedValue({ id: 'pay1', amount: D('300.00'), refunds: refunds.map((amount) => ({ amount: D(amount) })) }),
      create: jest.fn(),
    },
    appointment: { findFirst: jest.fn().mockResolvedValue({ patientId: 'p1', branchId: 'b1' }) },
    patient: { findFirst: jest.fn().mockResolvedValue({ id: 'p1' }) },
    service: { findMany: jest.fn().mockResolvedValue([{ id: 's1', name: 'Limpieza', price: D('850.50') }]) },
    $queryRaw: jest.fn().mockResolvedValue(session ? [{ id: 'caja' }] : []),
    $transaction: jest.fn(),
  };
  db.$transaction.mockImplementation((run: (tx: unknown) => unknown) => run(db));
  return { db, client: db as unknown as PrismaClient };
}

const charges = new ChargesService();
const base = { appointmentId: 'a1', discount: 0 };

describe('ChargesService', () => {
  it('toma nombre y precio del catálogo y suma en centavos', async () => {
    const { db, client } = chargeDb();
    await charges.create(client, 'u1', {
      ...base, discount: 100.1, discountReason: 'Cortesía',
      items: [{ serviceId: 's1', quantity: 2 }, { description: 'Material', unitPrice: 0.1, quantity: 3 }],
    });
    const { data } = db.charge.create.mock.calls[0][0];
    expect([data.subtotal, data.discount, data.total].map(String)).toEqual(['1701.3', '100.1', '1601.2']);
    expect(data.items.create[0]).toMatchObject({ description: 'Limpieza', serviceId: 's1' });
    expect(data).toMatchObject({ patientId: 'p1', branchId: 'b1', appointmentId: 'a1' });
  });

  it('rechaza descuento mayor que el subtotal, servicio inactivo y cita ya cobrada', async () => {
    const items = [{ description: 'X', unitPrice: 10, quantity: 1 }];
    expect(await codeOf(charges.create(chargeDb().client, 'u1', { ...base, items, discount: 11, discountReason: 'x' }))).toBe('DISCOUNT_TOO_HIGH');
    expect(await codeOf(charges.create(chargeDb().client, 'u1', { ...base, items: [{ serviceId: 'otro', quantity: 1 }] }))).toBe('SERVICE_UNAVAILABLE');
    const taken = chargeDb();
    taken.db.charge.create.mockRejectedValue(new Prisma.PrismaClientKnownRequestError('x', { code: 'P2002', clientVersion: '5' }));
    expect(await codeOf(charges.create(taken.client, 'u1', { ...base, items }))).toBe('ALREADY_CHARGED');
  });

  it('cobra hasta el saldo exacto y ni un centavo más', async () => {
    const { db, client } = chargeDb();
    await charges.pay(client, 'u1', 'c1', { amount: 599.9, method: 'CASH' });
    expect(db.payment.create.mock.calls[0][0].data).toMatchObject({ cashSessionId: 'caja', method: 'CASH' });
    expect(await codeOf(charges.pay(client, 'u1', 'c1', { amount: 599.91, method: 'CARD' }))).toBe('AMOUNT_TOO_HIGH');
  });

  it('efectivo exige caja abierta; tarjeta no', async () => {
    const { db, client } = chargeDb({}, { session: false });
    expect(await codeOf(charges.pay(client, 'u1', 'c1', { amount: 1, method: 'CASH' }))).toBe('CASH_CLOSED');
    await charges.pay(client, 'u1', 'c1', { amount: 1, method: 'CARD' });
    expect(db.payment.create.mock.calls[0][0].data.cashSessionId).toBeNull();
  });

  it('reembolsa solo lo que queda de ese pago', async () => {
    const { db, client } = chargeDb({ paid: D('300') }, { refunds: ['100.00'] });
    const input = { paymentId: 'pay1', method: 'CARD' as const, reason: 'Error' };
    expect(await codeOf(charges.refund(client, 'u1', 'c1', { ...input, amount: 200.01 }))).toBe('AMOUNT_TOO_HIGH');
    await charges.refund(client, 'u1', 'c1', { ...input, amount: 200 });
    expect(db.payment.create.mock.calls[0][0].data).toMatchObject({ refundOfId: 'pay1', notes: 'Error' });
    db.payment.findFirst.mockResolvedValue(null);
    await expect(charges.refund(client, 'u1', 'c1', { ...input, amount: 1 })).rejects.toBeInstanceOf(NotFoundException);
  });

  it('el descuento no baja de lo pagado; no se cancela con pagos; cancelado ya no cambia', async () => {
    const paid = chargeDb({ paid: D('500') });
    expect(await codeOf(charges.updateDiscount(paid.client, 'c1', { discount: 100.01, discountReason: 'x' }))).toBe('DISCOUNT_TOO_HIGH');
    expect(await codeOf(charges.cancel(paid.client, 'u1', 'c1', { reason: 'x' }))).toBe('HAS_PAYMENTS');
    const cancelled = chargeDb({ cancelledAt: NOW });
    expect(await codeOf(charges.pay(cancelled.client, 'u1', 'c1', { amount: 1, method: 'CARD' }))).toBe('CHARGE_CANCELLED');
  });

  it('estado según lo pagado', () => {
    const status = (paid: string, total: string, cancelledAt: Date | null = null) => statusOf({ paid: D(paid), total: D(total), cancelledAt });
    expect([status('0', '10'), status('3', '10'), status('10', '10'), status('0', '0'), status('0', '10', NOW)])
      .toEqual(['PENDING', 'PARTIAL', 'PAID', 'PAID', 'CANCELLED']);
  });
});

describe('CashService', () => {
  const payment = (amount: string, method: string, refundOfId: string | null = null) =>
    ({ amount: D(amount), method, refundOfId, createdAt: NOW, createdBy: ana, charge: { id: 'c1', folio: 1, patient: ana } });
  function cashDb(closedAt: Date | null = null) {
    const row = {
      id: 'caja', branchId: 'b1', branch: { id: 'b1', name: 'Centro' }, openingAmount: D('500'), openedAt: NOW, openedBy: ana, closedAt, closedBy: null,
      expectedAmount: null, countedAmount: null, closingNotes: null,
      payments: [payment('600.10', 'CASH'), payment('100', 'CASH', 'x'), payment('300', 'CARD')],
      movements: [{ kind: 'IN', amount: D('50'), concept: 'Cambio', createdAt: NOW, createdBy: ana }, { kind: 'OUT', amount: D('200.20'), concept: 'Papelería', createdAt: NOW, createdBy: ana }],
    };
    const db = {
      cashSession: { findUnique: jest.fn().mockResolvedValue(row), update: jest.fn() },
      cashMovement: { create: jest.fn() }, $queryRaw: jest.fn(), $transaction: jest.fn(),
    };
    db.$transaction.mockImplementation((run: (tx: unknown) => unknown) => run(db));
    return { db, client: db as unknown as PrismaClient };
  }
  const cash = new CashService();

  it('efectivo = fondo + cobros − reembolsos + entradas − salidas; la tarjeta va aparte', async () => {
    expect(await cash.get(cashDb().client, 'caja')).toMatchObject({ cash: '849.90', byMethod: { CASH: '500.10', CARD: '300.00', TRANSFER: '0.00' } });
  });

  it('el corte guarda lo esperado y lo contado', async () => {
    const { db, client } = cashDb();
    await cash.close(client, 'u1', 'caja', { countedAmount: 840 }, NOW);
    const { data } = db.cashSession.update.mock.calls[0][0];
    expect([String(data.expectedAmount), String(data.countedAmount)]).toEqual(['849.9', '840']);
  });

  it('no saca más de lo que hay ni cambia una caja cerrada', async () => {
    const out = { kind: 'OUT' as const, concept: 'x' };
    expect(await codeOf(cash.addMovement(cashDb().client, 'u1', 'caja', { ...out, amount: 849.91 }))).toBe('AMOUNT_TOO_HIGH');
    await cash.addMovement(cashDb().client, 'u1', 'caja', { ...out, amount: 849.9 });
    expect(await codeOf(cash.close(cashDb(NOW).client, 'u1', 'caja', { countedAmount: 1 }))).toBe('CASH_CLOSED');
  });
});

/** Debe coincidir con docs/arquitectura/autenticacion-y-permisos.md */
describe('Permisos de cobros y caja', () => {
  const guard = new RolesGuard(new Reflector());
  const roles: UserRoleName[] = ['CLINIC_ADMIN', 'DOCTOR', 'RECEPTIONIST', 'ASSISTANT', 'NURSE', 'ACCOUNTANT'];
  const READ: UserRoleName[] = ['CLINIC_ADMIN', 'RECEPTIONIST', 'ACCOUNTANT'];
  const WRITE: UserRoleName[] = ['CLINIC_ADMIN', 'RECEPTIONIST'];
  const ADMIN: UserRoleName[] = ['CLINIC_ADMIN'];
  const handlers: [string, object, unknown, UserRoleName[]][] = [
    ...([['list', READ], ['get', READ], ['create', WRITE], ['pay', WRITE], ['refund', ADMIN], ['updateDiscount', ADMIN], ['cancel', ADMIN]] as const)
      .map(([name, allowed]) => [name, ChargesController, ChargesController.prototype[name], allowed] as [string, object, unknown, UserRoleName[]]),
    ...([['overview', READ], ['get', READ], ['open', WRITE], ['addMovement', WRITE], ['close', WRITE]] as const)
      .map(([name, allowed]) => [`caja.${name}`, CashController, CashController.prototype[name], allowed] as [string, object, unknown, UserRoleName[]]),
  ];
  it.each(handlers)('%s', (_name, controller, handler, allowed) => {
    for (const role of roles) {
      const ctx = {
        getHandler: () => handler, getClass: () => controller, switchToHttp: () => ({ getRequest: () => ({ context: { user: { role } } }) }),
      } as unknown as ExecutionContext;
      if (allowed.includes(role)) expect(guard.canActivate(ctx)).toBe(true);
      else expect(() => guard.canActivate(ctx)).toThrow(ForbiddenException);
    }
  });
});
