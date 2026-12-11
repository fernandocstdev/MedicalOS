import { ForbiddenException, type ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { PrismaClient } from '@medicalos/db';
import type { UserRoleName } from '@medicalos/types';
import type { IssueDocumentInput } from '@medicalos/validations';
import { RolesGuard } from '../auth/roles.guard';
import { DocumentsController } from './documents.controller';
import { DocumentsService } from './documents.service';
import { EncountersService } from './encounters.service';

const NOW = new Date('2026-12-10T16:00:00Z');
const ana = { firstName: 'Ana', lastName: 'Ruiz' };
const DOCTOR = { id: 'u-doc', role: 'DOCTOR' as const };
const ADMIN  = { id: 'u-admin', role: 'CLINIC_ADMIN' as const };
const BRANCH = { id: 'b1', name: 'Centro', address: 'Calle 1', phone: '5512345678' };
const input: IssueDocumentInput = { type: 'CERTIFICATE', content: { body: 'Sano' } };
const error = async (promise: Promise<unknown>) => {
  const e = await promise.then(() => { throw new Error('debió fallar'); }, (x: { getResponse(): { code?: string } }) => x);
  return e.getResponse().code;
};

function setup({ confidential = false, branchId = 'b1' as string | null, branches = [BRANCH], cancelled = false } = {}) {
  const encounter = {
    id: 'e1', providerId: 'prov-doc', branchId,
    specialtyRecord: {
      specialty: { id: 'sp', name: 'X', confidential },
      patient: { id: 'p1', firstName: 'Eva', lastName: 'Paz', dateOfBirth: new Date('1990-01-02'), sex: 'FEMALE' },
    },
    provider: { id: 'prov-doc', specialtyId: 'sp', user: ana },
  };
  const doc = {
    id: 'd1', encounterId: 'e1', type: 'CERTIFICATE', folio: 7, content: { body: 'Sano' }, letterhead: {}, issuedAt: NOW,
    cancelledAt: cancelled ? NOW : null, cancelReason: null, cancelledBy: null, encounter,
  };
  const db = {
    encounter: { findFirst: jest.fn().mockResolvedValue(encounter) },
    patient:   { findFirst: jest.fn().mockResolvedValue({ id: 'p1' }) },
    provider: {
      findUnique:        jest.fn().mockImplementation(({ where }) => Promise.resolve(where.userId === 'u-doc' ? { id: 'prov-doc', specialtyId: 'sp' } : null)),
      findUniqueOrThrow: jest.fn().mockResolvedValue({ specialty: 'General', licenseNumber: '123456', degreeInstitution: 'UNAM', user: ana }),
    },
    branch: { findUnique: jest.fn().mockResolvedValue(BRANCH), findMany: jest.fn().mockResolvedValue(branches) },
    clinicalDocument: {
      findFirst: jest.fn().mockResolvedValue(doc), findMany: jest.fn().mockResolvedValue([doc]),
      create: jest.fn().mockResolvedValue({ id: 'd1' }), updateMany: jest.fn().mockResolvedValue({ count: 1 }),
    },
  };
  return { db, client: db as unknown as PrismaClient };
}

const service = new DocumentsService(new EncountersService());
const tenant = { name: 'Clínica' };

describe('DocumentsService', () => {
  it('emite con los datos impresos copiados', async () => {
    const { db, client } = setup();
    expect(await service.issue(client, tenant, DOCTOR, 'e1', input)).toMatchObject({ folio: 7, canCancel: true });
    expect(db.clinicalDocument.create.mock.calls[0][0].data).toMatchObject({
      type: 'CERTIFICATE', issuedById: 'u-doc',
      letterhead: {
        clinicName: 'Clínica', branch: { address: 'Calle 1' }, provider: { licenseNumber: '123456', degreeInstitution: 'UNAM' },
        patient: { dateOfBirth: '1990-01-02' },
      },
    });
  });

  it('solo emite quien atiende', async () => {
    const { db, client } = setup();
    expect(await error(service.issue(client, tenant, ADMIN, 'e1', input))).toBe('NOT_YOUR_ENCOUNTER');
    expect(db.clinicalDocument.create).not.toHaveBeenCalled();
  });

  it('sin sucursal en la consulta usa la única activa; si hay varias, la pide', async () => {
    await expect(service.issue(setup({ branchId: null }).client, tenant, DOCTOR, 'e1', input)).resolves.toBeDefined();
    const many = setup({ branchId: null, branches: [BRANCH, { ...BRANCH, id: 'b2' }] });
    expect(await error(service.issue(many.client, tenant, DOCTOR, 'e1', input))).toBe('BRANCH_REQUIRED');
  });

  it('confidencial: ni el administrador los lee ni aparecen en la lista del paciente', async () => {
    const { client } = setup({ confidential: true });
    expect(await error(service.get(client, ADMIN, 'd1'))).toBe('CONFIDENTIAL');
    expect(await service.listByPatient(client, ADMIN, 'p1')).toEqual([]);
    expect(await service.listByPatient(client, DOCTOR, 'p1')).toHaveLength(1);
  });

  it('cancela una sola vez, y solo un profesional de la especialidad', async () => {
    const { db, client } = setup();
    await service.cancel(client, DOCTOR, 'd1', { reason: 'Error' }, NOW);
    expect(db.clinicalDocument.updateMany).toHaveBeenCalledWith({
      where: { id: 'd1', cancelledAt: null }, data: { cancelledAt: NOW, cancelledById: 'u-doc', cancelReason: 'Error' },
    });
    expect(await error(service.cancel(client, ADMIN, 'd1', { reason: 'x' }))).toBe('NOT_YOUR_ENCOUNTER');
    expect(await error(service.cancel(setup({ cancelled: true }).client, DOCTOR, 'd1', { reason: 'x' }))).toBe('ALREADY_CANCELLED');
  });
});

describe('DocumentsController: solo Administrador y Médico', () => {
  const guard = new RolesGuard(new Reflector());
  const roles: UserRoleName[] = ['CLINIC_ADMIN', 'DOCTOR', 'RECEPTIONIST', 'ASSISTANT', 'NURSE', 'ACCOUNTANT'];
  const handlers = ['listByPatient', 'listByEncounter', 'issue', 'get', 'cancel'] as const;
  it.each(handlers.flatMap((h) => roles.map((r) => [h, r] as const)))('%s con rol %s', (handler, role) => {
    const ctx = {
      getHandler: () => DocumentsController.prototype[handler], getClass: () => DocumentsController,
      switchToHttp: () => ({ getRequest: () => ({ context: { user: { role } } }) }),
    } as unknown as ExecutionContext;
    if (role === 'CLINIC_ADMIN' || role === 'DOCTOR') expect(guard.canActivate(ctx)).toBe(true);
    else expect(() => guard.canActivate(ctx)).toThrow(ForbiddenException);
  });
});
