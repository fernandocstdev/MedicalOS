import { ForbiddenException, type ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Prisma, type PrismaClient } from '@medicalos/db';
import type { UserRoleName } from '@medicalos/types';
import { reportQuerySchema } from '@medicalos/validations';
import { RolesGuard } from '../auth/roles.guard';
import { EncountersController } from '../encounters/encounters.controller';
import { ReportsController } from './reports.controller';
import { ReportsService } from './reports.service';

const D = (value: string) => new Prisma.Decimal(value);
const MX = 'America/Mexico_City';

function incomeDb(series: object[], methods: object[]) {
  const $queryRaw = jest.fn();
  for (const rows of [series, methods, [{ name: null, amount: D('10') }], [], [{ amount: null }]]) $queryRaw.mockResolvedValueOnce(rows);
  return { client: { $queryRaw } as unknown as PrismaClient, $queryRaw };
}

describe('ReportsService.income', () => {
  it('rellena los días vacíos, resta reembolsos y usa la medianoche de la clínica', async () => {
    const { client, $queryRaw } = incomeDb(
      [{ period: '2026-12-02', amount: D('150.10') }],
      [{ method: 'CASH', amount: D('100.10'), refunded: D('50') }, { method: 'CARD', amount: D('50'), refunded: D('0') }],
    );
    const report = await new ReportsService().income(client, MX, { from: '2026-12-01', to: '2026-12-03' });
    expect(report.series).toEqual([
      { period: '2026-12-01', amount: '0.00' }, { period: '2026-12-02', amount: '150.10' }, { period: '2026-12-03', amount: '0.00' },
    ]);
    expect(report).toMatchObject({ total: '150.10', refunded: '50.00', byMethod: { CASH: '100.10', CARD: '50.00', TRANSFER: '0.00' }, receivable: '0.00' });
    const dates = $queryRaw.mock.calls[0].filter((value: unknown) => value instanceof Date) as Date[];
    expect(dates.map((date) => date.toISOString())).toEqual(['2026-12-01T06:00:00.000Z', '2026-12-04T06:00:00.000Z']);
  });

  it('más de un mes va por mes', async () => {
    const report = await new ReportsService().income(incomeDb([], []).client, MX, { from: '2026-11-15', to: '2027-01-02' });
    expect(report.series.map((row) => row.period)).toEqual(['2026-11', '2026-12', '2027-01']);
  });
});

it('la actividad trae las citas por día, y por día de la semana y hora, en la zona de la clínica', async () => {
  const $queryRaw = jest.fn();
  const byHour = [{ weekday: 2, hour: 10, appointments: 12 }];
  for (const rows of [[], [], byHour, [{ seen: 4, returning: 1 }], [{ period: '2026-12-02', appointments: 12 }]]) $queryRaw.mockResolvedValueOnce(rows);
  const client = {
    $queryRaw, appointment: { groupBy: jest.fn().mockResolvedValue([{ status: 'COMPLETED', _count: 12 }]) },
    encounter: { count: jest.fn().mockResolvedValue(9) }, patient: { count: jest.fn().mockResolvedValue(3) },
  } as unknown as PrismaClient;
  const report = await new ReportsService().activity(client, MX, { from: '2026-12-01', to: '2026-12-03' });
  // Incluye los días sin citas
  expect(report.series).toEqual([{ period: '2026-12-01', appointments: 0 }, { period: '2026-12-02', appointments: 12 }, { period: '2026-12-03', appointments: 0 }]);
  expect(report).toMatchObject({ byHour, patientsSeen: 4, returning: 1, encounters: 9, newPatients: 3 });
  expect(report.appointments.COMPLETED).toBe(12);
  expect($queryRaw.mock.calls[2]).toContain(MX);
  expect($queryRaw.mock.calls[4]).toContain(MX);
});

it('el periodo va en orden y dura hasta un año', () => {
  const ok = (from: string, to: string) => reportQuerySchema.safeParse({ from, to }).success;
  expect([ok('2026-12-01', '2026-12-01'), ok('2028-01-01', '2028-12-31'), ok('2026-12-02', '2026-12-01'), ok('2026-01-01', '2027-01-02')])
    .toEqual([true, true, false, false]);
});

/** Debe coincidir con docs/arquitectura/autenticacion-y-permisos.md */
describe('Permisos de reportes', () => {
  const guard = new RolesGuard(new Reflector());
  const roles: UserRoleName[] = ['CLINIC_ADMIN', 'DOCTOR', 'RECEPTIONIST', 'ASSISTANT', 'NURSE', 'ACCOUNTANT'];
  it.each([
    ['income', ReportsController, ReportsController.prototype.income, ['CLINIC_ADMIN', 'ACCOUNTANT']],
    ['payments', ReportsController, ReportsController.prototype.payments, ['CLINIC_ADMIN', 'ACCOUNTANT']],
    ['activity', ReportsController, ReportsController.prototype.activity, ['CLINIC_ADMIN']],
    ['drafts', EncountersController, EncountersController.prototype.drafts, ['CLINIC_ADMIN', 'DOCTOR']],
  ] as [string, object, unknown, UserRoleName[]][])('%s', (_name, controller, handler, allowed) => {
    for (const role of roles) {
      const ctx = {
        getHandler: () => handler, getClass: () => controller, switchToHttp: () => ({ getRequest: () => ({ context: { user: { role } } }) }),
      } as unknown as ExecutionContext;
      if (allowed.includes(role)) expect(guard.canActivate(ctx)).toBe(true);
      else expect(() => guard.canActivate(ctx)).toThrow(ForbiddenException);
    }
  });
});
