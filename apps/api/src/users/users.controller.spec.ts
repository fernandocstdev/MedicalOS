import { ForbiddenException, type ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { USER_ROLES, type UserRoleName } from '@medicalos/types';
import { userRoleSchema } from '@medicalos/validations';
import { RolesGuard } from '../auth/roles.guard';
import { UsersController } from './users.controller';

type Handler = 'list' | 'get' | 'invite' | 'update' | 'resendInvitation' | 'cancelInvitation';

/** Debe coincidir con docs/arquitectura/autenticacion-y-permisos.md. */
const ALL_ROLES: UserRoleName[] = ['CLINIC_ADMIN', 'DOCTOR', 'RECEPTIONIST', 'ASSISTANT', 'NURSE', 'ACCOUNTANT'];
const ADMIN: UserRoleName[] = ['CLINIC_ADMIN'];
const ALLOWED: Record<Handler, UserRoleName[]> = {
  list: ADMIN, get: ADMIN, invite: ADMIN, update: ADMIN, resendInvitation: ADMIN, cancelInvitation: ADMIN,
};

const guard = new RolesGuard(new Reflector());

function contextFor(handler: Handler, role: UserRoleName): ExecutionContext {
  const request = { context: { user: { role } } };
  return {
    getHandler:   () => UsersController.prototype[handler],
    getClass:     () => UsersController,
    switchToHttp: () => ({ getRequest: () => request }),
  } as unknown as ExecutionContext;
}

describe('UsersController: permisos por rol', () => {
  const cases = (Object.keys(ALLOWED) as Handler[])
    .flatMap((handler) => ALL_ROLES.map((role) => [handler, role, ALLOWED[handler].includes(role)] as const));

  it.each(cases)('%s con rol %s → permitido: %s', (handler, role, allowed) => {
    const run = () => guard.canActivate(contextFor(handler, role));
    if (allowed) expect(run()).toBe(true);
    else expect(run).toThrow(ForbiddenException);
  });

  it('la lista de roles es la misma en tipos, validaciones y esta matriz', () => {
    expect([...USER_ROLES]).toEqual(ALL_ROLES);
    expect(userRoleSchema.options).toEqual(ALL_ROLES);
  });
});
