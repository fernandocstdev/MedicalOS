import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post } from '@nestjs/common';
import { AGENDA_ROLES, BRANCH_ADMIN_ROLES, type PlanType } from '@medicalos/types';
import {
  createBranchSchema,
  createRoomSchema,
  updateBranchSchema,
  updateRoomSchema,
  type CreateBranchInput,
  type CreateRoomInput,
  type UpdateBranchInput,
  type UpdateRoomInput,
} from '@medicalos/validations';
import { Audit } from '../audit/audit.decorator';
import { AllowedInReadOnly } from '../auth/read-only.decorator';
import { CurrentContext, type RequestContext } from '../auth/request-context';
import { Roles } from '../auth/roles.decorator';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { BranchesService } from './branches.service';

const uuid = new ParseUUIDPipe({ version: '4' });

/**
 * Sucursales y sus consultorios.
 * - Consulta: quien usa la agenda (para elegir sucursal y ver el consultorio de cada turno).
 * - Alta, edición y baja: administradores (`BRANCH_ADMIN_ROLES`).
 */
@Controller('branches')
@Roles(...AGENDA_ROLES)
export class BranchesController {
  constructor(private readonly branches: BranchesService) {}

  @Get()
  list(@CurrentContext() { db }: RequestContext) {
    return this.branches.list(db);
  }

  @Post()
  @Roles(...BRANCH_ADMIN_ROLES)
  @Audit({ action: 'branch.create', entityType: 'Branch', entityId: 'response.id' })
  create(
    @CurrentContext() { db, tenant }: RequestContext,
    @Body(new ZodValidationPipe(createBranchSchema)) input: CreateBranchInput,
  ) {
    return this.branches.create(db, tenant.plan as PlanType, input);
  }

  // Disponible en solo lectura: para contratar un plan menor primero hay que cerrar las que sobran
  @Patch(':id')
  @AllowedInReadOnly()
  @Roles(...BRANCH_ADMIN_ROLES)
  @Audit({ action: 'branch.update', entityType: 'Branch' })
  update(
    @CurrentContext() { db, tenant }: RequestContext,
    @Param('id', uuid) id: string,
    @Body(new ZodValidationPipe(updateBranchSchema)) input: UpdateBranchInput,
  ) {
    return this.branches.update(db, tenant.plan as PlanType, id, input);
  }

  @Post(':id/rooms')
  @Roles(...BRANCH_ADMIN_ROLES)
  @Audit({ action: 'room.create', entityType: 'Room', entityId: 'response.id' })
  createRoom(
    @CurrentContext() { db }: RequestContext,
    @Param('id', uuid) id: string,
    @Body(new ZodValidationPipe(createRoomSchema)) input: CreateRoomInput,
  ) {
    return this.branches.createRoom(db, id, input);
  }

  @Patch(':id/rooms/:roomId')
  @Roles(...BRANCH_ADMIN_ROLES)
  @Audit({ action: 'room.update', entityType: 'Room', entityId: 'response.id' })
  updateRoom(
    @CurrentContext() { db }: RequestContext,
    @Param('id', uuid) id: string,
    @Param('roomId', uuid) roomId: string,
    @Body(new ZodValidationPipe(updateRoomSchema)) input: UpdateRoomInput,
  ) {
    return this.branches.updateRoom(db, id, roomId, input);
  }
}
