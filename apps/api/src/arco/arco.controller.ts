import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { ARCO_ROLES } from '@medicalos/types';
import {
  createArcoRequestSchema,
  listArcoRequestsQuerySchema,
  resolveArcoRequestSchema,
  type CreateArcoRequestInput,
  type ListArcoRequestsQuery,
  type ResolveArcoRequestInput,
} from '@medicalos/validations';
import { Audit } from '../audit/audit.decorator';
import { CurrentContext, type RequestContext } from '../auth/request-context';
import { AllowedInReadOnly } from '../auth/read-only.decorator';
import { Roles } from '../auth/roles.decorator';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { ArcoService } from './arco.service';

const uuid = new ParseUUIDPipe({ version: '4' });

/** Solicitudes ARCO: las registra y resuelve el responsable de datos de la clínica (administrador). */
@Controller('arco-requests')
@Roles(...ARCO_ROLES)
export class ArcoController {
  constructor(private readonly arco: ArcoService) {}

  @Get()
  list(
    @CurrentContext() { db }: RequestContext,
    @Query(new ZodValidationPipe(listArcoRequestsQuerySchema)) query: ListArcoRequestsQuery,
  ) {
    return this.arco.list(db, query);
  }

  @Get(':id')
  @Audit({ action: 'arco_request.read', entityType: 'ArcoRequest' })
  get(@CurrentContext() { db }: RequestContext, @Param('id', uuid) id: string) {
    return this.arco.get(db, id);
  }

  @Post()
  @AllowedInReadOnly()
  @Audit({ action: 'arco_request.create', entityType: 'ArcoRequest', entityId: 'response.id' })
  create(
    @CurrentContext() { db, tenant, user }: RequestContext,
    @Body(new ZodValidationPipe(createArcoRequestSchema)) input: CreateArcoRequestInput,
  ) {
    return this.arco.create(db, tenant.timezone, user.id, input);
  }

  @Patch(':id/resolution')
  @AllowedInReadOnly()
  @Audit({ action: 'arco_request.resolve', entityType: 'ArcoRequest' })
  resolve(
    @CurrentContext() { db, user }: RequestContext,
    @Param('id', uuid) id: string,
    @Body(new ZodValidationPipe(resolveArcoRequestSchema)) input: ResolveArcoRequestInput,
  ) {
    return this.arco.resolve(db, id, user.id, input);
  }
}
