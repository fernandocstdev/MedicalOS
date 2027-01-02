import { ForbiddenException, type ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Prisma, type PrismaClient } from '@medicalos/db';
import type { UserRoleName } from '@medicalos/types';
import { reportQuerySchema, reportSeriesQuerySchema } from '@medicalos/validations';
import { RolesGuard } from '../auth/roles.guard';
import { EncountersController } from '../encounters/encounters.controller';
import { ReportsController } from './reports.controller';
import { ReportsService } from './reports.service';

const D = (value: string) => new Prisma.Decimal(value);
const MX = 'America/Mexico_City';

function incomeDb(daily: object[], methods: object[], services: object[] = []) {
  const $queryRaw = jest.fn();
  for (const rows of [daily, methods, [{ name: null, amount: D('10') }], [], [{ amount: null }], services]) $queryRaw.mockResolvedValueOnce(rows);
  return { client: { $queryRaw } as unknown as PrismaClient, $queryRaw };
}

describe('ReportsService.income', () => {
  it('rellena los días vacíos, resta reembolsos y usa la medianoche de la clínica', async () => {
    const { client, $queryRaw } = incomeDb(
      [{ day: '2026-12-02', amount: D('150.10') }],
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

  it('por semana empieza en lunes, o el primer día del periodo, y suma sus días', async () => {
    const daily = [{ day: '2026-12-03', amount: D('10.10') }, { day: '2026-12-06', amount: D('5') }, { day: '2026-12-07', amount: D('-2.05') }];
    const report = await new ReportsService().income(incomeDb(daily, []).client, MX, { from: '2026-12-03', to: '2026-12-16', group: 'week' });
    expect(report.series).toEqual([{ period: '2026-12-03', amount: '15.10' }, { period: '2026-12-07', amount: '-2.05' }, { period: '2026-12-14', amount: '0.00' }]);
  });

  it('lo recibido por servicio suma el total, aunque las partes no sean exactas', async () => {
    const methods  = [{ method: 'CARD', amount: D('100'), refunded: D('0') }];
    const services = [{ name: 'Consulta', amount: D('33.3333') }, { name: 'Limpieza', amount: D('33.3333') }, { name: null, amount: D('33.3333') }, { name: 'Devuelto', amount: D('0') }];
    const report = await new ReportsService().income(incomeDb([], methods, services).client, MX, { from: '2026-12-01', to: '2026-12-03' });
    expect(report.byService).toEqual([{ name: 'Consulta', amount: '33.34' }, { name: 'Limpieza', amount: '33.33' }, { name: null, amount: '33.33' }]);
  });
});

it('la actividad trae las citas y consultas por día, y las citas por día de la semana y hora, en la zona de la clínica', async () => {
  const $queryRaw = jest.fn();
  const byHour = [{ weekday: 2, hour: 10, appointments: 12 }];
  const byDiagnosis = [{ code: 'I10', name: 'Hipertensión', encounters: 3, patients: 2 }];
  for (const rows of [[], [], byHour, [{ seen: 4, returning: 1 }], [{ day: '2026-12-02', count: 12 }], [{ day: '2026-12-01', count: 2 }, { day: '2026-12-02', count: 7 }], byDiagnosis]) $queryRaw.mockResolvedValueOnce(rows);
  const client = {
    $queryRaw, appointment: { groupBy: jest.fn().mockResolvedValue([{ status: 'COMPLETED', _count: 12 }]) },
    encounter: { count: jest.fn().mockResolvedValue(5) }, patient: { count: jest.fn().mockResolvedValue(3) },
  } as unknown as PrismaClient;
  const report = await new ReportsService().activity(client, MX, { from: '2026-12-01', to: '2026-12-03' });
  // Incluye los días sin citas
  expect(report.series).toEqual([
    { period: '2026-12-01', appointments: 0, encounters: 2 }, { period: '2026-12-02', appointments: 12, encounters: 7 }, { period: '2026-12-03', appointments: 0, encounters: 0 },
  ]);
  expect(report).toMatchObject({ byHour, patientsSeen: 4, returning: 1, encounters: 9, newPatients: 3, byDiagnosis, confidential: 5 });
  expect(report.appointments.COMPLETED).toBe(12);
  expect($queryRaw.mock.calls[2]).toContain(MX);
  expect($queryRaw.mock.calls[4]).toContain(MX);
  // Ninguna consulta cancelada cuenta: por profesional, pacientes atendidos, por día y por diagnóstico
  for (const call of [0, 3, 5, 6]) expect($queryRaw.mock.calls[call][0].join('?')).toMatch(/status <> 'CANCELLED' AND (e\.)?started_at/);
  expect($queryRaw.mock.calls[6][0].join('?')).toContain('NOT s.confidential');
});

it('el periodo va en orden y dura hasta un año', () => {
  const ok = (from: string, to: string) => reportQuerySchema.safeParse({ from, to }).success;
  expect([ok('2026-12-01', '2026-12-01'), ok('2028-01-01', '2028-12-31'), ok('2026-12-02', '2026-12-01'), ok('2026-01-01', '2027-01-02')])
    .toEqual([true, true, false, false]);
});

it('la serie se pide por día, semana o mes', () => {
  const ok = (group?: string) => reportSeriesQuerySchema.safeParse({ from: '2026-12-01', to: '2026-12-31', group }).success;
  expect([ok(), ok('day'), ok('week'), ok('month'), ok('year')]).toEqual([true, true, true, true, false]);
  // La descarga de pagos no tiene serie
  expect(reportQuerySchema.safeParse({ from: '2026-12-01', to: '2026-12-31', group: 'week' }).success).toBe(false);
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
