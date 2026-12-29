import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Post, Put } from '@nestjs/common';
import { ENCOUNTER_WRITE_ROLES } from '@medicalos/types';
import { noteTemplateSchema, type NoteTemplateInput } from '@medicalos/validations';
import { Audit } from '../audit/audit.decorator';
import { CurrentContext, type RequestContext } from '../auth/request-context';
import { Roles } from '../auth/roles.decorator';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { NoteTemplatesService } from './note-templates.service';

const uuid = new ParseUUIDPipe({ version: '4' });

/** Plantillas de nota de quien pregunta. */
@Controller('note-templates')
@Roles(...ENCOUNTER_WRITE_ROLES)
export class NoteTemplatesController {
  constructor(private readonly templates: NoteTemplatesService) {}

  @Get()
  list(@CurrentContext() { db, user }: RequestContext) {
    return this.templates.list(db, user);
  }

  @Post()
  @Audit({ action: 'note-template.create', entityType: 'NoteTemplate', entityId: 'response.id' })
  create(@CurrentContext() { db, user }: RequestContext, @Body(new ZodValidationPipe(noteTemplateSchema)) input: NoteTemplateInput) {
    return this.templates.create(db, user, input);
  }

  @Put(':id')
  @Audit({ action: 'note-template.update', entityType: 'NoteTemplate' })
  replace(
    @CurrentContext() { db, user }: RequestContext, @Param('id', uuid) id: string, @Body(new ZodValidationPipe(noteTemplateSchema)) input: NoteTemplateInput,
  ) {
    return this.templates.replace(db, user, id, input);
  }

  @Delete(':id')
  @Audit({ action: 'note-template.delete', entityType: 'NoteTemplate' })
  remove(@CurrentContext() { db, user }: RequestContext, @Param('id', uuid) id: string) {
    return this.templates.remove(db, user, id);
  }
}
