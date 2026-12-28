import { ForbiddenException, type ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { UserRoleName } from '@medicalos/types';
import { RolesGuard } from '../auth/roles.guard';
import { AppointmentsController } from './appointments.controller';

type Handler = 'list' | 'days' | 'get' | 'create' | 'update' | 'updateStatus';

/** Toda la agenda es para el personal de atención; el contador no. Debe coincidir con docs/arquitectura/autenticacion-y-permisos.md. */
const ALLOWED: UserRoleName[] = ['CLINIC_ADMIN', 'DOCTOR', 'RECEPTIONIST', 'ASSISTANT', 'NURSE'];
const ALL_ROLES: UserRoleName[] = [...ALLOWED, 'ACCOUNTANT'];
const HANDLERS: Handler[] = ['list', 'days', 'get', 'create', 'update', 'updateStatus'];

const guard = new RolesGuard(new Reflector());

function contextFor(handler: Handler, role: UserRoleName): ExecutionContext {
  const request = { context: { user: { role } } };
  return {
    getHandler:   () => AppointmentsController.prototype[handler],
    getClass:     () => AppointmentsController,
    switchToHttp: () => ({ getRequest: () => request }),
  } as unknown as ExecutionContext;
}

describe('AppointmentsController: permisos por rol', () => {
  const cases = HANDLERS.flatMap((handler) => ALL_ROLES.map((role) => [handler, role, ALLOWED.includes(role)] as const));

  it.each(cases)('%s con rol %s → permitido: %s', (handler, role, allowed) => {
    const run = () => guard.canActivate(contextFor(handler, role));
    if (allowed) expect(run()).toBe(true);
    else expect(run).toThrow(ForbiddenException);
  });
});
