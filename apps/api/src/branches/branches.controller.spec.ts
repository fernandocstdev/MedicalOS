import { ForbiddenException, type ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { UserRoleName } from '@medicalos/types';
import { RolesGuard } from '../auth/roles.guard';
import { BranchesController } from './branches.controller';

type Handler = 'list' | 'create' | 'update' | 'createRoom' | 'updateRoom';

/** Debe coincidir con docs/arquitectura/autenticacion-y-permisos.md. */
const ALL_ROLES: UserRoleName[] = ['CLINIC_ADMIN', 'DOCTOR', 'RECEPTIONIST', 'ASSISTANT', 'NURSE', 'ACCOUNTANT'];
const ALLOWED: Record<Handler, UserRoleName[]> = {
  list:       ['CLINIC_ADMIN', 'DOCTOR', 'RECEPTIONIST', 'ASSISTANT', 'NURSE'],
  create:     ['CLINIC_ADMIN'],
  update:     ['CLINIC_ADMIN'],
  createRoom: ['CLINIC_ADMIN'],
  updateRoom: ['CLINIC_ADMIN'],
};

const guard = new RolesGuard(new Reflector());

function contextFor(handler: Handler, role: UserRoleName): ExecutionContext {
  const request = { context: { user: { role } } };
  return {
    getHandler:   () => BranchesController.prototype[handler],
    getClass:     () => BranchesController,
    switchToHttp: () => ({ getRequest: () => request }),
  } as unknown as ExecutionContext;
}

describe('BranchesController: permisos por rol', () => {
  const cases = (Object.keys(ALLOWED) as Handler[])
    .flatMap((handler) => ALL_ROLES.map((role) => [handler, role, ALLOWED[handler].includes(role)] as const));

  it.each(cases)('%s con rol %s → permitido: %s', (handler, role, allowed) => {
    const run = () => guard.canActivate(contextFor(handler, role));
    if (allowed) expect(run()).toBe(true);
    else expect(run).toThrow(ForbiddenException);
  });
});
