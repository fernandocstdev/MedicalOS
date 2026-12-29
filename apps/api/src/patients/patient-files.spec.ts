import { ConflictException, ForbiddenException, NotFoundException, type ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import type { PrismaClient } from '@medicalos/db';
import { MAX_PHOTO_BYTES, type UserRoleName } from '@medicalos/types';
import { RolesGuard } from '../auth/roles.guard';
import { API_CONFIG } from '../config/api-config';
import { StorageModule } from '../storage/storage.module';
import type { StorageService } from '../storage/storage.service';
import { exportFiles, PatientFilesService, withExtension } from './patient-files';
import { PatientFileLinksController, PatientFilesController } from './patient-files.controller';
import { PatientsModule } from './patients.module';
import { PatientsService } from './patients.service';

const PATIENT = '7d1f0c0e-2b4a-4c3e-9f3a-1a2b3c4d5e6f';
const UPLOAD  = '0c1f0c0e-2b4a-4c3e-9f3a-1a2b3c4d5e6f';
const FILE    = '1c1f0c0e-2b4a-4c3e-9f3a-1a2b3c4d5e6f';
const tenant  = { id: 'tenant-1' };
const admin        = { id: 'u-admin', role: 'CLINIC_ADMIN' as const };
const doctor       = { id: 'u-doc', role: 'DOCTOR' as const };
const receptionist = { id: 'u-rec', role: 'RECEPTIONIST' as const };
const TEMP = `uploads/tenant-1/${PATIENT}/${UPLOAD}`;
const pdf  = { size: 1000, etag: '"e1"', head: Buffer.from('%PDF-1.7') };
const png  = { size: 1000, etag: '"e1"', head: Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]) };
const ENCOUNTER = '2c1f0c0e-2b4a-4c3e-9f3a-1a2b3c4d5e6f';
const nurse        = { id: 'u-nurse', role: 'NURSE' as const };
const PSYCHOLOGY = { id: 'sp-psi', name: 'Psicología', confidential: true };
const DENTAL     = { id: 'sp-dent', name: 'Odontología', confidential: false };
const NOT_CONFIDENTIAL = { specialtyRecord: { specialty: { confidential: false } } };
const ADMINISTRATIVE = ['IDENTIFICATION', 'INSURANCE', 'OTHER'];

function setup({ object = pdf as object | null, patient = { id: PATIENT, photoKey: null as string | null } as object | null, file = null as object | null, encounter = null as object | null, provider = null as object | null } = {}) {
  const storage = {
    uploadUrl: jest.fn().mockResolvedValue('https://subir'), downloadUrl: jest.fn().mockResolvedValue('https://ver'),
    inspect: jest.fn().mockResolvedValue(object), copy: jest.fn().mockResolvedValue(true), discard: jest.fn().mockResolvedValue(undefined),
  };
  const db = {
    patient:     { findFirst: jest.fn().mockResolvedValue(patient), update: jest.fn().mockResolvedValue({}) },
    patientFile: { create: jest.fn().mockResolvedValue({}), findFirst: jest.fn().mockResolvedValue(file), findMany: jest.fn().mockResolvedValue([]), update: jest.fn().mockResolvedValue({}), updateMany: jest.fn().mockResolvedValue({ count: 1 }), count: jest.fn().mockResolvedValue(0) },
    encounter:   { findFirst: jest.fn().mockResolvedValue(encounter) },
    provider:    { findUnique: jest.fn().mockResolvedValue(provider) },
  };
  return { storage, db, prisma: db as unknown as PrismaClient, service: new PatientFilesService(storage as unknown as StorageService) };
}

const codeOf = async (promise: Promise<unknown>) => {
  const error = await promise.catch((e: unknown) => e);
  expect(error).toBeInstanceOf(ConflictException);
  return ((error as ConflictException).getResponse() as { code: string }).code;
};

describe('PatientFilesService.add', () => {
  const input = { uploadId: UPLOAD, category: 'STUDY' as const, name: 'Biometría' };

  it('copia lo que revisó a su lugar definitivo y borra el temporal', async () => {
    const { service, storage, db, prisma } = setup();
    const { id, visible } = await service.add(prisma, tenant, PATIENT, doctor, input);
    const key = `patients/tenant-1/${PATIENT}/files/${id}`;
    expect(visible).toBe(true);
    expect(storage.inspect).toHaveBeenCalledWith(TEMP);
    expect(storage.copy).toHaveBeenCalledWith(TEMP, key, { etag: '"e1"', contentType: 'application/pdf' });
    expect(storage.discard).toHaveBeenCalledWith(TEMP);
    expect(db.patientFile.create).toHaveBeenCalledWith({ data: {
      id, patientId: PATIENT, encounterId: null, tooth: null, category: 'STUDY', name: 'Biometría', contentType: 'application/pdf', sizeBytes: 1000, storageKey: key, uploadedById: 'u-doc',
    } });
  });

  it('recepción puede subir un clínico, pero no lo verá', async () => {
    const { service, prisma } = setup();
    await expect(service.add(prisma, tenant, PATIENT, receptionist, input)).resolves.toMatchObject({ visible: false });
  });

  it('rechaza lo que no se subió, otro formato o demasiado grande, y limpia', async () => {
    const missing = setup({ object: null });
    expect(await codeOf(missing.service.add(missing.prisma, tenant, PATIENT, doctor, input))).toBe('UPLOAD_NOT_FOUND');

    const html = setup({ object: { ...pdf, head: Buffer.from('<html>') } });
    expect(await codeOf(html.service.add(html.prisma, tenant, PATIENT, doctor, input))).toBe('FILE_TYPE_NOT_ALLOWED');
    expect(html.storage.discard).toHaveBeenCalledWith(TEMP);
    expect(html.storage.copy).not.toHaveBeenCalled();

    const big = setup({ object: { ...pdf, size: 21 * 1024 * 1024 } });
    expect(await codeOf(big.service.add(big.prisma, tenant, PATIENT, doctor, input))).toBe('FILE_TOO_LARGE');
    expect(big.db.patientFile.create).not.toHaveBeenCalled();
  });

  it('si el contenido cambió entre la revisión y la copia, no lo registra', async () => {
    const { service, storage, db, prisma } = setup();
    storage.copy.mockResolvedValue(false);
    expect(await codeOf(service.add(prisma, tenant, PATIENT, doctor, input))).toBe('UPLOAD_NOT_FOUND');
    expect(db.patientFile.create).not.toHaveBeenCalled();
  });

  it('si la base falla, no deja el archivo suelto', async () => {
    const { service, storage, db, prisma } = setup();
    db.patientFile.create.mockRejectedValue(new Error('db'));
    await expect(service.add(prisma, tenant, PATIENT, doctor, input)).rejects.toThrow('db');
    expect(storage.discard).toHaveBeenLastCalledWith(expect.stringContaining('/files/'));
  });

  it('404 si el paciente no está, sin dar enlace', async () => {
    const { service, storage, prisma } = setup({ patient: null });
    await expect(service.createUpload(prisma, tenant, PATIENT, { contentType: 'image/png', size: 1 })).rejects.toBeInstanceOf(NotFoundException);
    expect(storage.uploadUrl).not.toHaveBeenCalled();
  });
});

describe('PatientFilesService: ver y quitar', () => {
  const file = { id: FILE, name: 'INE', contentType: 'image/jpeg', storageKey: 'k', uploadedById: 'u-rec', category: 'IDENTIFICATION' };

  it('recepción solo consulta los administrativos', async () => {
    const { service, db, prisma } = setup({ file });
    await service.list(prisma, PATIENT, receptionist);
    expect(db.patientFile.findMany.mock.calls[0][0].where.category).toEqual({ in: ADMINISTRATIVE });
    await service.link(prisma, FILE, receptionist, false);
    expect(db.patientFile.findFirst.mock.calls[0][0].where).toEqual({
      id: FILE, category: { in: ADMINISTRATIVE }, OR: [{ encounterId: null }, { encounter: { OR: [NOT_CONFIDENTIAL] } }], removedAt: null, patient: { deletedAt: null },
    });
  });

  it('el administrador abre también los quitados (derecho de acceso)', async () => {
    const { service, storage, db, prisma } = setup({ file });
    await expect(service.link(prisma, FILE, admin, true)).resolves.toEqual({ id: FILE, url: 'https://ver' });
    expect(db.patientFile.findFirst.mock.calls[0][0].where).not.toHaveProperty('removedAt');
    expect(storage.downloadUrl).toHaveBeenCalledWith('k', { fileName: 'INE.jpg', download: true });
  });

  it('lo quita quien lo subió o el administrador, y el archivo se conserva', async () => {
    const other = setup({ file });
    await expect(other.service.remove(other.prisma, PATIENT, FILE, doctor)).rejects.toBeInstanceOf(ForbiddenException);
    const own = setup({ file });
    await own.service.remove(own.prisma, PATIENT, FILE, receptionist);
    expect(own.db.patientFile.update.mock.calls[0][0].data).toEqual({ removedAt: expect.any(Date), removedById: 'u-rec' });
    expect(own.storage.discard).not.toHaveBeenCalled();
    const gone = setup();
    await expect(gone.service.remove(gone.prisma, PATIENT, FILE, admin)).rejects.toBeInstanceOf(NotFoundException);
  });

  it('la descarga lleva la extensión del formato real', () => {
    expect(withExtension('foto.JPEG', 'image/jpeg')).toBe('foto.JPEG');
    expect(withExtension('estudio.exe', 'application/pdf')).toBe('estudio.exe.pdf');
  });
});

describe('PatientFilesService: archivos de una consulta', () => {
  const input = { uploadId: UPLOAD, category: 'XRAY' as const, name: 'Periapical', encounterId: ENCOUNTER };
  const own = { id: 'prov-psi', specialtyId: PSYCHOLOGY.id };
  const encounterOf = (specialty: object, providerId = 'prov-otro') => ({ providerId, specialtyRecord: { specialty } });

  it('se agregan con su pieza si la consulta es dental y del mismo paciente', async () => {
    const { service, db, prisma } = setup({ encounter: encounterOf(DENTAL) });
    await service.add(prisma, tenant, PATIENT, nurse, { ...input, tooth: 36 });
    expect(db.encounter.findFirst.mock.calls[0][0].where).toEqual({ id: ENCOUNTER, specialtyRecord: { patientId: PATIENT } });
    expect(db.patientFile.create.mock.calls[0][0].data).toMatchObject({ encounterId: ENCOUNTER, tooth: 36 });

    const general = setup({ encounter: encounterOf({ ...DENTAL, name: 'Medicina general' }) });
    expect(await codeOf(general.service.add(general.prisma, tenant, PATIENT, doctor, { ...input, tooth: 36 }))).toBe('NOT_DENTAL');
  });

  it('404 si la consulta es de otro paciente, sin tocar el archivo subido', async () => {
    const { service, storage, prisma } = setup();
    await expect(service.add(prisma, tenant, PATIENT, doctor, input)).rejects.toBeInstanceOf(NotFoundException);
    expect(storage.inspect).not.toHaveBeenCalled();
  });

  it.each([
    ['el administrador', admin, null], ['enfermería', nurse, null], ['un médico de otra especialidad', doctor, { id: 'prov-doc', specialtyId: 'sp-gen' }],
  ])('en una confidencial, %s no agrega', async (_, viewer, provider) => {
    const { service, db, prisma } = setup({ encounter: encounterOf(PSYCHOLOGY), provider });
    await expect(service.add(prisma, tenant, PATIENT, viewer, input)).rejects.toBeInstanceOf(ForbiddenException);
    expect(db.patientFile.create).not.toHaveBeenCalled();
  });

  it('recepción no agrega a ninguna consulta', async () => {
    const { service, prisma } = setup({ encounter: encounterOf(DENTAL) });
    await expect(service.add(prisma, tenant, PATIENT, receptionist, input)).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('sus profesionales sí, y solo ellos los listan, abren y quitan', async () => {
    const psychologist = setup({ encounter: encounterOf(PSYCHOLOGY), provider: own });
    await psychologist.service.add(psychologist.prisma, tenant, PATIENT, doctor, input);
    expect(psychologist.db.patientFile.create).toHaveBeenCalled();
    const visible = [NOT_CONFIDENTIAL, { providerId: own.id }, { specialtyRecord: { specialtyId: PSYCHOLOGY.id } }];

    for (const [viewer, provider, encounters] of [[doctor, own, visible], [admin, null, [NOT_CONFIDENTIAL]], [nurse, null, [NOT_CONFIDENTIAL]]] as const) {
      const { service, db, prisma } = setup({ provider });
      const OR = [{ encounterId: null }, { encounter: { OR: encounters } }];
      await service.list(prisma, PATIENT, viewer);
      expect(db.patientFile.findMany.mock.calls[0][0].where.OR).toEqual(OR);
      await expect(service.link(prisma, FILE, viewer, false)).rejects.toBeInstanceOf(NotFoundException);
      await expect(service.remove(prisma, PATIENT, FILE, viewer)).rejects.toBeInstanceOf(NotFoundException);
      for (const [{ where }] of db.patientFile.findFirst.mock.calls) expect(where.OR).toEqual(OR);
    }
  });

  it('la copia ARCO dice cuántos hay confidenciales, sin sus nombres', async () => {
    const { db, prisma } = setup();
    db.patientFile.count.mockResolvedValue(2);
    await expect(exportFiles(prisma, PATIENT, admin)).resolves.toEqual({ files: [], confidentialFiles: 2 });
    expect(db.patientFile.findMany.mock.calls[0][0].where.OR).toEqual([{ encounterId: null }, { encounter: { OR: [NOT_CONFIDENTIAL] } }]);
  });

  it('uno de la ficha se liga a la consulta y se puede sacar', async () => {
    const link = setup({ file: { id: FILE, category: 'STUDY', encounterId: null }, encounter: encounterOf(DENTAL) });
    await link.service.place(link.prisma, PATIENT, FILE, doctor, { encounterId: ENCOUNTER, tooth: 11 });
    expect(link.db.patientFile.updateMany).toHaveBeenCalledWith({ where: { id: FILE, encounterId: null, documentId: null, removedAt: null }, data: { encounterId: ENCOUNTER, tooth: 11 } });

    const unlink = setup({ file: { id: FILE, category: 'STUDY', encounterId: ENCOUNTER }, encounter: encounterOf(DENTAL) });
    await unlink.service.place(unlink.prisma, PATIENT, FILE, doctor, { encounterId: null, tooth: null });
    expect(unlink.db.patientFile.updateMany.mock.calls[0][0].data).toEqual({ encounterId: null, tooth: null });
  });

  it('la versión firmada de un consentimiento no sale de su consulta', async () => {
    const { service, db, prisma } = setup({ file: { id: FILE, category: 'CONSENT', encounterId: ENCOUNTER, documentId: 'd1' }, encounter: encounterOf(DENTAL) });
    expect(await codeOf(service.place(prisma, PATIENT, FILE, doctor, { encounterId: null, tooth: null }))).toBe('SIGNED_CONSENT');
    expect(db.patientFile.updateMany).not.toHaveBeenCalled();
  });

  it('no liga los administrativos, ni a una consulta que no puede leer', async () => {
    const id = setup({ file: { id: FILE, category: 'IDENTIFICATION', encounterId: null }, encounter: encounterOf(DENTAL) });
    expect(await codeOf(id.service.place(id.prisma, PATIENT, FILE, doctor, { encounterId: ENCOUNTER, tooth: null }))).toBe('NOT_CLINICAL');
    const hidden = setup({ file: { id: FILE, category: 'STUDY', encounterId: null }, encounter: encounterOf(PSYCHOLOGY) });
    await expect(hidden.service.place(hidden.prisma, PATIENT, FILE, admin, { encounterId: ENCOUNTER, tooth: null })).rejects.toBeInstanceOf(ForbiddenException);
    expect(hidden.db.patientFile.updateMany).not.toHaveBeenCalled();
  });
});

describe('PatientFilesService: fotografía', () => {
  it('al cambiarla borra la anterior', async () => {
    const { service, storage, db, prisma } = setup({ object: png, patient: { id: PATIENT, photoKey: 'vieja' } });
    await service.setPhoto(prisma, tenant, PATIENT, UPLOAD);
    expect(db.patient.update.mock.calls[0][0].data.photoKey).toMatch(new RegExp(`^patients/tenant-1/${PATIENT}/photo/`));
    expect(storage.discard).toHaveBeenLastCalledWith('vieja');
  });

  it('no acepta un PDF ni más de 2 MB', async () => {
    const asPdf = setup();
    expect(await codeOf(asPdf.service.setPhoto(asPdf.prisma, tenant, PATIENT, UPLOAD))).toBe('FILE_TYPE_NOT_ALLOWED');
    const big = setup({ object: { ...png, size: MAX_PHOTO_BYTES + 1 } });
    expect(await codeOf(big.service.setPhoto(big.prisma, tenant, PATIENT, UPLOAD))).toBe('FILE_TOO_LARGE');
  });

  it('quitarla borra el archivo', async () => {
    const { service, storage, db, prisma } = setup({ patient: { id: PATIENT, photoKey: 'vieja' } });
    await service.removePhoto(prisma, PATIENT);
    expect(db.patient.update).toHaveBeenCalledWith({ where: { id: PATIENT }, data: { photoKey: null } });
    expect(storage.discard).toHaveBeenCalledWith('vieja');
  });
});

/** Debe coincidir con docs/arquitectura/autenticacion-y-permisos.md */
describe('permisos por rol', () => {
  const guard = new RolesGuard(new Reflector());
  const files = PatientFilesController.prototype;
  const handlers: [string, object, object][] = [
    ...(['createUpload', 'list', 'add', 'place', 'remove', 'setPhoto', 'removePhoto'] as const).map((name) => [name, PatientFilesController, files[name]] as [string, object, object]),
    ['link', PatientFileLinksController, PatientFileLinksController.prototype.link],
  ];
  const canUse = (role: UserRoleName, controller: object, handler: object) => guard.canActivate({
    getHandler: () => handler, getClass: () => controller,
    switchToHttp: () => ({ getRequest: () => ({ context: { user: { role } } }) }),
  } as unknown as ExecutionContext);

  it.each(handlers)('%s: quien abre fichas sí, el contador no', (_name, controller, handler) => {
    for (const role of ['CLINIC_ADMIN', 'DOCTOR', 'RECEPTIONIST', 'ASSISTANT', 'NURSE'] as const) expect(canUse(role, controller, handler)).toBe(true);
    expect(() => canUse('ACCOUNTANT', controller, handler)).toThrow(ForbiddenException);
  });
});

/** Los demás tests construyen los servicios a mano; este comprueba que Nest también puede. */
it('el módulo de pacientes arranca con sus dependencias', async () => {
  const testing = await Test.createTestingModule({ imports: [StorageModule, PatientsModule], providers: [] })
    .useMocker((token) => (token === API_CONFIG ? {} : undefined))
    .compile();
  expect(testing.get(PatientsService, { strict: false })).toBeInstanceOf(PatientsService);
  expect(testing.get(PatientFilesService, { strict: false })).toBeInstanceOf(PatientFilesService);
});
