import { ForbiddenException, type ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { UserRoleName } from '@medicalos/types';
import { RolesGuard } from '../auth/roles.guard';
import { ArcoController } from './arco.controller';

type Handler = 'list' | 'get' | 'create' | 'resolve';

/** Solo el administrador (responsable de datos). Debe coincidir con docs/arquitectura/autenticacion-y-permisos.md. */
const ALL_ROLES: UserRoleName[] = ['CLINIC_ADMIN', 'DOCTOR', 'RECEPTIONIST', 'ASSISTANT', 'NURSE', 'ACCOUNTANT'];
const HANDLERS: Handler[] = ['list', 'get', 'create', 'resolve'];

const guard = new RolesGuard(new Reflector());

function contextFor(handler: Handler, role: UserRoleName): ExecutionContext {
  const request = { context: { user: { role } } };
  return {
    getHandler:   () => ArcoController.prototype[handler],
    getClass:     () => ArcoController,
    switchToHttp: () => ({ getRequest: () => request }),
  } as unknown as ExecutionContext;
}

describe('ArcoController: permisos por rol', () => {
  const cases = HANDLERS.flatMap((handler) => ALL_ROLES.map((role) => [handler, role, role === 'CLINIC_ADMIN'] as const));

  it.each(cases)('%s con rol %s → permitido: %s', (handler, role, allowed) => {
    const run = () => guard.canActivate(contextFor(handler, role));
    if (allowed) expect(run()).toBe(true);
    else expect(run).toThrow(ForbiddenException);
  });
});
