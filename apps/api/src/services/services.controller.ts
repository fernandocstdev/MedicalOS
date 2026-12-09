import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post } from '@nestjs/common';
import { SERVICE_ADMIN_ROLES } from '@medicalos/types';
import {
  createServiceSchema,
  updateServiceSchema,
  type CreateServiceInput,
  type UpdateServiceInput,
} from '@medicalos/validations';
import { Audit } from '../audit/audit.decorator';
import { CurrentContext, type RequestContext } from '../auth/request-context';
import { Roles } from '../auth/roles.decorator';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { ServicesService } from './services.service';

/**
 * Catálogo de servicios y tipos de consulta.
 * - Consulta: todos los roles (la agenda los usa al agendar; el contador, por los precios).
 * - Alta y edición: administradores (`SERVICE_ADMIN_ROLES`).
 */
@Controller('services')
export class ServicesController {
  constructor(private readonly services: ServicesService) {}

  @Get()
  list(@CurrentContext() { db }: RequestContext) {
    return this.services.list(db);
  }

  @Post()
  @Roles(...SERVICE_ADMIN_ROLES)
  @Audit({ action: 'service.create', entityType: 'Service', entityId: 'response.id' })
  create(
    @CurrentContext() { db }: RequestContext,
    @Body(new ZodValidationPipe(createServiceSchema)) input: CreateServiceInput,
  ) {
    return this.services.create(db, input);
  }

  @Patch(':id')
  @Roles(...SERVICE_ADMIN_ROLES)
  @Audit({ action: 'service.update', entityType: 'Service' })
  update(
    @CurrentContext() { db }: RequestContext,
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Body(new ZodValidationPipe(updateServiceSchema)) input: UpdateServiceInput,
  ) {
    return this.services.update(db, id, input);
  }
}
