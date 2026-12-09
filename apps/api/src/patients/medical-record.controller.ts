import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post } from '@nestjs/common';
import { MEDICAL_INFO_ROLES } from '@medicalos/types';
import {
  createAllergySchema, createMedicationSchema, updateMedicalHistorySchema,
  type CreateAllergyInput, type CreateMedicationInput, type UpdateMedicalHistoryInput,
} from '@medicalos/validations';
import { Audit } from '../audit/audit.decorator';
import { CurrentContext, type RequestContext } from '../auth/request-context';
import { Roles } from '../auth/roles.decorator';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { MedicalRecordService } from './medical-record';

const uuid = new ParseUUIDPipe({ version: '4' });

/**
 * Información médica de la ficha del paciente: antecedentes, alergias y medicamentos actuales.
 * Solo Médico, Enfermería y Administrador (`MEDICAL_INFO_ROLES`); el resto del personal ve solo
 * `allergyStatus` en la ficha. La bitácora usa el id del paciente y guarda qué campos cambiaron.
 */
@Controller('patients/:id/medical')
@Roles(...MEDICAL_INFO_ROLES)
export class MedicalRecordController {
  constructor(private readonly medical: MedicalRecordService) {}

  @Get()
  @Audit({ action: 'patient.medical.read', entityType: 'Patient' })
  get(@CurrentContext() { db }: RequestContext, @Param('id', uuid) id: string) {
    return this.medical.get(db, id);
  }

  @Patch('history')
  @Audit({ action: 'patient.medical.update', entityType: 'Patient' })
  updateHistory(
    @CurrentContext() { db, user }: RequestContext,
    @Param('id', uuid) id: string,
    @Body(new ZodValidationPipe(updateMedicalHistorySchema)) input: UpdateMedicalHistoryInput,
  ) {
    return this.medical.updateHistory(db, id, user.id, input);
  }

  @Post('allergies')
  @Audit({ action: 'patient.allergy.add', entityType: 'Patient' })
  addAllergy(
    @CurrentContext() { db, user }: RequestContext,
    @Param('id', uuid) id: string,
    @Body(new ZodValidationPipe(createAllergySchema)) input: CreateAllergyInput,
  ) {
    return this.medical.addAllergy(db, id, user.id, input);
  }

  @Delete('allergies/:allergyId')
  @Audit({ action: 'patient.allergy.remove', entityType: 'Patient' })
  removeAllergy(
    @CurrentContext() { db, user }: RequestContext,
    @Param('id', uuid) id: string,
    @Param('allergyId', uuid) allergyId: string,
  ) {
    return this.medical.removeAllergy(db, id, allergyId, user.id);
  }

  @Post('medications')
  @Audit({ action: 'patient.medication.add', entityType: 'Patient' })
  addMedication(
    @CurrentContext() { db, user }: RequestContext,
    @Param('id', uuid) id: string,
    @Body(new ZodValidationPipe(createMedicationSchema)) input: CreateMedicationInput,
  ) {
    return this.medical.addMedication(db, id, user.id, input);
  }

  @Delete('medications/:medicationId')
  @Audit({ action: 'patient.medication.remove', entityType: 'Patient' })
  removeMedication(
    @CurrentContext() { db, user }: RequestContext,
    @Param('id', uuid) id: string,
    @Param('medicationId', uuid) medicationId: string,
  ) {
    return this.medical.removeMedication(db, id, medicationId, user.id);
  }
}
