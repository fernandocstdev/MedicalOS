import { randomUUID } from 'node:crypto';
import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import type { Prisma, PrismaClient, Tenant, User } from '@medicalos/db';
import {
  ARCO_ROLES, hasRole, MAX_FILE_BYTES, MAX_PHOTO_BYTES, PHOTO_CONTENT_TYPES, visibleFileCategories,
  type PatientFileCategoryName,
} from '@medicalos/types';
import type { FileUploadInput, PatientFileInput } from '@medicalos/validations';
import { acceptUpload, orDiscard } from '../storage/accept-upload';
import { StorageService } from '../storage/storage.service';

type PersonName = { firstName: string; lastName: string };
type Viewer     = Pick<User, 'id' | 'role'>;
type Clinic     = Pick<Tenant, 'id'>;

export interface PatientFileDto {
  id:          string;
  category:    PatientFileCategoryName;
  name:        string;
  contentType: string;
  sizeBytes:   number;
  createdAt:   string;
  uploadedBy:  PersonName;
  /** Quien pregunta puede quitarlo: lo subió o es administrador */
  canRemove:   boolean;
}

/** Al subir un clínico, recepción lo registra pero no lo ve: por eso la respuesta dice si quedará en su lista. */
export type AddedFileDto = { id: string; visible: boolean };

/** Datos de los archivos para el derecho de acceso (ARCO), también los quitados. */
export interface FileExportDto {
  id:        string;
  category:  PatientFileCategoryName;
  name:      string;
  sizeBytes: number;
  createdAt: string;
  removedAt: string | null;
}

const NAME = { select: { firstName: true, lastName: true } } as const;

/**
 * Archivos adjuntos y fotografía. Subir toma tres pasos: la API da un enlace, el navegador sube el archivo a una
 * zona temporal, y la API lo revisa y lo copia a su lugar definitivo, donde ese enlace ya no puede cambiarlo.
 */
@Injectable()
export class PatientFilesService {
  constructor(private readonly storage: StorageService) {}

  async createUpload(db: PrismaClient, tenant: Clinic, patientId: string, input: FileUploadInput): Promise<{ uploadId: string; url: string }> {
    await requirePatient(db, patientId);
    const uploadId = randomUUID();
    return { uploadId, url: await this.storage.uploadUrl(uploadKey(tenant, patientId, uploadId), input) };
  }

  async list(db: PrismaClient, patientId: string, viewer: Viewer): Promise<PatientFileDto[]> {
    await requirePatient(db, patientId);
    const rows = await db.patientFile.findMany({
      where:   { patientId, removedAt: null, category: { in: visibleFileCategories(viewer.role) } },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      include: { uploadedBy: NAME },
    });
    return rows.map((row) => ({
      id: row.id, category: row.category, name: row.name, contentType: row.contentType, sizeBytes: row.sizeBytes,
      createdAt: row.createdAt.toISOString(), uploadedBy: row.uploadedBy, canRemove: canRemove(row, viewer),
    }));
  }

  async add(db: PrismaClient, tenant: Clinic, patientId: string, viewer: Viewer, input: PatientFileInput): Promise<AddedFileDto> {
    await requirePatient(db, patientId);
    const id = randomUUID();
    const storageKey = `patients/${tenant.id}/${patientId}/files/${id}`;
    const { contentType, size } = await acceptUpload(this.storage, uploadKey(tenant, patientId, input.uploadId), storageKey, MAX_FILE_BYTES);
    await orDiscard(this.storage, storageKey, () => db.patientFile.create({
      data: { id, patientId, category: input.category, name: input.name, contentType, sizeBytes: size, storageKey, uploadedById: viewer.id },
    }));
    return { id, visible: visibleFileCategories(viewer.role).includes(input.category) };
  }

  /** Quitar conserva el archivo: es parte del expediente (NOM-004). */
  async remove(db: PrismaClient, patientId: string, fileId: string, viewer: Viewer): Promise<{ id: string }> {
    await requirePatient(db, patientId);
    const file = await db.patientFile.findFirst({
      where: { id: fileId, patientId, removedAt: null, category: { in: visibleFileCategories(viewer.role) } },
    });
    if (!file) throw new NotFoundException('File not found');
    if (!canRemove(file, viewer)) throw new ForbiddenException('Only the uploader or an administrator can remove this file');
    await db.patientFile.update({ where: { id: fileId }, data: { removedAt: new Date(), removedById: viewer.id } });
    return { id: fileId };
  }

  /** Enlace temporal para abrir un archivo. Los quitados y los de pacientes dados de baja, solo quien atiende ARCO. */
  async link(db: PrismaClient, fileId: string, viewer: Viewer, download: boolean): Promise<{ id: string; url: string }> {
    const file = await db.patientFile.findFirst({
      where: {
        id: fileId, category: { in: visibleFileCategories(viewer.role) },
        ...(hasRole(viewer.role, ARCO_ROLES) ? {} : { removedAt: null, patient: { deletedAt: null } }),
      },
    });
    if (!file) throw new NotFoundException('File not found');
    const url = await this.storage.downloadUrl(file.storageKey, { fileName: withExtension(file.name, file.contentType), download });
    return { id: file.id, url };
  }

  async setPhoto(db: PrismaClient, tenant: Clinic, patientId: string, uploadId: string): Promise<{ id: string }> {
    const { photoKey: previous } = await requirePatient(db, patientId);
    const photoKey = `patients/${tenant.id}/${patientId}/photo/${randomUUID()}`;
    await acceptUpload(this.storage, uploadKey(tenant, patientId, uploadId), photoKey, MAX_PHOTO_BYTES, PHOTO_CONTENT_TYPES);
    await orDiscard(this.storage, photoKey, () => db.patient.update({ where: { id: patientId }, data: { photoKey } }));
    if (previous) await this.storage.discard(previous);
    return { id: patientId };
  }

  /** La fotografía identifica, no es parte del expediente: al quitarla o cambiarla se borra. */
  async removePhoto(db: PrismaClient, patientId: string): Promise<{ id: string }> {
    const { photoKey } = await requirePatient(db, patientId);
    if (photoKey) {
      await db.patient.update({ where: { id: patientId }, data: { photoKey: null } });
      await this.storage.discard(photoKey);
    }
    return { id: patientId };
  }
}

/** Todos los archivos del paciente, con los quitados. */
export async function exportFiles(db: PrismaClient, patientId: string): Promise<FileExportDto[]> {
  const rows = await db.patientFile.findMany({ where: { patientId }, orderBy: { createdAt: 'desc' } });
  return rows.map(({ id, category, name, sizeBytes, createdAt, removedAt }) => ({
    id, category, name, sizeBytes, createdAt: createdAt.toISOString(), removedAt: removedAt?.toISOString() ?? null,
  }));
}

/** La clave lleva clínica y paciente: un `uploadId` de otro no encuentra nada. */
const uploadKey = (tenant: Clinic, patientId: string, uploadId: string) => `uploads/${tenant.id}/${patientId}/${uploadId}`;

const canRemove = (file: { uploadedById: string }, viewer: Viewer) => viewer.role === 'CLINIC_ADMIN' || file.uploadedById === viewer.id;

const EXTENSIONS: Record<string, string> = { 'application/pdf': 'pdf', 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };

/** Nombre de la descarga con la extensión de su formato real ("estudio.exe" no se descarga como tal). */
export function withExtension(name: string, contentType: string): string {
  const extension = EXTENSIONS[contentType] ?? 'bin';
  const matches = new RegExp(`\\.${extension === 'jpg' ? 'jpe?g' : extension}$`, 'i').test(name);
  return matches ? name : `${name}.${extension}`;
}

async function requirePatient(db: PrismaClient, id: string) {
  const patient = await db.patient.findFirst({
    where: { id, deletedAt: null }, select: { id: true, photoKey: true },
  } satisfies Prisma.PatientFindFirstArgs);
  if (!patient) throw new NotFoundException('Patient not found');
  return patient;
}
