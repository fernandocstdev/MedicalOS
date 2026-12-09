import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { Prisma, type PrismaClient } from '@medicalos/db';
import { ServicesService, serviceForProvider } from './services.service';

const ID       = '55555555-2b4a-4c3e-9f3a-1a2b3c4d5e6f';
const PROVIDER = '7d1f0c0e-2b4a-4c3e-9f3a-1a2b3c4d5e6f';
const OTHER    = '8d1f0c0e-2b4a-4c3e-9f3a-1a2b3c4d5e6f';
const NOW      = new Date('2026-12-08T18:00:00Z');

const row = (overrides: Record<string, unknown> = {}) => ({
  id: ID, name: 'Limpieza dental', description: null, durationMinutes: 45, price: new Prisma.Decimal('600'),
  isActive: true, createdAt: NOW, updatedAt: NOW, providers: [{ providerId: PROVIDER }],
  ...overrides,
});

function mockDb() {
  const serviceModel = {
    findMany:   jest.fn().mockResolvedValue([row()]),
    findUnique: jest.fn().mockResolvedValue({ id: ID }),
    findFirst:  jest.fn().mockResolvedValue(null),
    create:     jest.fn().mockImplementation(({ data }) => Promise.resolve(row({ ...data, providers: data.providers.create }))),
    update:     jest.fn().mockImplementation(({ data }) => Promise.resolve(row(data.providers ? { ...data, providers: data.providers.create } : data))),
  };
  const provider = { count: jest.fn().mockImplementation(({ where }) => Promise.resolve(where.id.in.length)) };
  const db = { service: serviceModel, provider } as unknown as PrismaClient;
  return { db, service: serviceModel, provider };
}

const services = new ServicesService();
const input = { name: 'Limpieza dental', description: null, durationMinutes: 45, price: 600, providerIds: [PROVIDER] };

async function expectConflict(promise: Promise<unknown>, code: string) {
  await expect(promise).rejects.toThrow(ConflictException);
  await promise.catch((error: ConflictException) => expect(error.getResponse()).toMatchObject({ code }));
}

describe('ServicesService.list', () => {
  it('responde el precio como texto con centavos y los médicos que lo ofrecen', async () => {
    const { db, service } = mockDb();
    await expect(services.list(db)).resolves.toEqual([{
      id: ID, name: 'Limpieza dental', description: null, durationMinutes: 45, price: '600.00', isActive: true,
      providerIds: [PROVIDER],
    }]);
    expect(service.findMany.mock.calls[0][0].orderBy).toEqual([{ isActive: 'desc' }, { name: 'asc' }]);
  });
});

describe('ServicesService.create', () => {
  it('guarda precio con 2 decimales y liga a los médicos', async () => {
    const { db, service } = mockDb();
    await services.create(db, { ...input, price: 1250.5 });
    const data = service.create.mock.calls[0][0].data;
    expect(data.price.toFixed(2)).toBe('1250.50');
    expect(data.providers).toEqual({ create: [{ providerId: PROVIDER }] });
  });

  it('no distingue mayúsculas en nombres repetidos', async () => {
    const { db, service } = mockDb();
    service.findFirst.mockResolvedValueOnce({ id: 'otro' });
    await expectConflict(services.create(db, { ...input, name: 'limpieza DENTAL' }), 'NAME_TAKEN');
    expect(service.findFirst.mock.calls[0][0].where.name).toEqual({ equals: 'limpieza DENTAL', mode: 'insensitive' });
    expect(service.create).not.toHaveBeenCalled();
  });

  it('traduce el índice único de la base a NAME_TAKEN', async () => {
    const { db, service } = mockDb();
    service.create.mockRejectedValueOnce(new Prisma.PrismaClientKnownRequestError('dup', { code: 'P2002', clientVersion: 'test' }));
    await expectConflict(services.create(db, input), 'NAME_TAKEN');
  });

  it('rechaza médicos que no existen', async () => {
    const { db, provider } = mockDb();
    provider.count.mockResolvedValueOnce(1);
    const run = services.create(db, { ...input, providerIds: [PROVIDER, OTHER] });
    await expect(run).rejects.toThrow(BadRequestException);
    await run.catch((error: BadRequestException) => expect(error.getResponse()).toMatchObject({ errors: [{ path: 'providerIds' }] }));
  });
});

describe('ServicesService.update', () => {
  it('404 si no existe', async () => {
    const { db, service } = mockDb();
    service.findUnique.mockResolvedValue(null);
    await expect(services.update(db, ID, { isActive: false })).rejects.toThrow(NotFoundException);
  });

  it('reemplaza la lista de médicos', async () => {
    const { db, service } = mockDb();
    const updated = await services.update(db, ID, { providerIds: [OTHER, PROVIDER] });
    expect(service.update.mock.calls[0][0].data).toEqual({
      providers: { deleteMany: {}, create: [{ providerId: OTHER }, { providerId: PROVIDER }] },
    });
    expect(updated.providerIds).toEqual([PROVIDER, OTHER].sort());
  });

  it('al renombrar ignora el propio servicio; desactivar no toca médicos ni nombre', async () => {
    const { db, service } = mockDb();
    await services.update(db, ID, { name: 'Limpieza' });
    expect(service.findFirst.mock.calls[0][0].where.id).toEqual({ not: ID });

    await services.update(db, ID, { isActive: false });
    expect(service.update.mock.calls[1][0].data).toEqual({ isActive: false });
    expect(service.findFirst).toHaveBeenCalledTimes(1);
  });
});

describe('serviceForProvider', () => {
  it('devuelve la duración si el médico ofrece el servicio activo; si no, 400 en serviceId', async () => {
    const { db, service } = mockDb();
    service.findFirst.mockResolvedValueOnce({ id: ID, durationMinutes: 45 });
    await expect(serviceForProvider(db, PROVIDER, ID)).resolves.toEqual({ id: ID, durationMinutes: 45 });

    const run = serviceForProvider(db, OTHER, ID);
    await expect(run).rejects.toThrow(BadRequestException);
    await run.catch((error: BadRequestException) => expect(error.getResponse()).toMatchObject({ errors: [{ path: 'serviceId' }] }));
  });
});
