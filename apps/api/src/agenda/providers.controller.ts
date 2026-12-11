import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, Put, Query } from '@nestjs/common';
import { AGENDA_ROLES, PROVIDER_ADMIN_ROLES, type PlanType } from '@medicalos/types';
import {
  availabilityQuerySchema,
  availabilityRangeQuerySchema,
  createProviderSchema,
  createScheduleBlockSchema,
  updateProviderSchema,
  weeklyScheduleSchema,
  type AvailabilityQuery,
  type AvailabilityRangeQuery,
  type CreateProviderInput,
  type CreateScheduleBlockInput,
  type UpdateProviderInput,
  type WeeklyScheduleInput,
} from '@medicalos/validations';
import { Audit } from '../audit/audit.decorator';
import { CurrentContext, type RequestContext } from '../auth/request-context';
import { Roles } from '../auth/roles.decorator';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { ProvidersService } from './providers.service';

const uuid = new ParseUUIDPipe({ version: '4' });

/**
 * Médicos de la clínica, su horario semanal, bloqueos y espacios libres.
 * - Consulta: personal que usa la agenda (`AGENDA_ROLES`); el contador no.
 * - Alta y perfil: administradores.
 * - Horario y bloqueos: administración, recepción y el propio médico (se valida en el servicio).
 */
@Controller('providers')
@Roles(...AGENDA_ROLES)
export class ProvidersController {
  constructor(private readonly providers: ProvidersService) {}

  @Get()
  list(@CurrentContext() { db }: RequestContext) {
    return this.providers.list(db);
  }

  /** Va antes de `:id` para que "availability" no se lea como un id. */
  @Get('availability')
  availabilityRange(
    @CurrentContext() { db, tenant }: RequestContext,
    @Query(new ZodValidationPipe(availabilityRangeQuerySchema)) query: AvailabilityRangeQuery,
  ) {
    return this.providers.availabilityRange(db, tenant.timezone, query);
  }

  @Get(':id')
  get(@CurrentContext() { db }: RequestContext, @Param('id', uuid) id: string) {
    return this.providers.get(db, id);
  }

  @Get(':id/availability')
  availability(
    @CurrentContext() { db, tenant }: RequestContext,
    @Param('id', uuid) id: string,
    @Query(new ZodValidationPipe(availabilityQuerySchema)) query: AvailabilityQuery,
  ) {
    return this.providers.availability(db, tenant.timezone, id, query);
  }

  @Post()
  @Roles(...PROVIDER_ADMIN_ROLES)
  @Audit({ action: 'provider.create', entityType: 'Provider', entityId: 'response.id' })
  create(
    @CurrentContext() { db, tenant }: RequestContext,
    @Body(new ZodValidationPipe(createProviderSchema)) input: CreateProviderInput,
  ) {
    return this.providers.create(db, tenant.plan as PlanType, input);
  }

  @Patch(':id')
  @Roles(...PROVIDER_ADMIN_ROLES)
  @Audit({ action: 'provider.update', entityType: 'Provider' })
  update(
    @CurrentContext() { db }: RequestContext,
    @Param('id', uuid) id: string,
    @Body(new ZodValidationPipe(updateProviderSchema)) input: UpdateProviderInput,
  ) {
    return this.providers.update(db, id, input);
  }

  @Put(':id/schedule')
  @Roles('CLINIC_ADMIN', 'RECEPTIONIST', 'DOCTOR')
  @Audit({ action: 'provider.schedule.update', entityType: 'Provider' })
  replaceSchedule(
    @CurrentContext() { db, user }: RequestContext,
    @Param('id', uuid) id: string,
    @Body(new ZodValidationPipe(weeklyScheduleSchema)) input: WeeklyScheduleInput,
  ) {
    return this.providers.replaceSchedule(db, user, id, input);
  }

  @Post(':id/blocks')
  @Roles('CLINIC_ADMIN', 'RECEPTIONIST', 'DOCTOR')
  @Audit({ action: 'schedule_block.create', entityType: 'ScheduleBlock', entityId: 'response.id' })
  addBlock(
    @CurrentContext() { db, user, tenant }: RequestContext,
    @Param('id', uuid) id: string,
    @Body(new ZodValidationPipe(createScheduleBlockSchema)) input: CreateScheduleBlockInput,
  ) {
    return this.providers.addBlock(db, user, tenant.timezone, id, input);
  }

  @Delete(':id/blocks/:blockId')
  @Roles('CLINIC_ADMIN', 'RECEPTIONIST', 'DOCTOR')
  @Audit({ action: 'schedule_block.delete', entityType: 'ScheduleBlock', entityId: 'response.id' })
  removeBlock(
    @CurrentContext() { db, user }: RequestContext,
    @Param('id', uuid) id: string,
    @Param('blockId', uuid) blockId: string,
  ) {
    return this.providers.removeBlock(db, user, id, blockId);
  }
}
