import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post } from '@nestjs/common';
import { PROVIDER_ADMIN_ROLES, USER_ADMIN_ROLES, type PlanType } from '@medicalos/types';
import { inviteUserSchema, updateUserSchema, type InviteUserInput, type UpdateUserInput } from '@medicalos/validations';
import { Audit } from '../audit/audit.decorator';
import { CurrentContext, type RequestContext } from '../auth/request-context';
import { AllowedInReadOnly } from '../auth/read-only.decorator';
import { Roles } from '../auth/roles.decorator';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { UsersService } from './users.service';

const uuid = new ParseUUIDPipe({ version: '4' });

/**
 * Personal de la clínica: invitar, cambiar rol o datos, desactivar y reactivar (`USER_ADMIN_ROLES`).
 * La lista también la usa el alta de médicos de la agenda (`PROVIDER_ADMIN_ROLES`).
 */
@Controller('users')
@Roles(...USER_ADMIN_ROLES)
export class UsersController {
  constructor(private readonly users: UsersService) {}

  @Get()
  @Roles(...USER_ADMIN_ROLES, ...PROVIDER_ADMIN_ROLES)
  list(@CurrentContext() { db }: RequestContext) {
    return this.users.list(db);
  }

  @Get(':id')
  get(@CurrentContext() { db }: RequestContext, @Param('id', uuid) id: string) {
    return this.users.get(db, id);
  }

  @Post()
  @Audit({ action: 'user.invite', entityType: 'User', entityId: 'response.id' })
  invite(
    @CurrentContext() { db, tenant }: RequestContext,
    @Body(new ZodValidationPipe(inviteUserSchema)) input: InviteUserInput,
  ) {
    return this.users.invite(db, tenant, input);
  }

  @Patch(':id')
  @AllowedInReadOnly()
  @Audit({ action: 'user.update', entityType: 'User' })
  update(
    @CurrentContext() { db, tenant, user }: RequestContext,
    @Param('id', uuid) id: string,
    @Body(new ZodValidationPipe(updateUserSchema)) input: UpdateUserInput,
  ) {
    return this.users.update(db, tenant.plan as PlanType, user, id, input);
  }

  @Post(':id/invitation')
  @HttpCode(200)
  @Audit({ action: 'user.invitation.resend', entityType: 'User' })
  resendInvitation(@CurrentContext() { db, tenant }: RequestContext, @Param('id', uuid) id: string) {
    return this.users.resendInvitation(db, tenant, id);
  }

  @Delete(':id/invitation')
  @AllowedInReadOnly()
  @HttpCode(204)
  @Audit({ action: 'user.invitation.cancel', entityType: 'User' })
  cancelInvitation(@CurrentContext() { db, tenant }: RequestContext, @Param('id', uuid) id: string) {
    return this.users.cancelInvitation(db, tenant, id);
  }
}
