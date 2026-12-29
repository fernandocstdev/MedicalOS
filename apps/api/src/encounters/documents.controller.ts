import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Put, Query } from '@nestjs/common';
import { ENCOUNTER_WRITE_ROLES } from '@medicalos/types';
import {
  cancelDocumentSchema, encounterSheetQuerySchema, issueDocumentSchema, signedFileSchema,
  type CancelDocumentInput, type EncounterSheetQuery, type IssueDocumentInput, type SignedFileInput,
} from '@medicalos/validations';
import { Audit } from '../audit/audit.decorator';
import { CurrentContext, type RequestContext } from '../auth/request-context';
import { Roles } from '../auth/roles.decorator';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { DocumentsService } from './documents.service';

const uuid = new ParseUUIDPipe({ version: '4' });

/** Recetas, órdenes, constancias, consentimientos y resúmenes emitidos desde una consulta, y la hoja de la consulta. */
@Controller()
@Roles(...ENCOUNTER_WRITE_ROLES)
export class DocumentsController {
  constructor(private readonly documents: DocumentsService) {}

  @Get('patients/:id/documents')
  @Audit({ action: 'patient.documents.read', entityType: 'Patient' })
  listByPatient(@CurrentContext() { db, user }: RequestContext, @Param('id', uuid) id: string) {
    return this.documents.listByPatient(db, user, id);
  }

  @Get('encounters/:id/documents')
  @Audit({ action: 'encounter.documents.read', entityType: 'Encounter' })
  listByEncounter(@CurrentContext() { db, user }: RequestContext, @Param('id', uuid) id: string) {
    return this.documents.listByEncounter(db, user, id);
  }

  @Get('encounters/:id/sheet')
  @Audit({ action: 'encounter.sheet.read', entityType: 'Encounter' })
  sheet(
    @CurrentContext() { db, tenant, user }: RequestContext,
    @Param('id', uuid) id: string,
    @Query(new ZodValidationPipe(encounterSheetQuerySchema)) { branchId }: EncounterSheetQuery,
  ) {
    return this.documents.sheet(db, tenant, user, id, branchId);
  }

  @Get('encounters/:id/summary-source')
  @Audit({ action: 'encounter.summary.read', entityType: 'Encounter' })
  summarySource(@CurrentContext() { db, user }: RequestContext, @Param('id', uuid) id: string) {
    return this.documents.summarySource(db, user, id);
  }

  @Post('encounters/:id/documents')
  @Audit({ action: 'document.issue', entityType: 'ClinicalDocument', entityId: 'response.id' })
  issue(
    @CurrentContext() { db, tenant, user }: RequestContext,
    @Param('id', uuid) id: string,
    @Body(new ZodValidationPipe(issueDocumentSchema)) input: IssueDocumentInput,
  ) {
    return this.documents.issue(db, tenant, user, id, input);
  }

  @Get('documents/:id')
  @Audit({ action: 'document.read', entityType: 'ClinicalDocument' })
  get(@CurrentContext() { db, user }: RequestContext, @Param('id', uuid) id: string) {
    return this.documents.get(db, user, id);
  }

  @Post('documents/:id/cancellation')
  @Audit({ action: 'document.cancel', entityType: 'ClinicalDocument' })
  cancel(
    @CurrentContext() { db, user }: RequestContext,
    @Param('id', uuid) id: string,
    @Body(new ZodValidationPipe(cancelDocumentSchema)) input: CancelDocumentInput,
  ) {
    return this.documents.cancel(db, user, id, input);
  }

  /** Liga al consentimiento el archivo ya firmado, que se sube antes como cualquier otro del paciente. */
  @Put('documents/:id/signed-file')
  @Audit({ action: 'document.signed-file.set', entityType: 'ClinicalDocument' })
  setSignedFile(
    @CurrentContext() { db, user }: RequestContext,
    @Param('id', uuid) id: string,
    @Body(new ZodValidationPipe(signedFileSchema)) { fileId }: SignedFileInput,
  ) {
    return this.documents.setSignedFile(db, user, id, fileId);
  }
}
