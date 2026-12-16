import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { ARCO_ROLES, hasRole, PATIENT_DELETE_ROLES, PATIENT_RECORD_ROLES, type PlanType } from '@medicalos/types';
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

/**
 * Pacientes de la clínica.
 * - Lista (datos mínimos): todo el personal, incluido el contador.
 * - Ficha, alta y edición: personal clínico y de recepción (`PATIENT_RECORD_ROLES`).
 * - Baja y exportación de sus datos (derecho de acceso ARCO): solo administradores.
 */
@Controller('patients')
export class PatientsController {
  constructor(private readonly patients: PatientsService) {}

  @Get()
  list(
    @CurrentContext() { db, tenant, user }: RequestContext,
    @Query(new ZodValidationPipe(listPatientsQuerySchema)) query: ListPatientsQuery,
  ) {
    // Las etiquetas no son datos mínimos: quien no abre fichas no las ve ni filtra por ellas
    return this.patients.list(db, tenant.timezone, query, hasRole(user.role, PATIENT_RECORD_ROLES));
  }

  @Get(':id')
  @Roles(...PATIENT_RECORD_ROLES)
  @Audit({ action: 'patient.read', entityType: 'Patient' })
  get(@CurrentContext() { db }: RequestContext, @Param('id', uuid) id: string) {
    return this.patients.get(db, id);
  }

  /** Derecho de acceso (ARCO): todo lo que se guarda del paciente, aunque esté dado de baja. */
  @Get(':id/export')
  @Roles(...ARCO_ROLES)
  @Audit({ action: 'patient.export', entityType: 'Patient' })
  export(@CurrentContext() { db, tenant, user }: RequestContext, @Param('id', uuid) id: string) {
    return this.patients.export(db, tenant, id, user);
  }

  @Post()
  @Roles(...PATIENT_RECORD_ROLES)
  @Audit({ action: 'patient.create', entityType: 'Patient', entityId: 'response.id' })
  create(
    @CurrentContext() { db, tenant }: RequestContext,
    @Body(new ZodValidationPipe(createPatientSchema)) input: CreatePatientInput,
  ) {
    return this.patients.create(db, tenant.plan as PlanType, input);
  }

  @Patch(':id')
  @Roles(...PATIENT_RECORD_ROLES)
  @Audit({ action: 'patient.update', entityType: 'Patient' })
  update(
    @CurrentContext() { db }: RequestContext,
    @Param('id', uuid) id: string,
    @Body(new ZodValidationPipe(updatePatientSchema)) input: UpdatePatientInput,
  ) {
    return this.patients.update(db, id, input);
  }

  @Delete(':id')
  @Roles(...PATIENT_DELETE_ROLES)
  @Audit({ action: 'patient.delete', entityType: 'Patient' })
  remove(@CurrentContext() { db }: RequestContext, @Param('id', uuid) id: string) {
    return this.patients.remove(db, id);
  }
}
