import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post } from '@nestjs/common';
import { PATIENT_RECORD_ROLES, TAG_ADMIN_ROLES } from '@medicalos/types';
import { patientTagSchema, updatePatientTagSchema, type PatientTagInput, type UpdatePatientTagInput } from '@medicalos/validations';
import { Audit } from '../audit/audit.decorator';
import { CurrentContext, type RequestContext } from '../auth/request-context';
import { Roles } from '../auth/roles.decorator';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { PatientTagsService } from './patient-tags';

const uuid = new ParseUUIDPipe({ version: '4' });

/** Catálogo de etiquetas: lo consulta quien abre fichas; lo cambian los administradores. */
@Controller('patient-tags')
@Roles(...PATIENT_RECORD_ROLES)
export class PatientTagsController {
  constructor(private readonly tags: PatientTagsService) {}

  @Get()
  list(@CurrentContext() { db }: RequestContext) {
    return this.tags.list(db);
  }

  @Post()
  @Roles(...TAG_ADMIN_ROLES)
  @Audit({ action: 'patient-tag.create', entityType: 'PatientTag', entityId: 'response.id' })
  create(@CurrentContext() { db }: RequestContext, @Body(new ZodValidationPipe(patientTagSchema)) input: PatientTagInput) {
    return this.tags.create(db, input);
  }

  @Patch(':id')
  @Roles(...TAG_ADMIN_ROLES)
  @Audit({ action: 'patient-tag.update', entityType: 'PatientTag' })
  update(@CurrentContext() { db }: RequestContext, @Param('id', uuid) id: string, @Body(new ZodValidationPipe(updatePatientTagSchema)) input: UpdatePatientTagInput) {
    return this.tags.update(db, id, input);
  }

  @Delete(':id')
  @Roles(...TAG_ADMIN_ROLES)
  @Audit({ action: 'patient-tag.delete', entityType: 'PatientTag' })
  remove(@CurrentContext() { db }: RequestContext, @Param('id', uuid) id: string) {
    return this.tags.remove(db, id);
  }
}
