import { ConflictException, ForbiddenException, NotFoundException, type ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Prisma, type PrismaClient } from '@medicalos/db';
import type { UserRoleName } from '@medicalos/types';
import { RolesGuard } from '../auth/roles.guard';
import { PatientPaymentsController, PatientPaymentsService } from '../billing/patient-payments';
import { PatientChangesService, readHistoryVersions } from './patient-changes';
import { PatientChangesController } from './patient-changes.controller';
import { PatientTagsService } from './patient-tags';
import { PatientTagsController } from './patient-tags.controller';

const PATIENT = '7d1f0c0e-2b4a-4c3e-9f3a-1a2b3c4d5e6f';
const ana = { firstName: 'Ana', lastName: 'Ruiz' };
const at = (day: number) => new Date(`2026-12-0${day}T10:00:00Z`);
const version = (id: string, day: number, data: object) => ({ id, createdAt: at(day), createdBy: ana, data });

const versions = [
  version('v3', 3, { chronic_conditions: null, no_known_allergies: false, smoking: 'NEVER' }),
  version('v2', 2, { chronic_conditions: 'Asma', no_known_allergies: true, smoking: 'NEVER' }),
  version('v1', 1, { chronic_conditions: 'Asma', no_known_allergies: false, smoking: null }),
];

describe('historial de cambios', () => {
  const dbWith = (rows: object[], patient: object | null = { id: PATIENT }) => ({
    patient:               { findFirst: jest.fn().mockResolvedValue(patient) },
    auditLog:              { findMany: jest.fn().mockResolvedValue([
      { id: 'l1', createdAt: at(4), user: ana, action: 'patient.update', changes: { fields: ['phone'] } },
      { id: 'l2', createdAt: at(1), user: null, action: 'patient.allergy.remove', changes: null },
    ]) },
    patientHistoryVersion: { findMany: jest.fn().mockResolvedValue(rows) },
  });

  it('compara cada versión de los antecedentes con la anterior', async () => {
    const result = await readHistoryVersions(dbWith(versions) as unknown as PrismaClient, PATIENT);
    expect(result.map(({ id, initial, changes }) => ({ id, initial, changes }))).toEqual([
      { id: 'v3', initial: false, changes: [
        { field: 'chronicConditions', before: 'Asma', after: null }, { field: 'noKnownAllergies', before: true, after: null },
      ] },
      { id: 'v2', initial: false, changes: [
        { field: 'noKnownAllergies', before: null, after: true }, { field: 'smoking', before: null, after: 'NEVER' },
      ] },
      { id: 'v1', initial: true, changes: [{ field: 'chronicConditions', before: null, after: 'Asma' }] },
    ]);
  });

  it('con límite, la última que se muestra se compara con la que queda fuera', async () => {
    const result = await readHistoryVersions(dbWith(versions) as unknown as PrismaClient, PATIENT, 2);
    expect(result.map(({ id, initial }) => [id, initial])).toEqual([['v3', false], ['v2', false]]);
  });

  it('trae los cambios de la bitácora sin lecturas; 404 si el paciente no está', async () => {
    const db = dbWith([]);
    const { changes } = await new PatientChangesService().get(db as unknown as PrismaClient, PATIENT);
    expect(changes).toEqual([
      { id: 'l1', at: at(4).toISOString(), by: ana, action: 'patient.update', fields: ['phone'] },
      { id: 'l2', at: at(1).toISOString(), by: null, action: 'patient.allergy.remove', fields: [] },
    ]);
    expect(db.auditLog.findMany.mock.calls[0][0].where).toEqual({
      entityType: 'Patient', entityId: PATIENT, NOT: [{ action: { endsWith: '.read' } }, { action: 'patient.export' }],
    });
    await expect(new PatientChangesService().get(dbWith([], null) as unknown as PrismaClient, PATIENT)).rejects.toBeInstanceOf(NotFoundException);
  });
});

describe('PatientTagsService', () => {
  const service = new PatientTagsService();
  const failure = (code: string) => new Prisma.PrismaClientKnownRequestError('x', { code, clientVersion: 'test' });

  it('un nombre repetido es 409 y una etiqueta inexistente, 404', async () => {
    const db = { patientTag: { create: jest.fn().mockRejectedValue(failure('P2002')), delete: jest.fn().mockRejectedValue(failure('P2025')) } } as unknown as PrismaClient;
    const error = await service.create(db, { name: 'VIP', color: 'GRAY' }).catch((e: unknown) => e);
    expect((error as ConflictException).getResponse()).toMatchObject({ code: 'NAME_TAKEN' });
    await expect(service.remove(db, 't1')).rejects.toBeInstanceOf(NotFoundException);
  });
});

describe('PatientPaymentsService', () => {
  it('suma los cobros vigentes y lista pagos y reembolsos con su concepto', async () => {
    const charge = { id: 'c1', folio: 7, items: [{ description: 'Consulta' }, { description: 'Curación' }] };
    const payment = { id: 'p1', folio: 3, refundOfId: null, amount: new Prisma.Decimal('500'), method: 'CASH', notes: null, createdAt: at(1), createdBy: ana, charge };
    const db = {
      patient: { findFirst: jest.fn().mockResolvedValue({ id: PATIENT }) },
      charge:  { aggregate: jest.fn().mockResolvedValue({ _sum: { total: new Prisma.Decimal('800.50'), paid: new Prisma.Decimal('500') } }) },
      payment: { findMany: jest.fn().mockResolvedValue([payment]) },
    };
    const result = await new PatientPaymentsService().get(db as unknown as PrismaClient, PATIENT);
    expect(result.totals).toEqual({ billed: '800.50', paid: '500.00', balance: '300.50' });
    expect(result.payments).toEqual([expect.objectContaining({ amount: '500.00', charge: { id: 'c1', folio: 7, concept: 'Consulta, Curación' } })]);
    expect(db.charge.aggregate.mock.calls[0][0].where).toEqual({ patientId: PATIENT, cancelledAt: null });
  });

  it('sin cobros, todo en cero', async () => {
    const db = {
      patient: { findFirst: jest.fn().mockResolvedValue({ id: PATIENT }) },
      charge:  { aggregate: jest.fn().mockResolvedValue({ _sum: { total: null, paid: null } }) },
      payment: { findMany: jest.fn().mockResolvedValue([]) },
    };
    await expect(new PatientPaymentsService().get(db as unknown as PrismaClient, PATIENT)).resolves
      .toEqual({ totals: { billed: '0.00', paid: '0.00', balance: '0.00' }, payments: [] });
  });
});

/** Debe coincidir con docs/arquitectura/autenticacion-y-permisos.md */
describe('permisos por rol', () => {
  const ALL: UserRoleName[] = ['CLINIC_ADMIN', 'DOCTOR', 'RECEPTIONIST', 'ASSISTANT', 'NURSE', 'ACCOUNTANT'];
  const guard = new RolesGuard(new Reflector());
  const tags = PatientTagsController.prototype;
  const routes: [string, object, object, UserRoleName[]][] = [
    ['historial de cambios', PatientChangesController, PatientChangesController.prototype.get, ['CLINIC_ADMIN', 'DOCTOR', 'NURSE']],
    ['historial de pagos', PatientPaymentsController, PatientPaymentsController.prototype.get, ['CLINIC_ADMIN', 'RECEPTIONIST', 'ACCOUNTANT']],
    ['ver etiquetas', PatientTagsController, tags.list, ['CLINIC_ADMIN', 'DOCTOR', 'RECEPTIONIST', 'ASSISTANT', 'NURSE']],
    ['crear etiqueta', PatientTagsController, tags.create, ['CLINIC_ADMIN']],
    ['cambiar etiqueta', PatientTagsController, tags.update, ['CLINIC_ADMIN']],
    ['eliminar etiqueta', PatientTagsController, tags.remove, ['CLINIC_ADMIN']],
  ];

  it.each(routes.flatMap(([name, controller, handler, allowed]) => ALL.map((role) => [name, role, allowed.includes(role), controller, handler] as const)))(
    '%s con rol %s → permitido: %s', (_name, role, allowed, controller, handler) => {
      const ctx = {
        getHandler: () => handler, getClass: () => controller,
        switchToHttp: () => ({ getRequest: () => ({ context: { user: { role } } }) }),
      } as unknown as ExecutionContext;
      if (allowed) expect(guard.canActivate(ctx)).toBe(true);
      else expect(() => guard.canActivate(ctx)).toThrow(ForbiddenException);
    },
  );
});
