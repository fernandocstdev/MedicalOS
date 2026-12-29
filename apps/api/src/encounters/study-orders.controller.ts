import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Post, Put, Query } from '@nestjs/common';
import { ENCOUNTER_WRITE_ROLES } from '@medicalos/types';
import {
  cancelDocumentSchema, pendingStudiesQuerySchema, studyResultSchema, type CancelDocumentInput, type PendingStudiesQuery, type StudyResultInput,
} from '@medicalos/validations';
import { Audit } from '../audit/audit.decorator';
import { CurrentContext, type RequestContext } from '../auth/request-context';
import { Roles } from '../auth/roles.decorator';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { StudyOrdersService } from './study-orders.service';

const uuid = new ParseUUIDPipe({ version: '4' });

/** Resultados de las órdenes de estudios. */
@Controller()
@Roles(...ENCOUNTER_WRITE_ROLES)
export class StudyOrdersController {
  constructor(private readonly orders: StudyOrdersService) {}

  @Get('study-orders/pending')
  pending(@CurrentContext() { db, user }: RequestContext, @Query(new ZodValidationPipe(pendingStudiesQuerySchema)) { patientId }: PendingStudiesQuery) {
    return this.orders.pending(db, user, patientId);
  }

  /** El archivo se sube antes, como cualquier otro del paciente. */
  @Post('documents/:id/results')
  @Audit({ action: 'document.result.add', entityType: 'ClinicalDocument' })
  addResult(@CurrentContext() { db, user }: RequestContext, @Param('id', uuid) id: string, @Body(new ZodValidationPipe(studyResultSchema)) input: StudyResultInput) {
    return this.orders.addResult(db, user, id, input);
  }

  @Delete('documents/:id/results/:fileId')
  @Audit({ action: 'document.result.remove', entityType: 'ClinicalDocument' })
  removeResult(@CurrentContext() { db, user }: RequestContext, @Param('id', uuid) id: string, @Param('fileId', uuid) fileId: string) {
    return this.orders.removeResult(db, user, id, fileId);
  }

  @Put('documents/:id/closure')
  @Audit({ action: 'document.studies.close', entityType: 'ClinicalDocument' })
  close(@CurrentContext() { db, user }: RequestContext, @Param('id', uuid) id: string, @Body(new ZodValidationPipe(cancelDocumentSchema)) input: CancelDocumentInput) {
    return this.orders.close(db, user, id, input);
  }

  @Delete('documents/:id/closure')
  @Audit({ action: 'document.studies.reopen', entityType: 'ClinicalDocument' })
  reopen(@CurrentContext() { db, user }: RequestContext, @Param('id', uuid) id: string) {
    return this.orders.reopen(db, user, id);
  }
}
