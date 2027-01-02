import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post } from '@nestjs/common';
import { ENCOUNTER_ROLES, ENCOUNTER_WRITE_ROLES } from '@medicalos/types';
import {
  createAddendumSchema, createVitalSignsSchema, openEncounterSchema, updateEncounterSchema,
  type CreateAddendumInput, type CreateVitalSignsInput, type OpenEncounterInput, type UpdateEncounterInput,
} from '@medicalos/validations';
import { Audit } from '../audit/audit.decorator';
import { CurrentContext, type RequestContext } from '../auth/request-context';
import { AllowedInReadOnly } from '../auth/read-only.decorator';
import { Roles } from '../auth/roles.decorator';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { EncountersService } from './encounters.service';

const uuid = new ParseUUIDPipe({ version: '4' });

/**
 * Consultas. El rol abre la puerta; qué parte ve o edita cada quien lo decide el servicio por consulta
 * (especialidad confidencial, quién la atiende, si está firmada).
 */
@Controller()
@Roles(...ENCOUNTER_ROLES)
export class EncountersController {
  constructor(private readonly encounters: EncountersService) {}

  @Get('patients/:id/encounters')
  @Audit({ action: 'patient.encounters.read', entityType: 'Patient' })
  listByPatient(@CurrentContext() { db, user }: RequestContext, @Param('id', uuid) id: string) {
    return this.encounters.listByPatient(db, user, id);
  }

  @Post('encounters')
  @HttpCode(200) // Devuelve la que ya existe si la cita ya tenía consulta
  @Audit({ action: 'encounter.open', entityType: 'Encounter', entityId: 'response.id' })
  open(@CurrentContext() { db, user }: RequestContext, @Body(new ZodValidationPipe(openEncounterSchema)) input: OpenEncounterInput) {
    return this.encounters.open(db, user, input);
  }

  /** Antes de `encounters/:id`, que capturaría "drafts" como id. */
  @Get('encounters/drafts')
  @Roles(...ENCOUNTER_WRITE_ROLES)
  drafts(@CurrentContext() { db, user }: RequestContext) {
    return this.encounters.drafts(db, user);
  }

  /** También antes de `encounters/:id`. */
  @Get('encounters/recent-patients')
  @Roles(...ENCOUNTER_WRITE_ROLES)
  recentPatients(@CurrentContext() { db, user }: RequestContext) {
    return this.encounters.recentPatients(db, user);
  }

  /** También antes de `encounters/:id`. */
  @Get('encounters/frequent-diagnoses')
  @Roles(...ENCOUNTER_WRITE_ROLES)
  frequentDiagnoses(@CurrentContext() { db, user }: RequestContext) {
    return this.encounters.frequentDiagnoses(db, user);
  }

  @Get('encounters/:id')
  @Audit({ action: 'encounter.read', entityType: 'Encounter' })
  get(@CurrentContext() { db, user }: RequestContext, @Param('id', uuid) id: string) {
    return this.encounters.get(db, user, id);
  }

  @Patch('encounters/:id')
  @AllowedInReadOnly()
  @Roles(...ENCOUNTER_WRITE_ROLES)
  @Audit({ action: 'encounter.update', entityType: 'Encounter', nested: ['form'] })
  update(
    @CurrentContext() { db, user }: RequestContext,
    @Param('id', uuid) id: string,
    @Body(new ZodValidationPipe(updateEncounterSchema)) input: UpdateEncounterInput,
  ) {
    return this.encounters.update(db, user, id, input);
  }

  @Post('encounters/:id/signature')
  @AllowedInReadOnly()
  @Roles(...ENCOUNTER_WRITE_ROLES)
  @Audit({ action: 'encounter.sign', entityType: 'Encounter' })
  sign(@CurrentContext() { db, user }: RequestContext, @Param('id', uuid) id: string) {
    return this.encounters.sign(db, user, id);
  }

  /** Solo en borrador; una firmada se corrige con adendas. */
  @Post('encounters/:id/cancellation')
  @AllowedInReadOnly()
  @Roles(...ENCOUNTER_WRITE_ROLES)
  @Audit({ action: 'encounter.cancel', entityType: 'Encounter' })
  cancel(@CurrentContext() { db, user }: RequestContext, @Param('id', uuid) id: string) {
    return this.encounters.cancel(db, user, id);
  }

  @Post('encounters/:id/vital-signs')
  @Audit({ action: 'encounter.vitals.add', entityType: 'Encounter' })
  addVitalSigns(
    @CurrentContext() { db, user }: RequestContext,
    @Param('id', uuid) id: string,
    @Body(new ZodValidationPipe(createVitalSignsSchema)) input: CreateVitalSignsInput,
  ) {
    return this.encounters.addVitalSigns(db, user, id, input);
  }

  @Delete('encounters/:id/vital-signs/:vitalSignsId')
  @Audit({ action: 'encounter.vitals.remove', entityType: 'Encounter' })
  removeVitalSigns(
    @CurrentContext() { db, user }: RequestContext,
    @Param('id', uuid) id: string,
    @Param('vitalSignsId', uuid) vitalSignsId: string,
  ) {
    return this.encounters.removeVitalSigns(db, user, id, vitalSignsId);
  }

  @Post('encounters/:id/addenda')
  @Roles(...ENCOUNTER_WRITE_ROLES)
  @Audit({ action: 'encounter.addendum.add', entityType: 'Encounter' })
  addAddendum(
    @CurrentContext() { db, user }: RequestContext,
    @Param('id', uuid) id: string,
    @Body(new ZodValidationPipe(createAddendumSchema)) input: CreateAddendumInput,
  ) {
    return this.encounters.addAddendum(db, user, id, input);
  }
}
