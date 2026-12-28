import { BadRequestException, ConflictException, ForbiddenException, NotFoundException } from '@nestjs/common';
import type { PrismaClient, User } from '@medicalos/db';
import { PlanType } from '@medicalos/types';
import { ProvidersService } from './providers.service';

const PROVIDER_ID = '7d1f0c0e-2b4a-4c3e-9f3a-1a2b3c4d5e6f';
const DOCTOR_USER = '11111111-2b4a-4c3e-9f3a-1a2b3c4d5e6f';
const OTHER_USER  = '22222222-2b4a-4c3e-9f3a-1a2b3c4d5e6f';
const TZ = 'America/Mexico_City';
const BRANCH = '33333333-2b4a-4c3e-9f3a-1a2b3c4d5e6f';
const OTHER_BRANCH = '55555555-2b4a-4c3e-9f3a-1a2b3c4d5e6f';
const ROOM = '44444444-2b4a-4c3e-9f3a-1a2b3c4d5e6f';

const providerRow = {
  id: PROVIDER_ID, userId: DOCTOR_USER, specialty: 'Pediatría', licenseNumber: '1234567', defaultDuration: 30,
  user: { firstName: 'Ana', lastName: 'Pérez' },
};
const actor = (role: User['role'], id = OTHER_USER) => ({ id, role }) as User;

function mockDb() {
  const provider = {
    findMany:   jest.fn().mockResolvedValue([providerRow]),
    findUnique: jest.fn().mockResolvedValue(providerRow),
    count:      jest.fn().mockResolvedValue(0),
    create:     jest.fn().mockResolvedValue(providerRow),
    update:     jest.fn().mockResolvedValue(providerRow),
  };
  const user = {
    findUnique: jest.fn().mockResolvedValue({ id: DOCTOR_USER, role: 'DOCTOR', isActive: true, provider: null }),
  };
  const schedule = {
    findMany:   jest.fn().mockResolvedValue([{ startTime: '09:00', endTime: '11:00', branchId: BRANCH, roomId: null }]),
    deleteMany: jest.fn().mockReturnValue('deleteMany'),
    createMany: jest.fn().mockReturnValue('createMany'),
  };
  const scheduleBlock = {
    findMany:   jest.fn().mockResolvedValue([]),
    create:     jest.fn().mockImplementation(({ data }) => Promise.resolve({ id: 'b1', ...data })),
    deleteMany: jest.fn().mockResolvedValue({ count: 1 }),
  };
  const appointment = { findMany: jest.fn().mockResolvedValue([]) };
  const branch = { findMany: jest.fn().mockResolvedValue([{ id: BRANCH }]) };
  const room   = { findMany: jest.fn().mockResolvedValue([{ id: ROOM, branchId: BRANCH }]) };
  const $transaction = jest.fn().mockResolvedValue([]);
  const specialty = { upsert: jest.fn().mockResolvedValue({ id: 'sp1' }) };
  const db = { provider, specialty, user, schedule, scheduleBlock, appointment, branch, room, $transaction } as unknown as PrismaClient;
  return { db, provider, specialty, user, schedule, scheduleBlock, appointment, branch, room, $transaction };
}

const service = new ProvidersService();
const input = { userId: DOCTOR_USER, specialty: 'Pediatría', licenseNumber: '1234567', defaultDuration: 30 };

describe('ProvidersService.list', () => {
  it('da el estatus según el horario y el bloqueo en curso', async () => {
    const { db, provider } = mockDb();
    const one = [{ id: 'x' }];
    provider.findMany.mockResolvedValue([
      { ...providerRow, id: 'p1', schedules: one, scheduleBlocks: [] },
      { ...providerRow, id: 'p2', schedules: one, scheduleBlocks: one },
      { ...providerRow, id: 'p3', schedules: [],  scheduleBlocks: one },
    ]);
    const now  = new Date('2026-12-28T18:00:00Z');
    const list = await service.list(db, now);
    expect(list.map(({ id, status }) => [id, status])).toEqual([['p1', 'ACTIVE'], ['p2', 'ABSENT'], ['p3', 'NO_SCHEDULE']]);
    expect(list[0]).not.toHaveProperty('schedules');
    expect(provider.findMany.mock.calls[0][0]).toMatchObject({
      where: { user: { isActive: true } },
      include: { schedules: { where: { isActive: true } }, scheduleBlocks: { where: { startsAt: { lte: now }, endsAt: { gt: now } } } },
    });
  });
});

describe('ProvidersService.create', () => {
  it('registra a un usuario médico', async () => {
    const { db, provider, specialty } = mockDb();
    await expect(service.create(db, PlanType.STARTER, input)).resolves.toMatchObject({ firstName: 'Ana', specialty: 'Pediatría' });
    expect(provider.create.mock.calls[0][0].data).toEqual({ ...input, specialtyId: 'sp1' });
    expect(specialty.upsert.mock.calls[0][0].where).toEqual({ searchName: 'pediatria' });
  });

  it('una especialidad nueva de psicología entra al catálogo como confidencial, aunque se escriba distinto', async () => {
    const { db, specialty } = mockDb();
    await service.create(db, PlanType.STARTER, { ...input, specialty: ' Psicóloga ' });
    expect(specialty.upsert.mock.calls[0][0]).toMatchObject({ where: { searchName: 'psicologia' }, create: { confidential: true } });
    await service.update(db, PROVIDER_ID, { specialty: 'Psicoterapia infantil' });
    expect(specialty.upsert.mock.calls[1][0].create).toMatchObject({ name: 'Psicoterapia infantil', confidential: true });
  });

  it('respeta el límite de médicos del plan', async () => {
    const { db, provider } = mockDb();
    provider.count.mockResolvedValue(1);
    await expect(service.create(db, PlanType.STARTER, input)).rejects.toThrow(ForbiddenException);
    expect(provider.count).toHaveBeenCalledWith({ where: { user: { isActive: true } } });
    provider.count.mockResolvedValue(5);
    await expect(service.create(db, PlanType.CLINICA, input)).rejects.toMatchObject({ response: { code: 'PLAN_LIMIT' } });
    provider.count.mockResolvedValue(9);
    await expect(service.create(db, PlanType.PRO, input)).resolves.toBeDefined();
  });

  it('rechaza usuarios inexistentes, de otro rol o que ya son médicos', async () => {
    const { db, user } = mockDb();
    user.findUnique.mockResolvedValueOnce(null);
    await expect(service.create(db, PlanType.PRO, input)).rejects.toThrow(NotFoundException);
    user.findUnique.mockResolvedValueOnce({ id: DOCTOR_USER, role: 'RECEPTIONIST', isActive: true, provider: null });
    await expect(service.create(db, PlanType.PRO, input)).rejects.toThrow(BadRequestException);
    user.findUnique.mockResolvedValueOnce({ id: DOCTOR_USER, role: 'DOCTOR', isActive: true, provider: { id: PROVIDER_ID } });
    await expect(service.create(db, PlanType.PRO, input)).rejects.toThrow(ConflictException);
  });
});

describe('ProvidersService: quién gestiona la agenda', () => {
  const schedule = { intervals: [{ dayOfWeek: 1, startTime: '09:00', endTime: '14:00', branchId: BRANCH, roomId: null }] };

  it.each([
    ['CLINIC_ADMIN', OTHER_USER, true],
    ['RECEPTIONIST', OTHER_USER, true],
    ['DOCTOR', DOCTOR_USER, true],
    ['DOCTOR', OTHER_USER, false],
    ['ASSISTANT', OTHER_USER, false],
    ['NURSE', OTHER_USER, false],
  ] as const)('%s (usuario %s) → puede editar: %s', async (role, userId, allowed) => {
    const { db, $transaction } = mockDb();
    const run = service.replaceSchedule(db, actor(role, userId), PROVIDER_ID, schedule);
    if (allowed) {
      await expect(run).resolves.toEqual(schedule.intervals);
      expect($transaction).toHaveBeenCalledWith(['deleteMany', 'createMany']);
    } else {
      await expect(run).rejects.toThrow(ForbiddenException);
      expect($transaction).not.toHaveBeenCalled();
    }
  });

  it('guarda los bloqueos en UTC a partir de la hora local de la clínica', async () => {
    const { db, scheduleBlock } = mockDb();
    const block = await service.addBlock(db, actor('RECEPTIONIST'), TZ, PROVIDER_ID, {
      startsAt: '2026-12-24T00:00', endsAt: '2026-12-26T00:00', reason: 'Vacaciones',
    });
    expect(scheduleBlock.create.mock.calls[0][0].data.startsAt).toEqual(new Date('2026-12-24T06:00:00Z'));
    expect(block).toEqual({ id: 'b1', startsAt: '2026-12-24T06:00:00.000Z', endsAt: '2026-12-26T06:00:00.000Z', reason: 'Vacaciones' });
  });

  it('solo borra bloqueos del médico indicado', async () => {
    const { db, scheduleBlock } = mockDb();
    scheduleBlock.deleteMany.mockResolvedValue({ count: 0 });
    await expect(service.removeBlock(db, actor('CLINIC_ADMIN'), PROVIDER_ID, 'b9')).rejects.toThrow(NotFoundException);
    expect(scheduleBlock.deleteMany).toHaveBeenCalledWith({ where: { id: 'b9', providerId: PROVIDER_ID } });
  });
});

describe('ProvidersService.replaceSchedule: sucursales y consultorios', () => {
  const admin = actor('CLINIC_ADMIN');
  const turn = (patch: Record<string, unknown> = {}) => ({ dayOfWeek: 1, startTime: '09:00', endTime: '14:00', branchId: BRANCH, ...patch });

  it('guarda el consultorio del turno y lo deja en null si no se indica', async () => {
    const { db, schedule } = mockDb();
    schedule.findMany.mockResolvedValue([]);
    await expect(service.replaceSchedule(db, admin, PROVIDER_ID, { intervals: [turn({ roomId: ROOM }), turn({ dayOfWeek: 2 })] }))
      .resolves.toEqual([turn({ roomId: ROOM }), turn({ dayOfWeek: 2, roomId: null })]);
    expect(schedule.createMany.mock.calls[0][0].data[1]).toMatchObject({ providerId: PROVIDER_ID, roomId: null });
  });

  it('rechaza sucursales desactivadas y consultorios de otra sucursal', async () => {
    const { db, branch, $transaction } = mockDb();
    branch.findMany.mockResolvedValueOnce([]);
    const missing = service.replaceSchedule(db, admin, PROVIDER_ID, { intervals: [turn()] });
    await expect(missing).rejects.toThrow(BadRequestException);
    await missing.catch((error: BadRequestException) =>
      expect(error.getResponse()).toMatchObject({ errors: [{ path: 'intervals.0.branchId' }] }));

    branch.findMany.mockResolvedValueOnce([{ id: OTHER_BRANCH }]);
    const wrongRoom = service.replaceSchedule(db, admin, PROVIDER_ID, { intervals: [turn({ branchId: OTHER_BRANCH, roomId: ROOM })] });
    await wrongRoom.catch((error: BadRequestException) =>
      expect(error.getResponse()).toMatchObject({ errors: [{ path: 'intervals.0.roomId' }] }));
    expect($transaction).not.toHaveBeenCalled();
  });

  it('rechaza un consultorio que otro médico usa a la misma hora ese día', async () => {
    const { db, schedule, $transaction } = mockDb();
    schedule.findMany.mockResolvedValue([
      { providerId: 'otro', roomId: ROOM, dayOfWeek: 1, startTime: '13:00', endTime: '18:00' },
      { providerId: 'otro', roomId: ROOM, dayOfWeek: 2, startTime: '09:00', endTime: '14:00' },
    ]);
    const run = service.replaceSchedule(db, admin, PROVIDER_ID, { intervals: [turn({ roomId: ROOM })] });
    await expect(run).rejects.toThrow(ConflictException);
    await run.catch((error: ConflictException) => expect(error.getResponse()).toMatchObject({
      code: 'ROOM_TAKEN', conflicts: [{ index: 0, providerId: 'otro', startTime: '13:00', endTime: '18:00' }],
    }));
    expect(schedule.findMany.mock.calls[0][0].where.providerId).toEqual({ not: PROVIDER_ID });
    expect($transaction).not.toHaveBeenCalled();
  });

  it('traduce la restricción de la base si dos personas guardan a la vez', async () => {
    const { db, schedule, $transaction } = mockDb();
    schedule.findMany.mockResolvedValue([]);
    $transaction.mockRejectedValueOnce(new Error('violates exclusion constraint "schedules_room_no_overlap"'));
    const run = service.replaceSchedule(db, admin, PROVIDER_ID, { intervals: [turn({ roomId: ROOM })] });
    await run.catch((error: ConflictException) => expect(error.getResponse()).toMatchObject({ code: 'ROOM_TAKEN' }));
  });
});

describe('ProvidersService.availability', () => {
  it('usa el horario del día, descuenta citas activas y la duración del médico', async () => {
    const { db, schedule, appointment } = mockDb();
    appointment.findMany.mockResolvedValue([
      { startsAt: new Date('2026-12-08T15:30:00Z'), endsAt: new Date('2026-12-08T16:00:00Z') },
    ]);
    const result = await service.availability(db, TZ, PROVIDER_ID, { date: '2026-12-08' }, new Date('2026-12-01T00:00:00Z'));

    expect(schedule.findMany.mock.calls[0][0].where).toMatchObject({ dayOfWeek: 2, isActive: true });
    const range = appointment.findMany.mock.calls[0][0].where;
    expect(range.status).toEqual({ notIn: ['CANCELLED'] });
    expect(range.startsAt).toEqual({ lt: new Date('2026-12-09T06:00:00Z') });
    expect(range.endsAt).toEqual({ gt: new Date('2026-12-08T06:00:00Z') });

    expect(result.durationMinutes).toBe(30);
    expect(result.slots.map((slot) => slot.startsAt)).toEqual([
      '2026-12-08T15:00:00.000Z', '2026-12-08T16:00:00.000Z', '2026-12-08T16:30:00.000Z',
    ]);
  });

  it('con servicio, los espacios duran lo que dura el servicio', async () => {
    const { db, schedule } = mockDb();
    schedule.findMany.mockResolvedValue([{ startTime: '09:00', endTime: '10:30', branchId: BRANCH, roomId: null }]);
    (db as unknown as { service: unknown }).service = {
      findFirst: jest.fn().mockResolvedValue({ id: 'servicio', durationMinutes: 45 }),
    };
    const result = await service.availability(
      db, TZ, PROVIDER_ID, { date: '2026-12-08', serviceId: '55555555-2b4a-4c3e-9f3a-1a2b3c4d5e6f' }, new Date('2026-12-01T00:00:00Z'),
    );
    expect(result.durationMinutes).toBe(45);
    expect(result.slots.map((slot) => slot.startsAt)).toEqual(['2026-12-08T15:00:00.000Z', '2026-12-08T15:45:00.000Z']);
  });

  it('marca cada espacio con la sucursal y el consultorio de su turno, y respeta citas de otros médicos en el consultorio', async () => {
    const { db, schedule, appointment } = mockDb();
    schedule.findMany.mockResolvedValue([{ startTime: '09:00', endTime: '10:00', branchId: BRANCH, roomId: ROOM }]);
    appointment.findMany
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([{ startsAt: new Date('2026-12-08T15:00:00Z'), endsAt: new Date('2026-12-08T15:30:00Z'), roomId: ROOM }]);
    const result = await service.availability(db, TZ, PROVIDER_ID, { date: '2026-12-08', branchId: BRANCH }, new Date('2026-12-01T00:00:00Z'));

    expect(schedule.findMany.mock.calls[0][0].where.branchId).toBe(BRANCH);
    expect(appointment.findMany.mock.calls[1][0].where).toMatchObject({ roomId: { in: [ROOM] }, providerId: { not: PROVIDER_ID } });
    expect(result.slots).toEqual([
      { startsAt: '2026-12-08T15:30:00.000Z', endsAt: '2026-12-08T16:00:00.000Z', branchId: BRANCH, roomId: ROOM },
    ]);
  });

  it('al reprogramar, el espacio de la propia cita cuenta como libre', async () => {
    const { db, appointment } = mockDb();
    await service.availability(db, TZ, PROVIDER_ID, { date: '2026-12-08', excludeAppointmentId: 'cita' });
    expect(appointment.findMany.mock.calls[0][0].where.id).toEqual({ not: 'cita' });
  });

  it('responde 404 si el médico no existe', async () => {
    const { db, provider } = mockDb();
    provider.findUnique.mockResolvedValue(null);
    await expect(service.availability(db, TZ, PROVIDER_ID, { date: '2026-12-08' })).rejects.toThrow(NotFoundException);
  });
});

describe('ProvidersService.availabilityRange', () => {
  const OTHER_PROVIDER = '66666666-2b4a-4c3e-9f3a-1a2b3c4d5e6f';
  const NOW = new Date('2026-12-01T00:00:00Z');
  const window = (providerId: string, dayOfWeek: number, roomId: string | null = null) =>
    ({ providerId, dayOfWeek, startTime: '09:00', endTime: '10:00', branchId: BRANCH, roomId });

  it('responde un elemento por médico y día, en orden, con cuatro consultas en total', async () => {
    const { db, provider, schedule, scheduleBlock, appointment } = mockDb();
    provider.findMany.mockResolvedValue([providerRow, { ...providerRow, id: OTHER_PROVIDER, defaultDuration: 60 }]);
    schedule.findMany.mockResolvedValue([window(PROVIDER_ID, 2), window(OTHER_PROVIDER, 3)]);
    const result = await service.availabilityRange(db, TZ, { from: '2026-12-08', to: '2026-12-09' }, NOW);

    expect(result.map(({ providerId, date, slots }) => [providerId, date, slots.length])).toEqual([
      [PROVIDER_ID, '2026-12-08', 2], [PROVIDER_ID, '2026-12-09', 0],
      [OTHER_PROVIDER, '2026-12-08', 0], [OTHER_PROVIDER, '2026-12-09', 1],
    ]);
    for (const model of [provider, schedule, scheduleBlock, appointment]) expect(model.findMany).toHaveBeenCalledTimes(1);
    expect(result[0].schedule).toEqual([{ startTime: '09:00', endTime: '10:00', branchId: BRANCH, roomId: null }]);
  });

  it('descuenta las citas propias, las de otro médico en el consultorio y los bloqueos; no las ajenas', async () => {
    const { db, provider, schedule, scheduleBlock, appointment } = mockDb();
    provider.findMany.mockResolvedValue([providerRow, { ...providerRow, id: OTHER_PROVIDER }]);
    schedule.findMany.mockResolvedValue([window(PROVIDER_ID, 2, ROOM), window(OTHER_PROVIDER, 2)]);
    const at = (start: string, end: string) => ({ startsAt: new Date(`2026-12-08T${start}:00Z`), endsAt: new Date(`2026-12-08T${end}:00Z`) });
    appointment.findMany.mockResolvedValue([{ providerId: OTHER_PROVIDER, roomId: ROOM, ...at('15:00', '15:30') }]);
    scheduleBlock.findMany.mockResolvedValue([{ id: 'b1', providerId: OTHER_PROVIDER, reason: null, ...at('15:30', '16:00') }]);
    const result = await service.availabilityRange(db, TZ, { from: '2026-12-08', to: '2026-12-08' }, NOW);

    // El primero pierde 09:00 por el consultorio; el bloqueo de su colega no lo afecta
    expect(result[0].slots.map((slot) => slot.startsAt)).toEqual(['2026-12-08T15:30:00.000Z']);
    expect(result[0].blocks).toEqual([]);
    expect(result[1].slots).toEqual([]);
    expect(result[1].blocks).toHaveLength(1);
  });

  it('da lo mismo que la consulta de un solo médico', async () => {
    const { db, schedule } = mockDb();
    const single = await service.availability(db, TZ, PROVIDER_ID, { date: '2026-12-08' }, NOW);
    schedule.findMany.mockResolvedValue([{ ...window(PROVIDER_ID, 2), endTime: '11:00' }]);
    await expect(service.availabilityRange(db, TZ, { from: '2026-12-08', to: '2026-12-08', providerId: PROVIDER_ID }, NOW)).resolves.toEqual([single]);
  });

  it('responde 404 si el médico pedido no existe', async () => {
    const { db, provider } = mockDb();
    provider.findMany.mockResolvedValue([]);
    await expect(service.availabilityRange(db, TZ, { from: '2026-12-08', to: '2026-12-08', providerId: PROVIDER_ID })).rejects.toThrow(NotFoundException);
  });
});
