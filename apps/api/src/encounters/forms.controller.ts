import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, Put } from '@nestjs/common';
import { CLINIC_SETTINGS_ROLES } from '@medicalos/types';
import { formStatusSchema, publishFormSchema, type FormStatusInput, type PublishFormInput } from '@medicalos/validations';
import { Audit } from '../audit/audit.decorator';
import { CurrentContext, type RequestContext } from '../auth/request-context';
import { Roles } from '../auth/roles.decorator';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { FormsService } from './forms.service';

const uuid = new ParseUUIDPipe({ version: '4' });

/** Formularios por especialidad en Configuración. `:id` es el de la especialidad: hay uno por cada una. */
@Controller('forms')
@Roles(...CLINIC_SETTINGS_ROLES)
export class FormsController {
  constructor(private readonly forms: FormsService) {}

  @Get()
  list(@CurrentContext() { db }: RequestContext) {
    return this.forms.list(db);
  }

  @Get(':id')
  get(@CurrentContext() { db }: RequestContext, @Param('id', uuid) id: string) {
    return this.forms.get(db, id);
  }

  /** 409 `FORM_CHANGED` si alguien publicó otra versión mientras se editaba. */
  @Put(':id')
  @Audit({ action: 'form.publish', entityType: 'Specialty' })
  publish(@CurrentContext() { db }: RequestContext, @Param('id', uuid) id: string, @Body(new ZodValidationPipe(publishFormSchema)) input: PublishFormInput) {
    return this.forms.publish(db, id, input);
  }

  @Post(':id/base')
  @HttpCode(200)
  @Audit({ action: 'form.restore', entityType: 'Specialty' })
  restore(@CurrentContext() { db }: RequestContext, @Param('id', uuid) id: string) {
    return this.forms.restore(db, id);
  }

  @Patch(':id')
  @Audit({ action: 'form.status', entityType: 'Specialty' })
  setActive(@CurrentContext() { db }: RequestContext, @Param('id', uuid) id: string, @Body(new ZodValidationPipe(formStatusSchema)) { active }: FormStatusInput) {
    return this.forms.setActive(db, id, active);
  }
}
