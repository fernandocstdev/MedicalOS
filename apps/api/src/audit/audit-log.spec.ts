import { ForbiddenException, type ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { PrismaClient } from '@medicalos/db';
import { USER_ROLES, type UserRoleName } from '@medicalos/types';
import type { RequestContext } from '../auth/request-context';
import { RolesGuard } from '../auth/roles.guard';
import { AuditLogController } from './audit-log.controller';
import { AuditLogService } from './audit-log.service';
import { AuditService } from './audit.service';

const ADMIN   = '7d1f0c0e-2b4a-4c3e-9f3a-000000000001';
const DOCTOR  = '7d1f0c0e-2b4a-4c3e-9f3a-000000000002';
const PATIENT = '7d1f0c0e-2b4a-4c3e-9f3a-000000000003';
const OPEN    = '7d1f0c0e-2b4a-4c3e-9f3a-000000000004';
const PRIVATE = '7d1f0c0e-2b4a-4c3e-9f3a-000000000005';
const FILE    = '7d1f0c0e-2b4a-4c3e-9f3a-000000000006';
const CHARGE  = '7d1f0c0e-2b4a-4c3e-9f3a-000000000007';

const sofia = { id: PATIENT, firstName: 'Sofía', lastName: 'Ramírez', deletedAt: null as Date | null };
const encounter = (id: string, confidential: boolean) => ({
  id, providerId: 'p-psico', specialtyRecord: { patient: sofia, specialty: { id: confidential ? 's-psico' : 's-general', confidential } },
});
const log = (id: string, action: string, entityType: string, entityId: string, extra: object = {}) => ({
  id, action, entityType, entityId, userId: DOCTOR, user: { firstName: 'Laura', lastName: 'Méndez' }, changes: null, ipAddress: '10.0.0.1',
  createdAt: new Date('2026-12-28T18:00:00Z'), ...extra,
});

function dbWith(rows: object[], { patient = sofia as object | null, provider = null as object | null } = {}) {
  const many = (value: object[] = []) => ({ findMany: jest.fn().mockResolvedValue(value) });
  return {
    auditLog:         { ...many(rows), create: jest.fn().mockResolvedValue({}) },
    patient:          { ...many([sofia]), findUnique: jest.fn().mockResolvedValue(patient) },
    provider:         { ...many(), findUnique: jest.fn().mockResolvedValue(provider) },
    appointment:      many(), quote: many(), arcoRequest: many(), clinicalDocument: many(),
    encounter:        many([encounter(OPEN, false), encounter(PRIVATE, true)]),
    patientFile:      many([{ id: FILE, patient: sofia, encounter: encounter(PRIVATE, true) }]),
    charge:           many([{ id: CHARGE, folio: 12, patient: sofia }]),
    user:             many([{ id: DOCTOR, firstName: 'Laura', lastName: 'Méndez' }]),
  };
}
type Db = ReturnType<typeof dbWith>;
const service = new AuditLogService();
const admin = { id: ADMIN, role: 'CLINIC_ADMIN' } as const;
const list = (db: Db, query = {}) => service.list(db as unknown as PrismaClient, 'America/Mexico_City', admin, query);

describe('AuditLogService', () => {
  it('dice quién hizo qué, sobre qué paciente y con qué folio', async () => {
    const { items, hasMore } = await list(dbWith([
      log('a', 'patient.update', 'Patient', PATIENT, { changes: { fields: ['phone'] } }),
      log('b', 'charge.pay', 'Charge', CHARGE, { changes: { fields: ['amount'] } }),
      log('c', 'encounter.update', 'Encounter', OPEN, { changes: { fields: ['form.waist_cm'] } }),
    ]));
    expect(hasMore).toBe(false);
    expect(items[0]).toEqual({
      id: 'a', at: '2026-12-28T18:00:00.000Z', by: { firstName: 'Laura', lastName: 'Méndez' }, kind: 'CHANGE', action: 'patient.update',
      patient: { id: PATIENT, firstName: 'Sofía', lastName: 'Ramírez', deleted: false }, subject: null, folio: null, fields: ['phone'], ip: '10.0.0.1',
    });
    expect(items[1]).toMatchObject({ action: 'charge.pay', folio: 12, fields: [], patient: { id: PATIENT } });
    // Los campos de una consulta no salen: describirían la nota
    expect(items[2]).toMatchObject({ action: 'encounter.update', fields: [], patient: { id: PATIENT } });
  });

  it('de una consulta confidencial, el administrador solo ve quién, cuándo y si leyó o cambió', async () => {
    const rows = [log('a', 'encounter.dental.add', 'Encounter', PRIVATE), log('b', 'patient-file.read', 'PatientFile', FILE)];
    const { items } = await list(dbWith(rows));
    expect(items.map(({ action, kind, patient }) => [action, kind, patient?.id])).toEqual([[null, 'CHANGE', PATIENT], [null, 'READ', PATIENT]]);

    const own = await list(dbWith(rows, { provider: { id: 'p-otro', specialtyId: 's-psico' } }));
    expect(own.items.map(({ action }) => action)).toEqual(['encounter.dental.add', 'patient-file.read']);
  });

  it('nombra a la persona del equipo afectada, salvo que sea quien lo hizo', async () => {
    const { items } = await list(dbWith([
      log('a', 'user.update', 'User', DOCTOR, { userId: ADMIN, changes: { fields: ['role'] } }),
      log('b', 'report.payments.export', 'User', DOCTOR),
    ]));
    expect(items[0]).toMatchObject({ subject: { firstName: 'Laura' }, fields: ['role'], patient: null });
    expect(items[1]).toMatchObject({ subject: null, kind: 'EXPORT' });
  });

  it('por paciente busca también en sus consultas, archivos y cobros', async () => {
    const db = dbWith([]);
    const { patient } = await list(db, { patientId: PATIENT });
    expect(patient).toEqual({ id: PATIENT, firstName: 'Sofía', lastName: 'Ramírez', deleted: false });
    expect(db.auditLog.findMany.mock.calls[0][0].where.AND[1]).toEqual({ OR: [
      { entityType: 'Patient', entityId: { in: [PATIENT] } }, { entityType: 'Encounter', entityId: { in: [OPEN, PRIVATE] } },
      { entityType: 'PatientFile', entityId: { in: [FILE] } }, { entityType: 'Charge', entityId: { in: [CHARGE] } },
    ] });
  });

  it('las fechas son días completos en la zona de la clínica', async () => {
    const db = dbWith([]);
    await list(db, { from: '2026-12-01', to: '2026-12-02' });
    expect(db.auditLog.findMany.mock.calls[0][0].where.createdAt).toEqual({ gte: new Date('2026-12-01T06:00:00Z'), lt: new Date('2026-12-03T06:00:00Z') });
  });

  it('avisa si quedan registros anteriores y continúa desde el último visto', async () => {
    const db = dbWith(Array.from({ length: 51 }, (_, i) => log(String(i), 'patient.read', 'Patient', PATIENT)));
    const { items, hasMore } = await list(db, { before: OPEN });
    expect([items.length, hasMore]).toEqual([50, true]);
    expect(db.auditLog.findMany.mock.calls[0][0]).toMatchObject({ cursor: { id: OPEN }, skip: 1, take: 51 });
  });
});

describe('AuditLogController', () => {
  const controller = new AuditLogController(service, new AuditService());
  const run = (db: Db, query = {}) => controller.list({ db, user: admin, tenant: { timezone: 'America/Mexico_City' } } as unknown as RequestContext, query, '10.0.0.9');

  it('consultarla queda registrado: a nombre del paciente si se filtró por uno', async () => {
    const db = dbWith([]);
    await run(db);
    await run(db, { patientId: PATIENT });
    expect(db.auditLog.create.mock.calls.map(([{ data }]) => [data.userId, data.action, data.entityType, data.entityId])).toEqual([
      [ADMIN, 'audit.read', 'User', ADMIN], [ADMIN, 'audit.read', 'Patient', PATIENT],
    ]);
  });

  it('si no se puede registrar la consulta, no se entrega', async () => {
    const db = dbWith([]);
    db.auditLog.create.mockRejectedValue(new Error('sin conexión'));
    await expect(run(db)).rejects.toThrow('sin conexión');
  });

  it('solo entra el administrador', () => {
    const guard = new RolesGuard(new Reflector());
    const canRead = (role: UserRoleName) => {
      const context = {
        getHandler: () => AuditLogController.prototype.list, getClass: () => AuditLogController,
        switchToHttp: () => ({ getRequest: () => ({ context: { user: { role } } }) }),
      } as unknown as ExecutionContext;
      try { return guard.canActivate(context); } catch (error) { if (error instanceof ForbiddenException) return false; throw error; }
    };
    expect(USER_ROLES.filter(canRead)).toEqual(['CLINIC_ADMIN']);
  });
});
