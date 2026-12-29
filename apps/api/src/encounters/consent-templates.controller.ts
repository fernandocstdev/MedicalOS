import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Post, Put } from '@nestjs/common';
import { CLINIC_SETTINGS_ROLES, ENCOUNTER_WRITE_ROLES } from '@medicalos/types';
import { consentTemplateSchema, type ConsentTemplateInput } from '@medicalos/validations';
import { Audit } from '../audit/audit.decorator';
import { CurrentContext, type RequestContext } from '../auth/request-context';
import { Roles } from '../auth/roles.decorator';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { ConsentTemplatesService } from './consent-templates';

const uuid = new ParseUUIDPipe({ version: '4' });

/** Textos de consentimiento informado: los usa quien atiende; los cambian los administradores. */
@Controller('consent-templates')
@Roles(...ENCOUNTER_WRITE_ROLES)
export class ConsentTemplatesController {
  constructor(private readonly templates: ConsentTemplatesService) {}

  @Get()
  list(@CurrentContext() { db }: RequestContext) {
    return this.templates.list(db);
  }

  @Post()
  @Roles(...CLINIC_SETTINGS_ROLES)
  @Audit({ action: 'consent-template.create', entityType: 'ConsentTemplate', entityId: 'response.id' })
  create(@CurrentContext() { db }: RequestContext, @Body(new ZodValidationPipe(consentTemplateSchema)) input: ConsentTemplateInput) {
    return this.templates.create(db, input);
  }

  @Put(':id')
  @Roles(...CLINIC_SETTINGS_ROLES)
  @Audit({ action: 'consent-template.update', entityType: 'ConsentTemplate' })
  replace(@CurrentContext() { db }: RequestContext, @Param('id', uuid) id: string, @Body(new ZodValidationPipe(consentTemplateSchema)) input: ConsentTemplateInput) {
    return this.templates.replace(db, id, input);
  }

  @Delete(':id')
  @Roles(...CLINIC_SETTINGS_ROLES)
  @Audit({ action: 'consent-template.delete', entityType: 'ConsentTemplate' })
  remove(@CurrentContext() { db }: RequestContext, @Param('id', uuid) id: string) {
    return this.templates.remove(db, id);
  }
}
