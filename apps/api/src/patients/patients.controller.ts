import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import type { PlanType } from '@medicalos/types';
import {
  createPatientSchema,
  listPatientsQuerySchema,
  updatePatientSchema,
  type CreatePatientInput,
  type ListPatientsQuery,
  type UpdatePatientInput,
} from '@medicalos/validations';
import { Audit } from '../audit/audit.decorator';
import { CurrentContext, type RequestContext } from '../auth/request-context';
import { Roles } from '../auth/roles.decorator';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { PatientsService } from './patients.service';

const uuid = new ParseUUIDPipe({ version: '4' });

/** Pacientes de la clínica. Lectura y edición: todo el personal; baja: solo administradores. */
@Controller('patients')
export class PatientsController {
  constructor(private readonly patients: PatientsService) {}

  @Get()
  list(
    @CurrentContext() { db }: RequestContext,
    @Query(new ZodValidationPipe(listPatientsQuerySchema)) query: ListPatientsQuery,
  ) {
    return this.patients.list(db, query);
  }

  @Get(':id')
  @Audit({ action: 'patient.read', entityType: 'Patient' })
  get(@CurrentContext() { db }: RequestContext, @Param('id', uuid) id: string) {
    return this.patients.get(db, id);
  }

  @Post()
  @Audit({ action: 'patient.create', entityType: 'Patient', entityId: 'response.id' })
  create(
    @CurrentContext() { db, tenant }: RequestContext,
    @Body(new ZodValidationPipe(createPatientSchema)) input: CreatePatientInput,
  ) {
    return this.patients.create(db, tenant.plan as PlanType, input);
  }

  @Patch(':id')
  @Audit({ action: 'patient.update', entityType: 'Patient' })
  update(
    @CurrentContext() { db }: RequestContext,
    @Param('id', uuid) id: string,
    @Body(new ZodValidationPipe(updatePatientSchema)) input: UpdatePatientInput,
  ) {
    return this.patients.update(db, id, input);
  }

  @Delete(':id')
  @Roles('CLINIC_ADMIN')
  @Audit({ action: 'patient.delete', entityType: 'Patient' })
  remove(@CurrentContext() { db }: RequestContext, @Param('id', uuid) id: string) {
    return this.patients.remove(db, id);
  }
}
