import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import { ENCOUNTER_WRITE_ROLES } from '@medicalos/types';
import { createDentalEntrySchema, type CreateDentalEntryInput } from '@medicalos/validations';
import { Audit } from '../audit/audit.decorator';
import { CurrentContext, type RequestContext } from '../auth/request-context';
import { Roles } from '../auth/roles.decorator';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { DentalChartService } from './dental-chart.service';

const uuid = new ParseUUIDPipe({ version: '4' });

/** Odontograma. Los cambios devuelven la consulta completa, como los demás de `/encounters`. */
@Controller()
@Roles(...ENCOUNTER_WRITE_ROLES)
export class DentalChartController {
  constructor(private readonly chart: DentalChartService) {}

  @Get('patients/:id/dental-chart')
  @Audit({ action: 'patient.dental.read', entityType: 'Patient' })
  listByPatient(@CurrentContext() { db }: RequestContext, @Param('id', uuid) id: string) {
    return this.chart.listByPatient(db, id);
  }

  @Post('encounters/:id/dental-chart')
  @Audit({ action: 'encounter.dental.add', entityType: 'Encounter' })
  add(@CurrentContext() { db, user }: RequestContext, @Param('id', uuid) id: string, @Body(new ZodValidationPipe(createDentalEntrySchema)) input: CreateDentalEntryInput) {
    return this.chart.add(db, user, id, input);
  }

  @Delete('encounters/:id/dental-chart/:entryId')
  @Audit({ action: 'encounter.dental.remove', entityType: 'Encounter' })
  undo(@CurrentContext() { db, user }: RequestContext, @Param('id', uuid) id: string, @Param('entryId', uuid) entryId: string) {
    return this.chart.undo(db, user, id, entryId);
  }

  @Post('encounters/:id/dental-chart/:entryId/closure')
  @HttpCode(200)
  @Audit({ action: 'encounter.dental.close', entityType: 'Encounter' })
  close(@CurrentContext() { db, user }: RequestContext, @Param('id', uuid) id: string, @Param('entryId', uuid) entryId: string) {
    return this.chart.close(db, user, id, entryId);
  }

  @Delete('encounters/:id/dental-chart/:entryId/closure')
  @Audit({ action: 'encounter.dental.reopen', entityType: 'Encounter' })
  reopen(@CurrentContext() { db, user }: RequestContext, @Param('id', uuid) id: string, @Param('entryId', uuid) entryId: string) {
    return this.chart.reopen(db, user, id, entryId);
  }
}
