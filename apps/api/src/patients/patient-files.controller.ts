import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, Put, Query } from '@nestjs/common';
import { PATIENT_RECORD_ROLES } from '@medicalos/types';
import {
  fileLinkQuerySchema, filePlacementSchema, fileUploadSchema, patientFileSchema, patientPhotoSchema,
  type FileLinkQuery, type FilePlacementInput, type FileUploadInput, type PatientFileInput, type PatientPhotoInput,
} from '@medicalos/validations';
import { Audit } from '../audit/audit.decorator';
import { CurrentContext, type RequestContext } from '../auth/request-context';
import { Roles } from '../auth/roles.decorator';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { PatientFilesService } from './patient-files';

const uuid = new ParseUUIDPipe({ version: '4' });

/** Archivos adjuntos y fotografía. El rol abre la puerta; qué archivos ve cada quien depende de su categoría y su consulta. */
@Controller('patients/:id')
@Roles(...PATIENT_RECORD_ROLES)
export class PatientFilesController {
  constructor(private readonly files: PatientFilesService) {}

  /** Primer paso para subir un adjunto o una fotografía. Sin auditoría: todavía no cambia nada del paciente. */
  @Post('uploads')
  createUpload(
    @CurrentContext() { db, tenant }: RequestContext,
    @Param('id', uuid) id: string,
    @Body(new ZodValidationPipe(fileUploadSchema)) input: FileUploadInput,
  ) {
    return this.files.createUpload(db, tenant, id, input);
  }

  @Get('files')
  @Audit({ action: 'patient.files.read', entityType: 'Patient' })
  list(@CurrentContext() { db, user }: RequestContext, @Param('id', uuid) id: string) {
    return this.files.list(db, id, user);
  }

  @Post('files')
  @Audit({ action: 'patient.file.add', entityType: 'Patient' })
  add(
    @CurrentContext() { db, tenant, user }: RequestContext,
    @Param('id', uuid) id: string,
    @Body(new ZodValidationPipe(patientFileSchema)) input: PatientFileInput,
  ) {
    return this.files.add(db, tenant, id, user, input);
  }

  /** Ligarlo a una consulta o sacarlo de ella */
  @Patch('files/:fileId')
  @Audit({ action: 'patient.file.place', entityType: 'Patient' })
  place(
    @CurrentContext() { db, user }: RequestContext,
    @Param('id', uuid) id: string,
    @Param('fileId', uuid) fileId: string,
    @Body(new ZodValidationPipe(filePlacementSchema)) input: FilePlacementInput,
  ) {
    return this.files.place(db, id, fileId, user, input);
  }

  @Delete('files/:fileId')
  @Audit({ action: 'patient.file.remove', entityType: 'Patient' })
  remove(@CurrentContext() { db, user }: RequestContext, @Param('id', uuid) id: string, @Param('fileId', uuid) fileId: string) {
    return this.files.remove(db, id, fileId, user);
  }

  @Put('photo')
  @Audit({ action: 'patient.photo.set', entityType: 'Patient' })
  setPhoto(
    @CurrentContext() { db, tenant }: RequestContext,
    @Param('id', uuid) id: string,
    @Body(new ZodValidationPipe(patientPhotoSchema)) { uploadId }: PatientPhotoInput,
  ) {
    return this.files.setPhoto(db, tenant, id, uploadId);
  }

  @Delete('photo')
  @Audit({ action: 'patient.photo.remove', entityType: 'Patient' })
  removePhoto(@CurrentContext() { db }: RequestContext, @Param('id', uuid) id: string) {
    return this.files.removePhoto(db, id);
  }
}

/** Abrir un archivo. Ruta aparte para que la bitácora diga cuál se abrió, no solo de quién. */
@Controller('patient-files')
@Roles(...PATIENT_RECORD_ROLES)
export class PatientFileLinksController {
  constructor(private readonly files: PatientFilesService) {}

  @Get(':id/link')
  @Audit({ action: 'patient-file.read', entityType: 'PatientFile' })
  link(
    @CurrentContext() { db, user }: RequestContext,
    @Param('id', uuid) id: string,
    @Query(new ZodValidationPipe(fileLinkQuerySchema)) { download }: FileLinkQuery,
  ) {
    return this.files.link(db, id, user, download);
  }
}
