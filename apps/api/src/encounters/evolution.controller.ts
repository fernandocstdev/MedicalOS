import { Controller, Get, Param, ParseUUIDPipe } from '@nestjs/common';
import { ENCOUNTER_ROLES } from '@medicalos/types';
import { Audit } from '../audit/audit.decorator';
import { CurrentContext, type RequestContext } from '../auth/request-context';
import { Roles } from '../auth/roles.decorator';
import { EvolutionService } from './evolution.service';

@Controller()
@Roles(...ENCOUNTER_ROLES)
export class EvolutionController {
  constructor(private readonly evolution: EvolutionService) {}

  @Get('patients/:id/evolution')
  @Audit({ action: 'patient.evolution.read', entityType: 'Patient' })
  get(@CurrentContext() { db, user }: RequestContext, @Param('id', new ParseUUIDPipe({ version: '4' })) id: string) {
    return this.evolution.get(db, user, id);
  }
}
