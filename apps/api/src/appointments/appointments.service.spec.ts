import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { Prisma, type PrismaClient } from '@medicalos/db';
import { AppointmentsService } from './appointments.service';

const TZ       = 'America/Mexico_City';
const PROVIDER = '7d1f0c0e-2b4a-4c3e-9f3a-1a2b3c4d5e6f';
const PATIENT  = '11111111-2b4a-4c3e-9f3a-1a2b3c4d5e6f';
const ID       = '22222222-2b4a-4c3e-9f3a-1a2b3c4d5e6f';
const BRANCH   = '33333333-2b4a-4c3e-9f3a-1a2b3c4d5e6f';
const ROOM     = '44444444-2b4a-4c3e-9f3a-1a2b3c4d5e6f';
const SERVICE  = '55555555-2b4a-4c3e-9f3a-1a2b3c4d5e6f';
const NOW      = new Date('2026-12-08T12:00:00Z');
/** El día de la cita, 10 minutos antes (para registrar llegadas) */
const ON_DAY   = new Date('2026-12-14T14:50:00Z');
/** Lunes 14 de diciembre, 09:00 en Ciudad de México */
const MONDAY_9 = '2026-12-14T15:00:00.000Z';

const row = (overrides: Record<string, unknown> = {}) => ({
  id: ID, providerId: PROVIDER, patientId: PATIENT,
  startsAt: new Date(MONDAY_9), endsAt: new Date('2026-12-14T15:30:00Z'),
  status: 'PENDING', reason: null, cancelledAt: null, cancellationReason: null, createdAt: NOW, updatedAt: NOW,
  provider: { id: PROVIDER, specialty: 'Pediatría', user: { firstName: 'Ana', lastName: 'Pérez' } },
  patient:  { id: PATIENT, firstName: 'Luis', lastName: 'Gómez', phone: '5512345678' },
  branch:   { id: BRANCH, name: 'Principal' },
  room:     null,
  service:  null,
  encounter: null, reminders: [],
  ...overrides,
});

function mockDb() {
  const appointment = {
    findMany:   jest.fn().mockResolvedValue([row()]),
    findUnique: jest.fn().mockResolvedValue(row()),
    findFirst:  jest.fn().mockResolvedValue(null),
    create:     jest.fn().mockImplementation(({ data }) => Promise.resolve(row(data))),
    updateMany: jest.fn().mockResolvedValue({ count: 1 }),
  };
  const provider      = { findUnique: jest.fn().mockResolvedValue({ id: PROVIDER, defaultDuration: 30 }) };
  const patient       = { findFirst: jest.fn().mockResolvedValue({ id: PATIENT }) };
  const schedule      = {
    findMany: jest.fn().mockResolvedValue([{ startTime: '09:00', endTime: '14:00', branchId: BRANCH, roomId: null }]),
  };
  const scheduleBlock = { findFirst: jest.fn().mockResolvedValue(null) };
  const serviceModel  = { findFirst: jest.fn().mockResolvedValue({ id: SERVICE, durationMinutes: 45 }) };
  const db = { appointment, provider, patient, schedule, scheduleBlock, service: serviceModel } as unknown as PrismaClient;
  return { db, appointment, provider, patient, schedule, scheduleBlock, serviceModel };
}

const service = new AppointmentsService();
const input = { providerId: PROVIDER, patientId: PATIENT, startsAt: MONDAY_9 };

async function expectConflict(promise: Promise<unknown>, code: string) {
  await expect(promise).rejects.toThrow(ConflictException);
  await promise.catch((error: ConflictException) => expect(error.getResponse()).toMatchObject({ code }));
}

describe('AppointmentsService.create', () => {
  it('agenda con la duración del médico dentro de su horario', async () => {
    const { db, appointment, schedule } = mockDb();
    const created = await service.create(db, TZ, { ...input, reason: 'Revisión' }, NOW);

    expect(schedule.findMany.mock.calls[0][0].where.dayOfWeek).toBe(1);
    expect(appointment.create.mock.calls[0][0].data).toEqual({
      providerId: PROVIDER, patientId: PATIENT, reason: 'Revisión', branchId: BRANCH, roomId: null, serviceId: null,
      startsAt: new Date(MONDAY_9), endsAt: new Date('2026-12-14T15:30:00Z'),
    });
    expect(created.branch).toEqual({ id: BRANCH, name: 'Principal' });
    expect(created.provider).toEqual({ id: PROVIDER, firstName: 'Ana', lastName: 'Pérez', specialty: 'Pediatría' });
  });

  it('con servicio, la cita dura lo que dura el servicio y responde su nombre y precio', async () => {
    const { db, appointment, serviceModel } = mockDb();
    appointment.create.mockImplementationOnce(({ data }) => Promise.resolve(row({
      ...data, service: { id: SERVICE, name: 'Limpieza', price: new Prisma.Decimal('600') },
    })));
    const created = await service.create(db, TZ, { ...input, serviceId: SERVICE }, NOW);

    expect(serviceModel.findFirst.mock.calls[0][0].where).toEqual({
      id: SERVICE, isActive: true, providers: { some: { providerId: PROVIDER } },
    });
    expect(appointment.create.mock.calls[0][0].data).toMatchObject({ serviceId: SERVICE, endsAt: new Date('2026-12-14T15:45:00Z') });
    expect(created.service).toEqual({ id: SERVICE, name: 'Limpieza', price: '600.00' });
  });

  it('rechaza un servicio inactivo o que el médico no ofrece', async () => {
    const { db, appointment, serviceModel } = mockDb();
    serviceModel.findFirst.mockResolvedValue(null);
    const run = service.create(db, TZ, { ...input, serviceId: SERVICE }, NOW);
    await expect(run).rejects.toThrow(BadRequestException);
    await run.catch((error: BadRequestException) =>
      expect(error.getResponse()).toMatchObject({ errors: [{ path: 'serviceId' }] }));
    expect(appointment.create).not.toHaveBeenCalled();
  });

  it('acepta una duración propia', async () => {
    const { db, appointment } = mockDb();
    await service.create(db, TZ, { ...input, durationMinutes: 60 }, NOW);
    expect(appointment.create.mock.calls[0][0].data.endsAt).toEqual(new Date('2026-12-14T16:00:00Z'));
  });

  it('rechaza horarios pasados o fuera del horario del médico', async () => {
    const { db } = mockDb();
    await expectConflict(service.create(db, TZ, input, new Date('2026-12-15T00:00:00Z')), 'IN_PAST');
    // 13:45 + 30 min se sale del turno que termina a las 14:00
    await expectConflict(service.create(db, TZ, { ...input, startsAt: '2026-12-14T19:45:00Z' }, NOW), 'OUTSIDE_SCHEDULE');
  });

  it('rechaza bloqueos y citas encimadas', async () => {
    const { db, scheduleBlock, appointment } = mockDb();
    scheduleBlock.findFirst.mockResolvedValueOnce({ id: 'b1' });
    await expectConflict(service.create(db, TZ, input, NOW), 'BLOCKED');

    appointment.findFirst.mockResolvedValueOnce({ id: 'a1' });
    await expectConflict(service.create(db, TZ, input, NOW), 'SLOT_TAKEN');
    expect(appointment.findFirst.mock.calls[0][0].where.status).toEqual({ notIn: ['CANCELLED'] });
  });

  it('traduce la restricción de la base cuando dos personas agendan a la vez', async () => {
    const { db, appointment } = mockDb();
    appointment.create.mockRejectedValueOnce(new Error('violates exclusion constraint "appointments_no_overlap"'));
    await expectConflict(service.create(db, TZ, input, NOW), 'SLOT_TAKEN');
  });

  it('hereda el consultorio del turno y lo rechaza si otro médico ya lo ocupa', async () => {
    const { db, appointment, schedule } = mockDb();
    schedule.findMany.mockResolvedValue([{ startTime: '09:00', endTime: '14:00', branchId: BRANCH, roomId: ROOM }]);
    await service.create(db, TZ, input, NOW);
    expect(appointment.create.mock.calls[0][0].data).toMatchObject({ branchId: BRANCH, roomId: ROOM });

    appointment.findFirst.mockImplementation(({ where }) => Promise.resolve(where.roomId ? { id: 'a2' } : null));
    await expectConflict(service.create(db, TZ, input, NOW), 'ROOM_TAKEN');
  });

  it('traduce la restricción del consultorio cuando dos personas agendan a la vez', async () => {
    const { db, appointment } = mockDb();
    appointment.create.mockRejectedValueOnce(new Error('violates exclusion constraint "appointments_room_no_overlap" (23P01)'));
    await expectConflict(service.create(db, TZ, input, NOW), 'ROOM_TAKEN');
  });

  it('responde 404 si el paciente está dado de baja', async () => {
    const { db, patient } = mockDb();
    patient.findFirst.mockResolvedValueOnce(null);
    await expect(service.create(db, TZ, input, NOW)).rejects.toThrow(NotFoundException);
    expect(patient.findFirst.mock.calls[0][0].where.deletedAt).toBeNull();
  });
});

describe('AppointmentsService.update', () => {
  const TEN = '2026-12-14T16:00:00.000Z';

  it('reprograma: conserva la duración, no choca consigo misma y vuelve a "Programada"', async () => {
    const { db, appointment } = mockDb();
    appointment.findUnique.mockResolvedValue(row({ status: 'CONFIRMED', endsAt: new Date('2026-12-14T16:00:00Z') }));
    await service.update(db, TZ, ID, { startsAt: TEN }, NOW);
    expect(appointment.findFirst.mock.calls[0][0].where.id).toEqual({ not: ID });
    expect(appointment.updateMany.mock.calls[0][0]).toEqual({
      where: { id: ID, updatedAt: NOW, encounter: { is: null } },
      data:  { providerId: PROVIDER, serviceId: undefined, startsAt: new Date(TEN), endsAt: new Date('2026-12-14T17:00:00Z'), branchId: BRANCH, roomId: null, status: 'PENDING' },
    });
  });

  it('cambiar solo el motivo no toca horario ni estado, aunque la hora ya haya pasado', async () => {
    const { db, appointment, schedule } = mockDb();
    await service.update(db, TZ, ID, { reason: 'Control' }, new Date('2026-12-20T00:00:00Z'));
    expect(appointment.updateMany.mock.calls[0][0].data).toEqual({ reason: 'Control' });
    expect(schedule.findMany).not.toHaveBeenCalled();
  });

  it('cambiar el servicio ajusta la duración y conserva la confirmación', async () => {
    const { db, appointment } = mockDb();
    await service.update(db, TZ, ID, { serviceId: SERVICE }, NOW);
    const { data } = appointment.updateMany.mock.calls[0][0];
    expect(data).toMatchObject({ serviceId: SERVICE, endsAt: new Date('2026-12-14T15:45:00Z') });
    expect(data).not.toHaveProperty('status');
  });

  it.each(['WAITING', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED', 'NO_SHOW'])('no edita una cita en %s', async (status) => {
    const { db, appointment } = mockDb();
    appointment.findUnique.mockResolvedValue(row({ status }));
    await expectConflict(service.update(db, TZ, ID, { startsAt: TEN }, NOW), 'INVALID_TRANSITION');
  });

  it('no edita con consulta abierta ni si alguien la cambió a la vez', async () => {
    const { db, appointment } = mockDb();
    appointment.findUnique.mockResolvedValueOnce(row({ encounter: { id: 'e1', status: 'DRAFT' } }));
    await expectConflict(service.update(db, TZ, ID, { startsAt: TEN }, NOW), 'INVALID_TRANSITION');
    appointment.updateMany.mockResolvedValueOnce({ count: 0 });
    await expectConflict(service.update(db, TZ, ID, { startsAt: TEN }, NOW), 'INVALID_TRANSITION');
  });

  it('rechaza horarios pasados u ocupados, también si se ocupan a la vez', async () => {
    const { db, appointment } = mockDb();
    await expectConflict(service.update(db, TZ, ID, { startsAt: TEN }, new Date('2026-12-15T00:00:00Z')), 'IN_PAST');
    appointment.findFirst.mockResolvedValueOnce({ id: 'a1' });
    await expectConflict(service.update(db, TZ, ID, { startsAt: TEN }, NOW), 'SLOT_TAKEN');
    appointment.updateMany.mockRejectedValueOnce(new Error('violates exclusion constraint "appointments_no_overlap"'));
    await expectConflict(service.update(db, TZ, ID, { startsAt: TEN }, NOW), 'SLOT_TAKEN');
  });
});

describe('AppointmentsService.updateStatus', () => {
  it.each([
    ['PENDING', 'CONFIRMED'], ['CONFIRMED', 'IN_PROGRESS'], ['IN_PROGRESS', 'COMPLETED'], ['PENDING', 'CANCELLED'],
    ['CONFIRMED', 'WAITING'], ['WAITING', 'IN_PROGRESS'], ['WAITING', 'CANCELLED'],
  ] as const)('%s → %s', async (from, to) => {
    const { db, appointment } = mockDb();
    appointment.findUnique.mockResolvedValueOnce(row({ status: from }));
    await service.updateStatus(db, TZ, ID, { status: to }, ON_DAY);
    expect(appointment.updateMany.mock.calls[0][0].where).toEqual({ id: ID, status: from });
  });

  it.each([
    ['COMPLETED', 'CANCELLED'], ['CANCELLED', 'CONFIRMED'], ['PENDING', 'COMPLETED'],
    ['WAITING', 'NO_SHOW'], ['WAITING', 'CONFIRMED'], ['IN_PROGRESS', 'WAITING'],
  ] as const)(
    'no permite %s → %s', async (from, to) => {
      const { db, appointment } = mockDb();
      appointment.findUnique.mockResolvedValueOnce(row({ status: from }));
      await expectConflict(service.updateStatus(db, TZ, ID, { status: to }, NOW), 'INVALID_TRANSITION');
    },
  );

  it('guarda fecha y motivo al cancelar', async () => {
    const { db, appointment } = mockDb();
    await service.updateStatus(db, TZ, ID, { status: 'CANCELLED', cancellationReason: 'Viaje' }, NOW);
    expect(appointment.updateMany.mock.calls[0][0].data).toEqual({ status: 'CANCELLED', cancelledAt: NOW, cancellationReason: 'Viaje' });
  });

  it('registra la hora de llegada al pasar a "en espera"', async () => {
    const { db, appointment } = mockDb();
    await service.updateStatus(db, TZ, ID, { status: 'WAITING' }, ON_DAY);
    expect(appointment.updateMany.mock.calls[0][0].data).toEqual({ status: 'WAITING', arrivedAt: ON_DAY });
  });

  it('la llegada solo se registra el día de la cita (en la zona de la clínica)', async () => {
    const { db } = mockDb();
    // La cita es el lunes 14 a las 09:00 (CDMX); el domingo 13 a las 23:00 locales es demasiado pronto
    await expectConflict(service.updateStatus(db, TZ, ID, { status: 'WAITING' }, new Date('2026-12-14T05:00:00Z')), 'TOO_EARLY');
    // El lunes 14 a las 00:30 locales (06:30 UTC) ya se puede, aunque falten horas
    await expect(service.updateStatus(db, TZ, ID, { status: 'WAITING' }, new Date('2026-12-14T06:30:00Z'))).resolves.toBeDefined();
  });

  it('"no asistió" solo después de la hora de la cita', async () => {
    const { db } = mockDb();
    await expectConflict(service.updateStatus(db, TZ, ID, { status: 'NO_SHOW' }, NOW), 'TOO_EARLY');
    await expect(service.updateStatus(db, TZ, ID, { status: 'NO_SHOW' }, new Date('2026-12-14T15:10:00Z'))).resolves.toBeDefined();
  });

  it('rechaza motivo de cancelación en otros estados y cambios simultáneos', async () => {
    const { db, appointment } = mockDb();
    await expect(service.updateStatus(db, TZ, ID, { status: 'CONFIRMED', cancellationReason: 'x' }, NOW)).rejects.toThrow(BadRequestException);
    appointment.updateMany.mockResolvedValueOnce({ count: 0 });
    await expectConflict(service.updateStatus(db, TZ, ID, { status: 'CONFIRMED' }, NOW), 'INVALID_TRANSITION');
  });
});

describe('AppointmentsService.list', () => {
  it('convierte el rango de fechas locales a UTC', async () => {
    const { db, appointment } = mockDb();
    await service.list(db, TZ, { from: '2026-12-14', to: '2026-12-20', providerId: PROVIDER });
    const args = appointment.findMany.mock.calls[0][0];
    expect(args.where).toEqual({
      providerId: PROVIDER,
      startsAt: { gte: new Date('2026-12-14T06:00:00Z'), lt: new Date('2026-12-21T06:00:00Z') },
    });
    expect(args.orderBy[0]).toEqual({ startsAt: 'asc' });
  });

  it('el historial de un paciente va de lo más reciente a lo más antiguo, con tope', async () => {
    const { db, appointment } = mockDb();
    await service.list(db, TZ, { patientId: PATIENT });
    const args = appointment.findMany.mock.calls[0][0];
    expect(args.orderBy[0]).toEqual({ startsAt: 'desc' });
    expect(args.take).toBe(100);
  });
});

describe('AppointmentsService.countByDay', () => {
  it('cuenta por día local y deja fuera las canceladas', async () => {
    const { db, appointment } = mockDb();
    // 14 dic 23:30 en Ciudad de México ya es día 15 en UTC
    appointment.findMany.mockResolvedValue([MONDAY_9, '2026-12-15T05:30:00Z', '2026-12-16T15:00:00Z'].map((iso) => ({ startsAt: new Date(iso) })));
    await expect(service.countByDay(db, TZ, { from: '2026-12-14', to: '2026-12-20', providerId: PROVIDER }))
      .resolves.toEqual([{ date: '2026-12-14', count: 2 }, { date: '2026-12-16', count: 1 }]);
    expect(appointment.findMany.mock.calls[0][0].where).toEqual({
      providerId: PROVIDER,
      startsAt: { gte: new Date('2026-12-14T06:00:00Z'), lt: new Date('2026-12-21T06:00:00Z') },
      status: { notIn: ['CANCELLED'] },
    });
  });
});

describe('AppointmentsService.get: recordatorio', () => {
  it('solo cuenta el del horario actual', async () => {
    const { db, appointment } = mockDb();
    const sentAt = new Date('2026-12-13T15:00:00Z');
    const row = await appointment.findUnique();
    appointment.findUnique.mockResolvedValue({ ...row, reminders: [{ startsAt: row.startsAt, sentAt }] });
    await expect(service.get(db, ID)).resolves.toMatchObject({ reminderSentAt: sentAt.toISOString() });
    appointment.findUnique.mockResolvedValue({ ...row, reminders: [{ startsAt: new Date('2026-12-01T15:00:00Z'), sentAt }] });
    await expect(service.get(db, ID)).resolves.toMatchObject({ reminderSentAt: null });
  });
});
