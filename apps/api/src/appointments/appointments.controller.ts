import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { AGENDA_ROLES } from '@medicalos/types';
import {
  createAppointmentSchema,
  listAppointmentsQuerySchema,
  updateAppointmentSchema,
  updateAppointmentStatusSchema,
  type CreateAppointmentInput,
  type ListAppointmentsQuery,
  type UpdateAppointmentInput,
  type UpdateAppointmentStatusInput,
} from '@medicalos/validations';
import { Audit } from '../audit/audit.decorator';
import { CurrentContext, type RequestContext } from '../auth/request-context';
import { Roles } from '../auth/roles.decorator';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { AppointmentsService } from './appointments.service';

const uuid = new ParseUUIDPipe({ version: '4' });

/** Citas: agendar, consultar y mover por su ciclo. Todo el personal de agenda; el contador no. */
@Controller('appointments')
@Roles(...AGENDA_ROLES)
export class AppointmentsController {
  constructor(private readonly appointments: AppointmentsService) {}

  @Get()
  list(
    @CurrentContext() { db, tenant }: RequestContext,
    @Query(new ZodValidationPipe(listAppointmentsQuerySchema)) query: ListAppointmentsQuery,
  ) {
    return this.appointments.list(db, tenant.timezone, query);
  }

  /** Antes de `:id`, que si no tomaría `days` como identificador */
  @Get('days')
  days(
    @CurrentContext() { db, tenant }: RequestContext,
    @Query(new ZodValidationPipe(listAppointmentsQuerySchema)) query: ListAppointmentsQuery,
  ) {
    return this.appointments.countByDay(db, tenant.timezone, query);
  }

  @Get(':id')
  @Audit({ action: 'appointment.read', entityType: 'Appointment' })
  get(@CurrentContext() { db }: RequestContext, @Param('id', uuid) id: string) {
    return this.appointments.get(db, id);
  }

  @Post()
  @Audit({ action: 'appointment.create', entityType: 'Appointment', entityId: 'response.id' })
  create(
    @CurrentContext() { db, tenant }: RequestContext,
    @Body(new ZodValidationPipe(createAppointmentSchema)) input: CreateAppointmentInput,
  ) {
    return this.appointments.create(db, tenant.timezone, input);
  }

  @Patch(':id')
  @Audit({ action: 'appointment.update', entityType: 'Appointment' })
  update(
    @CurrentContext() { db, tenant }: RequestContext,
    @Param('id', uuid) id: string,
    @Body(new ZodValidationPipe(updateAppointmentSchema)) input: UpdateAppointmentInput,
  ) {
    return this.appointments.update(db, tenant.timezone, id, input);
  }

  @Patch(':id/status')
  @Audit({ action: 'appointment.status.update', entityType: 'Appointment' })
  updateStatus(
    @CurrentContext() { db, tenant }: RequestContext,
    @Param('id', uuid) id: string,
    @Body(new ZodValidationPipe(updateAppointmentStatusSchema)) input: UpdateAppointmentStatusInput,
  ) {
    return this.appointments.updateStatus(db, tenant.timezone, id, input);
  }
}
