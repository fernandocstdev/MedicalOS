import { ForbiddenException, type ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { UserRoleName } from '@medicalos/types';
import { RolesGuard } from '../auth/roles.guard';
import { PatientsController } from './patients.controller';

type Handler = 'list' | 'get' | 'create' | 'update' | 'remove' | 'export';

/** Matriz de permisos esperada; debe coincidir con docs/arquitectura/autenticacion-y-permisos.md. */
const MATRIX: Record<Handler, UserRoleName[]> = {
  list:   ['CLINIC_ADMIN', 'DOCTOR', 'RECEPTIONIST', 'ASSISTANT', 'NURSE', 'ACCOUNTANT'],
  get:    ['CLINIC_ADMIN', 'DOCTOR', 'RECEPTIONIST', 'ASSISTANT', 'NURSE'],
  create: ['CLINIC_ADMIN', 'DOCTOR', 'RECEPTIONIST', 'ASSISTANT', 'NURSE'],
  update: ['CLINIC_ADMIN', 'DOCTOR', 'RECEPTIONIST', 'ASSISTANT', 'NURSE'],
  remove: ['CLINIC_ADMIN'],
  export: ['CLINIC_ADMIN'],
};
const ALL_ROLES: UserRoleName[] = ['CLINIC_ADMIN', 'DOCTOR', 'RECEPTIONIST', 'ASSISTANT', 'NURSE', 'ACCOUNTANT'];

const guard = new RolesGuard(new Reflector());

function contextFor(handler: Handler, role: UserRoleName): ExecutionContext {
  const request = { context: { user: { role } } };
  return {
    getHandler:   () => PatientsController.prototype[handler],
    getClass:     () => PatientsController,
    switchToHttp: () => ({ getRequest: () => request }),
  } as unknown as ExecutionContext;
}

describe('PatientsController: permisos por rol', () => {
  const cases = (Object.keys(MATRIX) as Handler[]).flatMap((handler) =>
    ALL_ROLES.map((role) => [handler, role, MATRIX[handler].includes(role)] as const));

  it.each(cases)('%s con rol %s → permitido: %s', (handler, role, allowed) => {
    const run = () => guard.canActivate(contextFor(handler, role));
    if (allowed) expect(run()).toBe(true);
    else expect(run).toThrow(ForbiddenException);
  });
});
