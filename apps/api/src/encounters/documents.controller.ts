import { Body, Controller, Get, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import { ENCOUNTER_WRITE_ROLES } from '@medicalos/types';
import { cancelDocumentSchema, issueDocumentSchema, type CancelDocumentInput, type IssueDocumentInput } from '@medicalos/validations';
import { Audit } from '../audit/audit.decorator';
import { CurrentContext, type RequestContext } from '../auth/request-context';
import { Roles } from '../auth/roles.decorator';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { DocumentsService } from './documents.service';

const uuid = new ParseUUIDPipe({ version: '4' });

/** Recetas, órdenes y constancias emitidas desde una consulta. */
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
}
