import { publicPrisma, type PrismaClient, type Tenant } from '@medicalos/db';
import type { ApiConfig } from '../config/api-config';
import type { TenantPrismaService } from '../tenancy/tenant-prisma.service';
import type { EmailResult, EmailService } from './email.service';
import { RemindersService } from './reminders.service';

jest.mock('@medicalos/db', () => {
  class PrismaClientKnownRequestError extends Error { constructor(readonly code: string) { super(code); } }
  return { publicPrisma: { tenant: { findMany: jest.fn() } }, Prisma: { PrismaClientKnownRequestError } };
});
const { Prisma } = jest.requireMock<{ Prisma: { PrismaClientKnownRequestError: new (code: string) => Error } }>('@medicalos/db');
const findTenants = publicPrisma.tenant.findMany as unknown as jest.Mock;

// 10:00 en Ciudad de México; la cita, 23 horas después
const NOW    = new Date('2026-12-28T16:00:00Z');
const STARTS = new Date('2026-12-29T15:00:00Z');

const TENANT = {
  slug: 'abc', name: 'Clínica ABC', schemaName: 'tenant_abc', status: 'ACTIVE', trialEndsAt: null, paidUntil: null,
  timezone: 'America/Mexico_City', reminderHoursBefore: 24, legalName: null, privacyAddress: null, privacyEmail: null, privacyNoticeUpdatedAt: null,
} as unknown as Tenant;

const appointment = (overrides: object = {}) => ({
  id: 'a1', startsAt: STARTS, createdAt: new Date('2026-12-01T00:00:00Z'), reminders: [],
  patient: { firstName: 'Ana', email: 'ana@example.com' }, provider: { user: { firstName: 'Laura', lastName: 'Méndez' } },
  branch: { name: 'Centro', address: null, phone: null }, ...overrides,
});

function setup(rows: object[], result: EmailResult = 'sent') {
  const db = {
    appointment: { findMany: jest.fn().mockResolvedValue(rows), findFirst: jest.fn().mockImplementation(({ where }) => Promise.resolve(rows.find((row) => (row as { id: string }).id === where.id) ?? null)) },
    appointmentReminder: {
      create: jest.fn().mockResolvedValue({ id: 'r1' }), update: jest.fn(), delete: jest.fn(),
      updateMany: jest.fn().mockResolvedValue({ count: 1 }),
    },
  };
  const send = jest.fn().mockResolvedValue(result);
  const forBackground = jest.fn().mockReturnValue(db);
  const service = new RemindersService(
    { forBackground } as unknown as TenantPrismaService, { enabled: true, send } as unknown as EmailService, { appUrl: 'http://localhost:3000' } as ApiConfig,
  );
  const run = () => service.sendDue(db as unknown as PrismaClient, TENANT, NOW);
  return { service, db, send, run, forBackground };
}

describe('RemindersService.sendDue', () => {
  it('envía y lo registra', async () => {
    const { run, send, db } = setup([appointment()]);
    await expect(run()).resolves.toBe(true);
    expect(send).toHaveBeenCalledWith(expect.objectContaining({ key: 'r1', to: 'ana@example.com', fromName: 'Clínica ABC' }));
    expect(db.appointmentReminder.update.mock.calls[0][0].data).toEqual({ status: 'SENT', sentAt: expect.any(Date) });
  });

  it('solo busca citas por atender, dentro del plazo, de pacientes con correo que no se opusieron', async () => {
    const { run, db } = setup([]);
    await run();
    expect(db.appointment.findMany.mock.calls[0][0].where).toEqual({
      status: { in: ['PENDING', 'CONFIRMED'] },
      startsAt: { gte: new Date('2026-12-28T18:00:00Z'), lte: new Date('2026-12-29T16:00:00Z') },
      patient: { deletedAt: null, remindersOptOutAt: null, email: { not: null } },
    });
  });

  it('no recuerda una cita agendada con menos anticipación', async () => {
    const { run, send } = setup([appointment({ createdAt: new Date('2026-12-28T15:30:00Z') })]);
    await run();
    expect(send).not.toHaveBeenCalled();
  });

  const reminder = (overrides: object) => ({ id: 'r0', startsAt: STARTS, status: 'SENT', attempts: 1, updatedAt: NOW, ...overrides });
  it.each([
    ['ya enviado', reminder({}), false],
    ['rechazado', reminder({ status: 'FAILED' }), false],
    ['lo envía otra instancia', reminder({ status: 'SENDING' }), false],
    ['se quedó a medias', reminder({ status: 'SENDING', updatedAt: new Date('2026-12-28T15:00:00Z') }), true],
    ['por reintentar', reminder({ status: 'RETRY' }), true],
    ['sin más intentos', reminder({ status: 'RETRY', attempts: 5 }), false],
    ['era del horario anterior a reprogramar', reminder({ startsAt: new Date('2026-12-20T15:00:00Z') }), true],
  ])('%s', async (_, existing, sends) => {
    const { run, send } = setup([appointment({ reminders: [existing] })]);
    await run();
    expect(send).toHaveBeenCalledTimes(sends ? 1 : 0);
  });

  it('si otra instancia lo reservó primero, no lo envía', async () => {
    const { run, send, db } = setup([appointment()]);
    db.appointmentReminder.create.mockRejectedValue(new Prisma.PrismaClientKnownRequestError('P2002'));
    await expect(run()).resolves.toBe(true);
    expect(send).not.toHaveBeenCalled();
  });

  it('si se canceló mientras tanto, libera la reserva sin enviar', async () => {
    const { run, send, db } = setup([appointment()]);
    db.appointment.findFirst.mockResolvedValue(null);
    await run();
    expect(send).not.toHaveBeenCalled();
    expect(db.appointmentReminder.delete).toHaveBeenCalledWith({ where: { id: 'r1' } });
  });

  it.each([
    ['rejected', { status: 'FAILED' }, 2],
    ['unavailable', { status: 'RETRY' }, 1],
    ['blocked', { status: 'RETRY', attempts: { decrement: 1 } }, 1],
  ] as const)('%s: lo registra y sigue solo si el problema es de ese correo', async (result, data, sends) => {
    const { run, send, db } = setup([appointment(), appointment({ id: 'a2' })], result);
    await expect(run()).resolves.toBe(sends === 2);
    expect(db.appointmentReminder.update.mock.calls[0][0].data).toEqual(data);
    expect(send).toHaveBeenCalledTimes(sends);
  });
});

describe('RemindersService.sweep', () => {
  it.each([
    ['de día', {}, NOW, true],
    ['de noche', {}, new Date('2026-12-29T04:00:00Z'), false],
    ['de noche en Ciudad de México, pero no en Tijuana', { timezone: 'America/Tijuana' }, new Date('2026-12-29T04:30:00Z'), true],
    ['en solo lectura', { status: 'TRIALING', trialEndsAt: new Date('2026-01-01T00:00:00Z') }, NOW, false],
  ])('%s', async (_, overrides, now, visited) => {
    findTenants.mockResolvedValue([{ ...TENANT, ...overrides }]);
    const { service, forBackground } = setup([]);
    await service.sweep(now);
    expect(forBackground).toHaveBeenCalledTimes(visited ? 1 : 0);
  });

  it('el error de una clínica no detiene a las demás', async () => {
    findTenants.mockResolvedValue([TENANT, { ...TENANT, slug: 'xyz', schemaName: 'tenant_xyz' }]);
    const { service, db } = setup([]);
    db.appointment.findMany.mockRejectedValueOnce(new Error('sin conexión'));
    await service.sweep(NOW);
    expect(db.appointment.findMany).toHaveBeenCalledTimes(2);
  });
});
