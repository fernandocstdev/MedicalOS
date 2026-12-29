import { ForbiddenException, type ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { PrismaClient } from '@medicalos/db';
import type { UserRoleName } from '@medicalos/types';
import { RolesGuard } from '../auth/roles.guard';
import type { StorageService } from '../storage/storage.service';
import { DocumentsService } from './documents.service';
import { EncountersService } from './encounters.service';
import { StudyOrdersController } from './study-orders.controller';
import { StudyOrdersService } from './study-orders.service';

const NOW    = new Date('2026-12-10T16:00:00Z');
const ana    = { firstName: 'Ana', lastName: 'Ruiz' };
const DOCTOR = { id: 'u-doc', role: 'DOCTOR' as const };
const ADMIN  = { id: 'u-admin', role: 'CLINIC_ADMIN' as const };
const result = (id: string, ...studyItems: number[]) => ({ id, name: id, createdAt: NOW, uploadedBy: ana, studyItems });
const error  = async (promise: Promise<unknown>) => {
  const e = await promise.then(() => { throw new Error('debió fallar'); }, (x: { getResponse(): { code?: string } }) => x);
  return e.getResponse().code;
};

function setup({ files = [] as object[], closure = null as object | null, cancelled = false, type = 'STUDY_ORDER', placed = 1, moved = 0 } = {}) {
  const encounter = {
    id: 'e1', providerId: 'prov', specialtyRecordId: 'rec', provider: { user: ana },
    specialtyRecord: { specialty: { id: 'sp', name: 'X', confidential: false }, patient: { id: 'p1' } },
  };
  const order = {
    id: 'd1', encounterId: 'e1', type, folio: 7, content: { items: [{ name: 'BH' }, { name: 'QS' }] }, files, closure, letterhead: {}, issuedAt: NOW,
    cancelledAt: cancelled ? NOW : null, cancelReason: null, cancelledBy: null, encounter,
  };
  const db = {
    provider:          { findUnique: jest.fn().mockImplementation(({ where }) => Promise.resolve(where.userId === 'u-doc' ? { id: 'prov', specialtyId: 'sp' } : null)) },
    clinicalDocument:  { findFirst: jest.fn().mockResolvedValue(order), findMany: jest.fn().mockResolvedValue([order]), updateMany: jest.fn().mockResolvedValue({ count: 1 }) },
    patientFile:       {
      findMany:   jest.fn().mockResolvedValue([{ id: 'f9', name: 'Suelto' }]),
      updateMany: jest.fn().mockImplementation(({ where }) => Promise.resolve({ count: where.encounterId === null ? moved : placed })),
    },
    studyOrderClosure: { createMany: jest.fn(), deleteMany: jest.fn() },
    $queryRaw:         jest.fn().mockResolvedValue([{ id: 'd1' }]),
  };
  return { db, client: db as unknown as PrismaClient };
}

const documents = new DocumentsService(new EncountersService(), { enabled: false } as StorageService);
const orders    = new StudyOrdersService(documents);

describe('seguimiento de una orden de estudios', () => {
  it('cuenta los estudios que faltan, no los archivos', async () => {
    const read = async (options: object) => (await documents.get(setup(options).client, DOCTOR, 'd1')).studies;
    expect(await read({})).toEqual({ total: 2, missing: 2, closed: false });
    expect(await read({ files: [result('a', 0), result('b', 0)] })).toEqual({ total: 2, missing: 1, closed: false });
    expect(await read({ files: [result('a', 0, 1)] })).toEqual({ total: 2, missing: 0, closed: false });
    expect(await read({ cancelled: true })).toBeNull();
    expect(await read({ type: 'CERTIFICATE' })).toBeNull();
  });

  it('muestra los resultados y lo que se puede ligar; sin permiso de edición, solo los resultados', async () => {
    const { db, client } = setup({ files: [result('a', 1)] });
    expect((await documents.get(client, DOCTOR, 'd1')).followUp).toMatchObject({ canEdit: true, results: [{ id: 'a', items: [1] }], candidates: [{ id: 'f9' }] });
    expect(db.patientFile.findMany.mock.calls[0][0].where).toMatchObject({ documentId: null, AND: [{ patientId: 'p1', category: { in: ['STUDY', 'XRAY'] }, removedAt: null }] });
    expect((await documents.get(client, ADMIN, 'd1')).followUp).toMatchObject({ canEdit: false, results: [{ id: 'a' }], candidates: [] });
  });

  it('liga un resultado con sus estudios; el de la ficha pasa a la consulta', async () => {
    const other = setup();
    await orders.addResult(other.client, DOCTOR, 'd1', { fileId: 'f1', items: [1, 0, 1] });
    expect(other.db.patientFile.updateMany.mock.calls[0][0].data).toEqual({ documentId: 'd1', studyItems: [0, 1] });
    const loose = setup({ placed: 0, moved: 1 });
    await orders.addResult(loose.client, DOCTOR, 'd1', { fileId: 'f1', items: [0] });
    expect(loose.db.patientFile.updateMany.mock.calls[1][0].data).toEqual({ documentId: 'd1', studyItems: [0], encounterId: 'e1' });
  });

  it('rechaza un estudio que no se pidió, un archivo ajeno, otro documento o a quien no es de la especialidad', async () => {
    const attempt = (options: object, items = [0], user: typeof DOCTOR | typeof ADMIN = DOCTOR) => error(orders.addResult(setup(options).client, user, 'd1', { fileId: 'f1', items }));
    expect(await attempt({}, [2])).toBe('UNKNOWN_STUDY');
    expect(await attempt({ placed: 0 })).toBe('FILE_NOT_AVAILABLE');
    expect(await attempt({ type: 'CERTIFICATE' })).toBe('NOT_STUDY_ORDER');
    expect(await attempt({ cancelled: true })).toBe('ALREADY_CANCELLED');
    expect(await attempt({}, [0], ADMIN)).toBe('NOT_YOUR_ENCOUNTER');
  });

  it('deja de esperar solo si falta algo, y se puede deshacer', async () => {
    const { db, client } = setup();
    await orders.close(client, DOCTOR, 'd1', { reason: 'No se lo hizo' });
    expect(db.studyOrderClosure.createMany).toHaveBeenCalledWith({ data: { documentId: 'd1', reason: 'No se lo hizo', closedById: 'u-doc' }, skipDuplicates: true });
    await orders.reopen(client, DOCTOR, 'd1');
    expect(db.studyOrderClosure.deleteMany).toHaveBeenCalledWith({ where: { documentId: 'd1' } });
    expect(await error(orders.close(setup({ files: [result('a', 0, 1)] }).client, DOCTOR, 'd1', { reason: 'x' }))).toBe('NOTHING_PENDING');
    expect(await error(orders.close(setup({ closure: { reason: 'x', closedAt: NOW, closedBy: ana } }).client, DOCTOR, 'd1', { reason: 'x' }))).toBe('NOTHING_PENDING');
  });

  it('al cancelar la orden suelta sus resultados', async () => {
    const { db, client } = setup({ files: [result('a', 0)] });
    await documents.cancel(client, DOCTOR, 'd1', { reason: 'Error' });
    expect(db.patientFile.updateMany).toHaveBeenCalledWith({ where: { documentId: 'd1' }, data: { documentId: null, studyItems: [] } });
  });

  it('pendientes: dice qué falta; sin perfil de médico no hay', async () => {
    const { db, client } = setup({ files: [result('a', 0)] });
    expect(await orders.pending(client, DOCTOR)).toMatchObject([{ id: 'd1', patient: { id: 'p1' }, missing: ['QS'] }]);
    db.$queryRaw.mockClear();
    expect(await orders.pending(client, ADMIN)).toEqual([]);
    expect(db.$queryRaw).not.toHaveBeenCalled();
  });
});

describe('StudyOrdersController: solo Administrador y Médico', () => {
  const guard = new RolesGuard(new Reflector());
  const roles: UserRoleName[] = ['CLINIC_ADMIN', 'DOCTOR', 'RECEPTIONIST', 'ASSISTANT', 'NURSE', 'ACCOUNTANT'];
  it.each((['pending', 'addResult', 'removeResult', 'close', 'reopen'] as const).flatMap((h) => roles.map((r) => [h, r] as const)))('%s con rol %s', (handler, role) => {
    const ctx = {
      getHandler: () => StudyOrdersController.prototype[handler], getClass: () => StudyOrdersController,
      switchToHttp: () => ({ getRequest: () => ({ context: { user: { role } } }) }),
    } as unknown as ExecutionContext;
    if (role === 'CLINIC_ADMIN' || role === 'DOCTOR') expect(guard.canActivate(ctx)).toBe(true);
    else expect(() => guard.canActivate(ctx)).toThrow(ForbiddenException);
  });
});
