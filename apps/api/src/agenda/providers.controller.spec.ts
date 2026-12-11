import { ForbiddenException, type ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { UserRoleName } from '@medicalos/types';
import { RolesGuard } from '../auth/roles.guard';
import { ProvidersController } from './providers.controller';

type Handler = 'list' | 'get' | 'availability' | 'availabilityRange' | 'create' | 'update' | 'replaceSchedule' | 'addBlock' | 'removeBlock';

const AGENDA: UserRoleName[] = ['CLINIC_ADMIN', 'DOCTOR', 'RECEPTIONIST', 'ASSISTANT', 'NURSE'];
/** El médico pasa este filtro, pero el servicio solo le deja editar su propia agenda. */
const SCHEDULE: UserRoleName[] = ['CLINIC_ADMIN', 'RECEPTIONIST', 'DOCTOR'];

/** Matriz de permisos esperada; debe coincidir con docs/arquitectura/autenticacion-y-permisos.md. */
const MATRIX: Record<Handler, UserRoleName[]> = {
  list:            AGENDA,
  get:             AGENDA,
  availability:    AGENDA,
  availabilityRange: AGENDA,
  create:          ['CLINIC_ADMIN'],
  update:          ['CLINIC_ADMIN'],
  replaceSchedule: SCHEDULE,
  addBlock:        SCHEDULE,
  removeBlock:     SCHEDULE,
};
const ALL_ROLES: UserRoleName[] = ['CLINIC_ADMIN', 'DOCTOR', 'RECEPTIONIST', 'ASSISTANT', 'NURSE', 'ACCOUNTANT'];

const guard = new RolesGuard(new Reflector());

function contextFor(handler: Handler, role: UserRoleName): ExecutionContext {
  const request = { context: { user: { role } } };
  return {
    getHandler:   () => ProvidersController.prototype[handler],
    getClass:     () => ProvidersController,
    switchToHttp: () => ({ getRequest: () => request }),
  } as unknown as ExecutionContext;
}

describe('ProvidersController: permisos por rol', () => {
  const cases = (Object.keys(MATRIX) as Handler[]).flatMap((handler) =>
    ALL_ROLES.map((role) => [handler, role, MATRIX[handler].includes(role)] as const));

  it.each(cases)('%s con rol %s → permitido: %s', (handler, role, allowed) => {
    const run = () => guard.canActivate(contextFor(handler, role));
    if (allowed) expect(run()).toBe(true);
    else expect(run).toThrow(ForbiddenException);
  });
});
