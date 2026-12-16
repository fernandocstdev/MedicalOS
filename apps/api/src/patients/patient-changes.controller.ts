import { Controller, Get, Param, ParseUUIDPipe } from '@nestjs/common';
import { MEDICAL_INFO_ROLES } from '@medicalos/types';
import { Audit } from '../audit/audit.decorator';
import { CurrentContext, type RequestContext } from '../auth/request-context';
import { Roles } from '../auth/roles.decorator';
import { PatientChangesService } from './patient-changes';

/** Historial de cambios de la ficha. Trae el texto anterior de los antecedentes: mismos roles que la información médica. */
@Controller('patients/:id/changes')
@Roles(...MEDICAL_INFO_ROLES)
export class PatientChangesController {
  constructor(private readonly changes: PatientChangesService) {}

  @Get()
  @Audit({ action: 'patient.changes.read', entityType: 'Patient' })
  get(@CurrentContext() { db }: RequestContext, @Param('id', new ParseUUIDPipe({ version: '4' })) id: string) {
    return this.changes.get(db, id);
  }
}
