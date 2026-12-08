import { ConflictException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { Prisma, type PrismaClient } from '@medicalos/db';
import { PlanType } from '@medicalos/types';
import { BranchesService } from './branches.service';

const BRANCH = '33333333-2b4a-4c3e-9f3a-1a2b3c4d5e6f';
const ROOM   = '44444444-2b4a-4c3e-9f3a-1a2b3c4d5e6f';
const NOW    = new Date('2026-12-08T18:00:00Z');

const room = (overrides: Record<string, unknown> = {}) => ({
  id: ROOM, branchId: BRANCH, name: 'Consultorio 1', isActive: true, createdAt: NOW, updatedAt: NOW, ...overrides,
});
const branch = (overrides: Record<string, unknown> = {}) => ({
  id: BRANCH, name: 'Principal', address: null, phone: null, isActive: true, createdAt: NOW, updatedAt: NOW,
  rooms: [room()],
  ...overrides,
});
const duplicate = () => new Prisma.PrismaClientKnownRequestError('dup', { code: 'P2002', clientVersion: 'test' });

function mockDb() {
  const branchModel = {
    findMany:   jest.fn().mockResolvedValue([branch()]),
    findUnique: jest.fn().mockResolvedValue(branch()),
    findFirst:  jest.fn().mockResolvedValue(null),
    count:      jest.fn().mockResolvedValue(0),
    create:     jest.fn().mockImplementation(({ data }) => Promise.resolve(branch({ ...data, rooms: [] }))),
    update:     jest.fn().mockImplementation(({ data }) => Promise.resolve(branch(data))),
  };
  const roomModel = {
    findFirst: jest.fn().mockImplementation(({ where }) => Promise.resolve(where.id && !where.id.not ? room() : null)),
    create:    jest.fn().mockImplementation(({ data }) => Promise.resolve(room(data))),
    update:    jest.fn().mockImplementation(({ data }) => Promise.resolve(room(data))),
  };
  const schedule    = { count: jest.fn().mockResolvedValue(0) };
  const appointment = { count: jest.fn().mockResolvedValue(0) };
  const db = { branch: branchModel, room: roomModel, schedule, appointment } as unknown as PrismaClient;
  return { db, branch: branchModel, room: roomModel, schedule, appointment };
}

const service = new BranchesService();

async function expectCode(promise: Promise<unknown>, type: new (...args: never[]) => Error, code: string) {
  await expect(promise).rejects.toThrow(type);
  await promise.catch((error: ConflictException) => expect(error.getResponse()).toMatchObject({ code }));
}

describe('BranchesService.list', () => {
  it('devuelve sucursales con consultorios ordenados, activas primero', async () => {
    const { db, branch: model } = mockDb();
    await expect(service.list(db)).resolves.toEqual([{
      id: BRANCH, name: 'Principal', address: null, phone: null, isActive: true,
      rooms: [{ id: ROOM, name: 'Consultorio 1', isActive: true }],
    }]);
    expect(model.findMany.mock.calls[0][0]).toMatchObject({
      include: { rooms: { orderBy: { name: 'asc' } } },
      orderBy: [{ isActive: 'desc' }, { name: 'asc' }],
    });
  });
});

describe('BranchesService.create', () => {
  const input = { name: 'Norte', address: 'Av. Siempre Viva 123', phone: '5512345678' };

  it('crea la sucursal si el plan lo permite', async () => {
    const { db, branch: model } = mockDb();
    model.count.mockResolvedValue(1);
    await expect(service.create(db, PlanType.CLINICA, input)).resolves.toMatchObject({ name: 'Norte', rooms: [] });
    expect(model.count.mock.calls[0][0].where).toEqual({ isActive: true });
  });

  it('rechaza pasar del límite del plan; Pro no tiene límite', async () => {
    const { db, branch: model } = mockDb();
    model.count.mockResolvedValue(1);
    await expectCode(service.create(db, PlanType.STARTER, input), ForbiddenException, 'PLAN_LIMIT');
    model.count.mockResolvedValue(2);
    await expectCode(service.create(db, PlanType.CLINICA, input), ForbiddenException, 'PLAN_LIMIT');

    model.count.mockResolvedValue(40);
    await service.create(db, PlanType.PRO, input);
    expect(model.create).toHaveBeenCalledTimes(1);
  });

  it('guarda null en los campos opcionales que no vienen', async () => {
    const { db, branch: model } = mockDb();
    await service.create(db, PlanType.PRO, { name: 'Norte' });
    expect(model.create.mock.calls[0][0].data).toEqual({ name: 'Norte', address: null, phone: null });
  });

  it('traduce un nombre repetido a NAME_TAKEN', async () => {
    const { db, branch: model } = mockDb();
    model.create.mockRejectedValueOnce(duplicate());
    await expectCode(service.create(db, PlanType.PRO, input), ConflictException, 'NAME_TAKEN');
  });

  it('no distingue mayúsculas al buscar nombres repetidos', async () => {
    const { db, branch: model } = mockDb();
    model.findFirst.mockResolvedValueOnce({ id: 'otra' });
    await expectCode(service.create(db, PlanType.PRO, { name: 'norte' }), ConflictException, 'NAME_TAKEN');
    expect(model.findFirst.mock.calls[0][0].where).toEqual({ name: { equals: 'norte', mode: 'insensitive' } });
    expect(model.create).not.toHaveBeenCalled();
  });
});

describe('BranchesService.update', () => {
  it('404 si la sucursal no existe', async () => {
    const { db, branch: model } = mockDb();
    model.findUnique.mockResolvedValue(null);
    await expect(service.update(db, PlanType.PRO, BRANCH, { name: 'X' }, NOW)).rejects.toThrow(NotFoundException);
  });

  it('no deja desactivar la única sucursal activa', async () => {
    const { db, branch: model } = mockDb();
    await expectCode(service.update(db, PlanType.PRO, BRANCH, { isActive: false }, NOW), ConflictException, 'LAST_BRANCH');
    expect(model.update).not.toHaveBeenCalled();
  });

  it('no deja desactivar una sucursal con turnos o citas próximas', async () => {
    const { db, branch: model, schedule, appointment } = mockDb();
    model.count.mockResolvedValue(1);
    schedule.count.mockResolvedValue(2);
    appointment.count.mockResolvedValue(3);
    const run = service.update(db, PlanType.PRO, BRANCH, { isActive: false }, NOW);
    await expect(run).rejects.toThrow(ConflictException);
    await run.catch((error: ConflictException) =>
      expect(error.getResponse()).toMatchObject({ code: 'IN_USE', schedules: 2, appointments: 3 }));
    expect(appointment.count.mock.calls[0][0].where).toMatchObject({ branchId: BRANCH, endsAt: { gt: NOW } });
    expect(model.update).not.toHaveBeenCalled();
  });

  it('desactiva si hay otra activa y nada la usa', async () => {
    const { db, branch: model } = mockDb();
    model.count.mockResolvedValue(1);
    await expect(service.update(db, PlanType.PRO, BRANCH, { isActive: false }, NOW)).resolves.toMatchObject({ isActive: false });
  });

  it('al reactivar revisa el límite del plan', async () => {
    const { db, branch: model } = mockDb();
    model.findUnique.mockResolvedValue(branch({ isActive: false }));
    model.count.mockResolvedValue(1);
    await expectCode(service.update(db, PlanType.STARTER, BRANCH, { isActive: true }, NOW), ForbiddenException, 'PLAN_LIMIT');
    await expect(service.update(db, PlanType.CLINICA, BRANCH, { isActive: true }, NOW)).resolves.toMatchObject({ isActive: true });
  });

  it('renombrar no revisa el plan ni el uso', async () => {
    const { db, branch: model, schedule } = mockDb();
    await service.update(db, PlanType.STARTER, BRANCH, { name: 'Centro' }, NOW);
    expect(model.count).not.toHaveBeenCalled();
    expect(schedule.count).not.toHaveBeenCalled();
  });
});

describe('BranchesService: consultorios', () => {
  it('crea un consultorio en la sucursal y responde 404 si no existe', async () => {
    const { db, branch: model, room: rooms } = mockDb();
    await expect(service.createRoom(db, BRANCH, { name: 'Consultorio 2' }))
      .resolves.toEqual({ id: ROOM, name: 'Consultorio 2', isActive: true });
    expect(rooms.create.mock.calls[0][0].data).toEqual({ branchId: BRANCH, name: 'Consultorio 2' });

    model.findUnique.mockResolvedValue(null);
    await expect(service.createRoom(db, BRANCH, { name: 'X' })).rejects.toThrow(NotFoundException);
  });

  it('al renombrar ignora el propio consultorio y no distingue mayúsculas', async () => {
    const { db, room: rooms } = mockDb();
    await service.updateRoom(db, BRANCH, ROOM, { name: 'consultorio 1' }, NOW);
    expect(rooms.findFirst.mock.calls[1][0].where).toEqual({
      branchId: BRANCH, name: { equals: 'consultorio 1', mode: 'insensitive' }, id: { not: ROOM },
    });
    rooms.findFirst.mockResolvedValueOnce(room()).mockResolvedValueOnce({ id: 'otro' });
    await expectCode(service.updateRoom(db, BRANCH, ROOM, { name: 'Consultorio 2' }, NOW), ConflictException, 'NAME_TAKEN');
  });

  it('traduce un nombre repetido en la sucursal a NAME_TAKEN', async () => {
    const { db, room: rooms } = mockDb();
    rooms.create.mockRejectedValueOnce(duplicate());
    await expectCode(service.createRoom(db, BRANCH, { name: 'Consultorio 1' }), ConflictException, 'NAME_TAKEN');
  });

  it('solo edita consultorios de esa sucursal', async () => {
    const { db, room: rooms } = mockDb();
    rooms.findFirst.mockResolvedValue(null);
    await expect(service.updateRoom(db, BRANCH, ROOM, { name: 'X' }, NOW)).rejects.toThrow(NotFoundException);
    expect(rooms.findFirst.mock.calls[0][0].where).toEqual({ id: ROOM, branchId: BRANCH });
  });

  it('no deja desactivar un consultorio en uso', async () => {
    const { db, room: rooms, schedule } = mockDb();
    schedule.count.mockResolvedValue(1);
    await expectCode(service.updateRoom(db, BRANCH, ROOM, { isActive: false }, NOW), ConflictException, 'IN_USE');
    expect(schedule.count.mock.calls[0][0].where).toEqual({ roomId: ROOM, isActive: true });
    expect(rooms.update).not.toHaveBeenCalled();

    schedule.count.mockResolvedValue(0);
    await expect(service.updateRoom(db, BRANCH, ROOM, { isActive: false }, NOW)).resolves.toMatchObject({ isActive: false });
  });
});
