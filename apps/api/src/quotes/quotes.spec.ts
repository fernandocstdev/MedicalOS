import { ForbiddenException, NotFoundException, type ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Prisma, type PrismaClient } from '@medicalos/db';
import type { UserRoleName } from '@medicalos/types';
import type { CreateQuoteInput } from '@medicalos/validations';
import { ChargesService } from '../billing/charges.service';
import { RolesGuard } from '../auth/roles.guard';
import type { StorageService } from '../storage/storage.service';
import { QuotesController } from './quotes.controller';
import { exportQuotes, QuotesService, quoteStatus } from './quotes.service';

const TZ  = 'America/Mexico_City';
// 20 de diciembre a las 22:00 en la clínica: en UTC ya es 21
const NOW = new Date('2026-12-21T04:00:00Z');
const D = (value: string) => new Prisma.Decimal(value);
const day = (date: string) => new Date(`${date}T00:00:00Z`);
const eva = { firstName: 'Eva', lastName: 'Paz' };
const ADMIN   = { id: 'u-admin', role: 'CLINIC_ADMIN' as const };
const DENTIST = { id: 'u-den', role: 'DOCTOR' as const };
const FRONT   = { id: 'u-rec', role: 'RECEPTIONIST' as const };
const tenant  = { name: 'Clínica', logoKey: 'clinics/t/logo/1', timezone: TZ };
const provider = (id: string, userId: string, specialty = 'Odontología') => ({ id, userId, specialty, licenseNumber: '123', degreeInstitution: 'UNAM', user: eva });
const entry = (id: string, tooth: number, condition = 'RESTORATION', surface: string | null = null) => ({ id, tooth, condition, surface, status: 'PLANNED', quoteItems: [] as object[] });
const ENTRIES = [entry('e1', 36, 'RESTORATION', 'OCCLUSAL'), entry('e2', 36, 'RESTORATION', 'MESIAL'), entry('e3', 11, 'CROWN')];
const codeOf = async (promise: Promise<unknown>) => {
  const error = await promise.then(() => { throw new Error('debió fallar'); }, (e: { getResponse(): { code?: string } }) => e);
  return error.getResponse().code;
};

function setup({ quote = {}, providers = [provider('prov1', 'u-den')], entries = ENTRIES } = {}) {
  const row = {
    id: 'q1', folio: 7, patientId: 'p1', createdAt: NOW, validUntil: day('2026-12-20'), response: null, respondedAt: null, respondedBy: null,
    cancelledAt: null, cancelledBy: null, cancelReason: null, subtotal: D('1500'), discount: D('0'), discountReason: null, total: D('1500'), notes: null, createdBy: eva,
    letterhead: { clinicName: 'Clínica', logoKey: 'clinics/t/logo/1' }, provider: { userId: 'u-den', user: eva }, charges: [] as object[],
    items: [{ description: 'Resina', detail: 'Obturación oclusal, pieza 36', quantity: 1, unitPrice: D('1500') }], ...quote,
  };
  const db = {
    patient:  { findFirst: jest.fn().mockResolvedValue({ ...eva, dateOfBirth: day('1990-01-02'), sex: 'FEMALE' }) },
    provider: { findMany: jest.fn().mockResolvedValue(providers) },
    branch:   { findMany: jest.fn().mockResolvedValue([{ id: 'b1', name: 'Centro', address: 'Calle 1', phone: null }]) },
    service:  { findMany: jest.fn().mockResolvedValue([{ id: 's1', name: 'Resina' }]) },
    dentalChartEntry: { findMany: jest.fn().mockImplementation(({ where }: { where: { id?: { in: string[] } } }) => Promise.resolve(entries.filter(({ id }) => !where.id || where.id.in.includes(id)))) },
    quote: {
      findFirst: jest.fn().mockResolvedValue(row), findMany: jest.fn().mockResolvedValue([row]),
      create: jest.fn().mockResolvedValue({ id: 'q1' }), updateMany: jest.fn().mockResolvedValue({ count: 1 }),
    },
    charge: {
      count: jest.fn().mockResolvedValue(0), findFirst: jest.fn().mockResolvedValue({ id: 'c1' }), create: jest.fn().mockResolvedValue({ id: 'c1' }),
      findUnique: jest.fn().mockResolvedValue({
        id: 'c1', folio: 1, createdAt: NOW, patient: { id: 'p1', ...eva }, items: [], payments: [], total: D('1500'), paid: D('0'), subtotal: D('1500'), discount: D('0'),
        cancelledAt: null, quote: { id: 'q1', folio: 7 },
      }),
    },
    $queryRaw: jest.fn(),
    $transaction: jest.fn(),
  };
  db.$transaction.mockImplementation((run: (tx: unknown) => unknown) => run(db));
  return { db, client: db as unknown as PrismaClient };
}

const storage = { enabled: true, downloadUrl: jest.fn().mockResolvedValue('https://archivos/logo') };
const service = new QuotesService(storage as unknown as StorageService);
const item = { entryIds: [] as string[], unitPrice: 100, quantity: 1 };
const input = (change: Partial<CreateQuoteInput> = {}): CreateQuoteInput =>
  ({ items: [{ ...item, description: 'Limpieza' }], discount: 0, validUntil: '2027-01-19', ...change });

describe('QuotesService: crear', () => {
  it('usa el nombre del catálogo, describe las piezas y suma en centavos', async () => {
    const { db, client } = setup();
    await service.create(client, tenant, ADMIN, 'p1', input({
      items: [
        { ...item, serviceId: 's1', entryIds: ['e1', 'e2'], unitPrice: 1200.1 },
        { ...item, entryIds: ['e3'], unitPrice: 4500 },
        { ...item, description: 'Radiografía', unitPrice: 0.1, quantity: 3 },
      ],
      discount: 100.4, discountReason: 'Cortesía',
    }), NOW);
    const { data } = db.quote.create.mock.calls[0][0];
    expect([data.subtotal, data.discount, data.total].map(String)).toEqual(['5700.4', '100.4', '5600']);
    expect(data.items.create).toMatchObject([
      { description: 'Resina', detail: 'Obturación mesial, oclusal, pieza 36', serviceId: 's1', position: 0, entries: { create: [{ dentalEntryId: 'e1' }, { dentalEntryId: 'e2' }] } },
      { description: 'Corona, pieza 11', detail: null, serviceId: null },
      { description: 'Radiografía', detail: null, quantity: 3 },
    ]);
    expect(data).toMatchObject({ providerId: 'prov1', branchId: 'b1', createdById: 'u-admin', validUntil: day('2027-01-19') });
    expect(data.letterhead).toMatchObject({ clinicName: 'Clínica', logoKey: 'clinics/t/logo/1', provider: { licenseNumber: '123' }, patient: eva });
  });

  it('solo cubre tratamientos por hacer de ese paciente, uno por concepto', async () => {
    const { db, client } = setup();
    expect(await codeOf(service.create(client, tenant, DENTIST, 'p1', input({ items: [{ ...item, entryIds: ['otro'] }] }), NOW))).toBe('ENTRY_NOT_PLANNED');
    expect(db.dentalChartEntry.findMany.mock.calls[0][0].where).toMatchObject({ patientId: 'p1', status: 'PLANNED', closedAt: null });
    await expect(service.create(client, tenant, DENTIST, 'p1', input({ items: [{ ...item, entryIds: ['e1', 'e3'] }] }), NOW)).rejects.toMatchObject({ status: 400 });
    expect(await codeOf(service.create(client, tenant, DENTIST, 'p1', input({ items: [{ ...item, serviceId: 'otro' }] }), NOW))).toBe('SERVICE_UNAVAILABLE');
    expect(db.quote.create).not.toHaveBeenCalled();
  });

  it('el descuento es solo del administrador y no supera el subtotal', async () => {
    const { client } = setup();
    const discount = { discount: 101, discountReason: 'x' };
    expect(await codeOf(service.create(client, tenant, DENTIST, 'p1', input(discount), NOW))).toBe('DISCOUNT_FORBIDDEN');
    expect(await codeOf(service.create(client, tenant, ADMIN, 'p1', input(discount), NOW))).toBe('DISCOUNT_TOO_HIGH');
  });

  it('la vigencia va de hoy, en la hora de la clínica, a un año', async () => {
    const { client } = setup();
    const create = (validUntil: string) => service.create(client, tenant, DENTIST, 'p1', input({ validUntil }), NOW);
    await expect(create('2026-12-20')).resolves.toBeDefined();
    await expect(create('2027-12-20')).resolves.toBeDefined();
    expect(await codeOf(create('2026-12-19'))).toBe('INVALID_VALIDITY');
    expect(await codeOf(create('2027-12-21'))).toBe('INVALID_VALIDITY');
  });

  it('lo firma un dentista: el médico, él mismo; el administrador elige si hay varios', async () => {
    const { db, client } = setup();
    await service.create(client, tenant, DENTIST, 'p1', input(), NOW);
    expect(db.provider.findMany.mock.calls[0][0].where).toEqual({ user: { isActive: true }, userId: 'u-den' });

    const other = setup({ providers: [provider('prov2', 'u-doc', 'Pediatría')] });
    expect(await codeOf(service.create(other.client, tenant, { id: 'u-doc', role: 'DOCTOR' }, 'p1', input(), NOW))).toBe('NOT_DENTAL');

    const many = setup({ providers: [provider('prov1', 'u-den'), provider('prov2', 'u-end', 'Endodoncia')] });
    expect(await codeOf(service.create(many.client, tenant, ADMIN, 'p1', input(), NOW))).toBe('PROVIDER_REQUIRED');
    await service.create(many.client, tenant, ADMIN, 'p1', input({ providerId: 'prov2' }), NOW);
    expect(many.db.quote.create.mock.calls[0][0].data.providerId).toBe('prov2');
    expect(await codeOf(service.create(many.client, tenant, ADMIN, 'p1', input({ providerId: 'ajeno' }), NOW))).toBe('NOT_DENTAL');
  });

  it('propone lo por hacer junto por pieza y avisa si ya está en otro', async () => {
    const quoted = { ...ENTRIES[2], quoteItems: [{ quoteItem: { quote: { folio: 3 } } }, { quoteItem: { quote: { folio: 5 } } }] };
    const { client } = setup({ entries: [ENTRIES[0], ENTRIES[1], quoted] });
    const { planned, providers } = await service.options(client, DENTIST, 'p1');
    expect(planned).toEqual([
      { entryIds: ['e3'], condition: 'CROWN', text: 'Corona, pieza 11', quotedIn: 5 },
      { entryIds: ['e1', 'e2'], condition: 'RESTORATION', text: 'Obturación mesial, oclusal, pieza 36', quotedIn: null },
    ]);
    expect(providers).toEqual([{ id: 'prov1', ...eva }]);
  });
});

describe('QuotesService: respuesta y cancelación', () => {
  it('vence al terminar su último día en la clínica', async () => {
    const { client } = setup();
    expect((await service.get(client, TZ, FRONT, 'q1', NOW)).status).toBe('PENDING');
    const next = new Date('2026-12-21T06:00:00Z');
    expect(await service.get(client, TZ, FRONT, 'q1', next)).toMatchObject({ status: 'EXPIRED', canRespond: false });
    expect(await codeOf(service.respond(client, TZ, FRONT, 'q1', 'ACCEPTED', next))).toBe('QUOTE_EXPIRED');
  });

  it('en la lista, cada concepto se nombra una vez', async () => {
    const resina = { description: 'Resina', detail: null, quantity: 1, unitPrice: D('900') };
    const [quote] = await service.listByPatient(setup({ quote: { items: [resina, { ...resina, description: 'Corona' }, resina] } }).client, TZ, FRONT, 'p1', NOW);
    expect(quote.concept).toBe('Resina, Corona');
  });

  it('lo aceptado sigue aceptado después de vencer; cancelado gana a todo', () => {
    const status = (row: object) => quoteStatus({ cancelledAt: null, response: null, validUntil: day('2026-12-20'), ...row }, '2027-02-01');
    expect([status({}), status({ response: 'ACCEPTED' }), status({ response: 'REJECTED' }), status({ response: 'ACCEPTED', cancelledAt: NOW })])
      .toEqual(['EXPIRED', 'ACCEPTED', 'REJECTED', 'CANCELLED']);
  });

  it('Recepción registra la respuesta; cancelado ya no la admite', async () => {
    const { db, client } = setup();
    await service.respond(client, TZ, FRONT, 'q1', 'ACCEPTED', NOW);
    expect(db.quote.updateMany).toHaveBeenCalledWith({
      where: { id: 'q1', cancelledAt: null }, data: { response: 'ACCEPTED', respondedAt: NOW, respondedById: 'u-rec' },
    });
    expect(await codeOf(service.respond(setup({ quote: { cancelledAt: NOW } }).client, TZ, FRONT, 'q1', 'ACCEPTED', NOW))).toBe('QUOTE_CANCELLED');
    db.quote.updateMany.mockResolvedValue({ count: 0 });
    expect(await codeOf(service.respond(client, TZ, FRONT, 'q1', 'REJECTED', NOW))).toBe('QUOTE_CANCELLED');
  });

  it('lo cancela su dentista o el administrador, una sola vez', async () => {
    const { client } = setup();
    await expect(service.cancel(client, TZ, DENTIST, 'q1', { reason: 'Error' }, NOW)).resolves.toBeDefined();
    await expect(service.cancel(client, TZ, ADMIN, 'q1', { reason: 'Error' }, NOW)).resolves.toBeDefined();
    expect(await codeOf(service.cancel(client, TZ, { id: 'u-otro', role: 'DOCTOR' }, 'q1', { reason: 'x' }, NOW))).toBe('NOT_YOUR_QUOTE');
    expect(await codeOf(service.cancel(setup({ quote: { cancelledAt: NOW } }).client, TZ, ADMIN, 'q1', { reason: 'x' }, NOW))).toBe('QUOTE_CANCELLED');
  });

  it('no encuentra los de un paciente dado de baja', async () => {
    const { db, client } = setup();
    db.quote.findFirst.mockResolvedValue(null);
    await expect(service.get(client, TZ, ADMIN, 'q1', NOW)).rejects.toThrow(NotFoundException);
    expect(db.quote.findFirst.mock.calls[0][0].where).toEqual({ id: 'q1', patient: { deletedAt: null } });
  });

  it('el membrete sale con el logotipo de cuando se hizo', async () => {
    expect((await service.get(setup().client, TZ, FRONT, 'q1', NOW)).letterhead).toEqual({ clinicName: 'Clínica', logoUrl: 'https://archivos/logo' });
  });

  it('va en la copia de datos del paciente', async () => {
    expect(await exportQuotes(setup({ quote: { response: 'REJECTED' } }).client, 'p1')).toEqual([
      { folio: 7, createdAt: NOW.toISOString(), concept: 'Resina (Obturación oclusal, pieza 36)', total: '1500.00', validUntil: '2026-12-20', status: 'REJECTED' },
    ]);
  });
});

describe('Cobro de presupuestos', () => {
  const charges  = new ChargesService();
  const accepted = { response: 'ACCEPTED', branchId: 'b1', discount: D('100'), discountReason: 'Cortesía', total: D('1400') };
  const charged  = { ...accepted, charges: [{ id: 'c1', total: D('1400'), paid: D('400.10'), cancelledAt: null }] };

  it('abre una cuenta con los conceptos, las piezas y el descuento del presupuesto', async () => {
    const { db, client } = setup({ quote: { ...accepted, items: [{ serviceId: 's1', description: 'Resina', detail: `Obturación ${'x'.repeat(250)}`, quantity: 1, unitPrice: D('1500'), position: 0 }] } });
    expect((await charges.createFromQuote(client, 'u-rec', 'q1')).quote).toEqual({ id: 'q1', folio: 7 });
    expect(db.$queryRaw).toHaveBeenCalled();
    const { data } = db.charge.create.mock.calls[0][0];
    expect(data).toMatchObject({ quoteId: 'q1', patientId: 'p1', branchId: 'b1', createdById: 'u-rec', discountReason: 'Cortesía' });
    expect([data.subtotal, data.discount, data.total].map(String)).toEqual(['1500', '100', '1400']);
    expect(data.items.create[0]).toMatchObject({ serviceId: 's1', position: 0 });
    expect(data.items.create[0].description).toHaveLength(200);
  });

  it('solo si está aceptado, y una vez', async () => {
    for (const quote of [{}, { response: 'REJECTED' }, { ...accepted, cancelledAt: NOW }]) {
      expect(await codeOf(charges.createFromQuote(setup({ quote }).client, 'u-rec', 'q1'))).toBe('QUOTE_NOT_ACCEPTED');
    }
    const { db, client } = setup({ quote: accepted });
    db.charge.count.mockResolvedValue(1);
    await expect(charges.createFromQuote(client, 'u-rec', 'q1')).rejects.toMatchObject({ response: { code: 'ALREADY_CHARGED', chargeId: 'c1' } });
    expect(db.charge.create).not.toHaveBeenCalled();
  });

  it('dice cuánto falta a quien ve cobros; al dentista, solo que ya se cobra', async () => {
    const { client } = setup({ quote: charged });
    expect(await service.get(client, TZ, FRONT, 'q1', NOW)).toMatchObject({
      charged: true, canRespond: false, charge: { id: 'c1', status: 'PARTIAL', paid: '400.10', balance: '999.90' },
    });
    expect(await service.get(client, TZ, DENTIST, 'q1', NOW)).toMatchObject({ charged: true, canCancel: false, charge: null });
  });

  it('con cobro no cambia la respuesta ni se cancela, aunque se cobre en ese momento', async () => {
    const { client } = setup({ quote: charged });
    expect(await codeOf(service.respond(client, TZ, FRONT, 'q1', 'REJECTED', NOW))).toBe('QUOTE_CHARGED');
    expect(await codeOf(service.cancel(client, TZ, ADMIN, 'q1', { reason: 'x' }, NOW))).toBe('QUOTE_CHARGED');
    const race = setup({ quote: accepted });
    race.db.charge.count.mockResolvedValue(1);
    expect(await codeOf(service.cancel(race.client, TZ, ADMIN, 'q1', { reason: 'x' }, NOW))).toBe('QUOTE_CHARGED');
    expect(race.db.quote.updateMany).not.toHaveBeenCalled();
  });
});

describe('Permisos de presupuestos', () => {
  const guard = new RolesGuard(new Reflector());
  const roles: UserRoleName[] = ['CLINIC_ADMIN', 'DOCTOR', 'RECEPTIONIST', 'ASSISTANT', 'NURSE', 'ACCOUNTANT'];
  const write = ['options', 'create', 'cancel'] as const;
  const read  = ['list', 'get', 'accept', 'reject'] as const;
  const billing = ['toCharge', 'charge'] as const;
  it.each([...read, ...write, ...billing].flatMap((h) => roles.map((r) => [h, r] as const)))('%s con rol %s', (handler, role) => {
    const ctx = {
      getHandler: () => QuotesController.prototype[handler], getClass: () => QuotesController,
      switchToHttp: () => ({ getRequest: () => ({ context: { user: { role } } }) }),
    } as unknown as ExecutionContext;
    const allowed = (billing as readonly string[]).includes(handler) ? ['CLINIC_ADMIN', 'RECEPTIONIST']
      : ['CLINIC_ADMIN', 'DOCTOR', ...((read as readonly string[]).includes(handler) ? ['RECEPTIONIST'] : [])];
    if (allowed.includes(role)) expect(guard.canActivate(ctx)).toBe(true);
    else expect(() => guard.canActivate(ctx)).toThrow(ForbiddenException);
  });
});
