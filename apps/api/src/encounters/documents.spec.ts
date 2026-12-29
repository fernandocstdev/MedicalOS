import { ForbiddenException, type ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { PrismaClient } from '@medicalos/db';
import type { UserRoleName } from '@medicalos/types';
import type { IssueDocumentInput } from '@medicalos/validations';
import { RolesGuard } from '../auth/roles.guard';
import { ConsentTemplatesController } from './consent-templates.controller';
import type { StorageService } from '../storage/storage.service';
import { DocumentsController } from './documents.controller';
import { DocumentsService } from './documents.service';
import type { EncounterDto } from './encounter-dto';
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

const STORED = { clinicName: 'Clínica', logoKey: 'clinics/t/logo/1' };

function setup({ confidential = false, letterhead = STORED as object, branchId = 'b1' as string | null, branches = [BRANCH], cancelled = false, type = 'CERTIFICATE', content = { body: 'Sano' } as object, signedFiles = [] as object[], linked = 1, status = 'DRAFT' } = {}) {
  const encounter = {
    id: 'e1', providerId: 'prov-doc', branchId, status, specialtyRecordId: 'rec',
    specialtyRecord: {
      specialty: { id: 'sp', name: 'X', confidential },
      patient: { id: 'p1', recordNumber: 12, firstName: 'Eva', lastName: 'Paz', dateOfBirth: new Date('1990-01-02'), sex: 'FEMALE' },
    },
    provider: { id: 'prov-doc', specialtyId: 'sp', user: ana },
  };
  const doc = {
    id: 'd1', encounterId: 'e1', type, folio: 7, content, signedFiles, letterhead, issuedAt: NOW,
    cancelledAt: cancelled ? NOW : null, cancelReason: null, cancelledBy: null, encounter,
  };
  const db = {
    encounter: { findFirst: jest.fn().mockResolvedValue(encounter), findMany: jest.fn(), count: jest.fn() },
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
  const patientFile = { updateMany: jest.fn().mockImplementation(({ data }) => Promise.resolve({ count: data.documentId ? linked : 0 })) };
  const all = { ...db, patientFile, $transaction: (run: (tx: object) => unknown) => run({ patientFile }) };
  return { db: all, client: all as unknown as PrismaClient };
}

const storage = { enabled: true, downloadUrl: (key: string) => Promise.resolve(`https://ver/${key}`) } as unknown as StorageService;
const service = new DocumentsService(new EncountersService(), storage);
const tenant = { name: 'Clínica', logoKey: 'clinics/t/logo/1' };

describe('DocumentsService', () => {
  it('emite con los datos impresos copiados', async () => {
    const { db, client } = setup();
    expect(await service.issue(client, tenant, DOCTOR, 'e1', input)).toMatchObject({ folio: 7, canCancel: true });
    expect(db.clinicalDocument.create.mock.calls[0][0].data).toMatchObject({
      type: 'CERTIFICATE', issuedById: 'u-doc',
      letterhead: {
        clinicName: 'Clínica', logoKey: 'clinics/t/logo/1', branch: { address: 'Calle 1' }, provider: { licenseNumber: '123456', degreeInstitution: 'UNAM' },
        patient: { dateOfBirth: '1990-01-02', recordNumber: 12 },
      },
    });
  });

  it('da el enlace al logotipo con que se emitió, no su ubicación', async () => {
    const { letterhead } = await service.get(setup().client, DOCTOR, 'd1');
    expect(letterhead).toEqual({ clinicName: 'Clínica', logoUrl: 'https://ver/clinics/t/logo/1' });
    const old = await service.get(setup({ letterhead: { clinicName: 'Clínica' } }).client, DOCTOR, 'd1');
    expect(old.letterhead.logoUrl).toBeNull();
    const disabled = new DocumentsService(new EncountersService(), { enabled: false } as StorageService);
    expect((await disabled.get(setup().client, DOCTOR, 'd1')).letterhead.logoUrl).toBeNull();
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

describe('DocumentsService: hoja de la consulta', () => {
  const sheet = (options: object, user: typeof DOCTOR | typeof ADMIN = DOCTOR, branchId?: string) => {
    const { db, client } = setup(options);
    const encounters = new EncountersService();
    jest.spyOn(encounters, 'get').mockResolvedValue({ id: 'e1' } as EncounterDto);
    return { db, result: new DocumentsService(encounters, storage).sheet(client, tenant, user, 'e1', branchId) };
  };

  it('lleva la consulta y el membrete, sin guardar nada', async () => {
    const { db, result } = sheet({ status: 'SIGNED' }, ADMIN);
    expect(await result).toMatchObject({
      id: 'e1', letterhead: { clinicName: 'Clínica', logoUrl: 'https://ver/clinics/t/logo/1', branch: { address: 'Calle 1' }, patient: { recordNumber: 12 } },
    });
    expect(db.clinicalDocument.create).not.toHaveBeenCalled();
  });

  it('solo firmada, y solo para quien puede leer la nota', async () => {
    expect(await error(sheet({ status: 'DRAFT' }).result)).toBe('NOT_SIGNED');
    expect(await error(sheet({ status: 'SIGNED', confidential: true }, ADMIN).result)).toBe('CONFIDENTIAL');
  });

  it('sin sucursal y con varias activas, pide elegir una', async () => {
    const options = { status: 'SIGNED', branchId: null, branches: [BRANCH, { ...BRANCH, id: 'b2' }] };
    expect(await error(sheet(options).result)).toBe('BRANCH_REQUIRED');
    await expect(sheet(options, DOCTOR, 'b1').result).resolves.toBeDefined();
  });
});

describe('DocumentsService: borrador del resumen', () => {
  it('reúne esta consulta y las firmadas del mismo apartado que puede leer', async () => {
    const { db, client } = setup();
    const note = { reason: 'Tos', currentIllness: null, physicalExam: null, prognosis: null, plan: null, diagnoses: [] };
    db.encounter.count.mockResolvedValue(25);
    db.encounter.findMany.mockResolvedValue([{
      id: 'e1', startedAt: NOW, ...note, files: [{ name: 'BH', createdAt: NOW }],
      documents: [{ type: 'STUDY_ORDER', folio: 3, issuedAt: NOW, content: { items: [{ name: 'BH' }] } }],
    }]);
    expect(await service.summarySource(client, DOCTOR, 'e1')).toEqual({
      total: 25,
      encounters: [{
        id: 'e1', date: NOW.toISOString(), note, studies: [{ name: 'BH', createdAt: NOW.toISOString() }],
        documents: [{ type: 'STUDY_ORDER', folio: 3, issuedAt: NOW.toISOString(), content: { items: [{ name: 'BH' }] } }],
      }],
    });
    expect(db.encounter.findMany.mock.calls[0][0].where).toMatchObject({ specialtyRecordId: 'rec', OR: [{ id: 'e1' }, { status: 'SIGNED' }] });
  });

  it('solo para quien atiende la consulta', async () => {
    const { db, client } = setup();
    expect(await error(service.summarySource(client, ADMIN, 'e1'))).toBe('NOT_YOUR_ENCOUNTER');
    expect(db.encounter.findMany).not.toHaveBeenCalled();
  });
});

describe('DocumentsService: consentimiento firmado', () => {
  const consent = { type: 'CONSENT', content: { title: 'Extracción dental' } };
  const file = { id: 'f1', name: 'Firmado', createdAt: NOW, uploadedBy: ana };

  it('queda pendiente hasta ligarle el archivo; cancelado, ya no', async () => {
    const summary = async (options: object) => (await service.listByEncounter(setup({ ...consent, ...options }).client, DOCTOR, 'e1'))[0];
    expect(await summary({})).toMatchObject({ title: 'Extracción dental', signature: 'PENDING' });
    expect(await summary({ signedFiles: [file] })).toMatchObject({ signature: 'SIGNED' });
    expect(await summary({ cancelled: true })).toMatchObject({ signature: null });
    expect((await service.listByEncounter(setup().client, DOCTOR, 'e1'))[0]).toMatchObject({ title: null, signature: null });
    expect(await service.get(setup({ ...consent, signedFiles: [file] }).client, DOCTOR, 'd1')).toMatchObject({ signedFile: { id: 'f1', name: 'Firmado' }, canSetSignedFile: true });
  });

  it('liga un consentimiento del mismo paciente, de esa consulta o de la ficha, y suelta el anterior', async () => {
    const { db, client } = setup(consent);
    await service.setSignedFile(client, DOCTOR, 'd1', 'f1');
    const [release, link] = db.patientFile.updateMany.mock.calls.map(([args]) => args);
    expect(release).toEqual({ where: { documentId: 'd1', removedAt: null, id: { not: 'f1' } }, data: { documentId: null } });
    expect(link).toEqual({
      where: {
        id: 'f1', patientId: 'p1', category: 'CONSENT', removedAt: null,
        AND: [{ OR: [{ encounterId: null }, { encounterId: 'e1' }] }, { OR: [{ documentId: null }, { documentId: 'd1' }] }],
      },
      data: { documentId: 'd1', encounterId: 'e1' },
    });
  });

  it('rechaza otro archivo, otro tipo de documento, uno cancelado o a quien no es de la especialidad', async () => {
    const attempt = (options: object, user: typeof DOCTOR | typeof ADMIN = DOCTOR) => error(service.setSignedFile(setup({ ...consent, ...options }).client, user, 'd1', 'f1'));
    expect(await attempt({ linked: 0 })).toBe('FILE_NOT_AVAILABLE');
    expect(await attempt({ type: 'CERTIFICATE' })).toBe('NOT_CONSENT');
    expect(await attempt({ cancelled: true })).toBe('ALREADY_CANCELLED');
    expect(await attempt({}, ADMIN)).toBe('NOT_YOUR_ENCOUNTER');
  });
});

it('textos de consentimiento: los lee quien atiende y los cambia solo el administrador', () => {
  const guard = new RolesGuard(new Reflector());
  const allowed = (handler: 'list' | 'create' | 'replace' | 'remove') => (['CLINIC_ADMIN', 'DOCTOR', 'RECEPTIONIST', 'ASSISTANT', 'NURSE', 'ACCOUNTANT'] as UserRoleName[]).filter((role) => {
    try {
      return guard.canActivate({
        getHandler: () => ConsentTemplatesController.prototype[handler], getClass: () => ConsentTemplatesController,
        switchToHttp: () => ({ getRequest: () => ({ context: { user: { role } } }) }),
      } as unknown as ExecutionContext);
    } catch {
      return false;
    }
  });
  expect(allowed('list')).toEqual(['CLINIC_ADMIN', 'DOCTOR']);
  for (const handler of ['create', 'replace', 'remove'] as const) expect(allowed(handler)).toEqual(['CLINIC_ADMIN']);
});

describe('DocumentsController: solo Administrador y Médico', () => {
  const guard = new RolesGuard(new Reflector());
  const roles: UserRoleName[] = ['CLINIC_ADMIN', 'DOCTOR', 'RECEPTIONIST', 'ASSISTANT', 'NURSE', 'ACCOUNTANT'];
  const handlers = ['listByPatient', 'listByEncounter', 'sheet', 'summarySource', 'issue', 'get', 'cancel', 'setSignedFile'] as const;
  it.each(handlers.flatMap((h) => roles.map((r) => [h, r] as const)))('%s con rol %s', (handler, role) => {
    const ctx = {
      getHandler: () => DocumentsController.prototype[handler], getClass: () => DocumentsController,
      switchToHttp: () => ({ getRequest: () => ({ context: { user: { role } } }) }),
    } as unknown as ExecutionContext;
    if (role === 'CLINIC_ADMIN' || role === 'DOCTOR') expect(guard.canActivate(ctx)).toBe(true);
    else expect(() => guard.canActivate(ctx)).toThrow(ForbiddenException);
  });
});
