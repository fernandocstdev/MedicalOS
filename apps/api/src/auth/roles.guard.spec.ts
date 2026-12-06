import { ForbiddenException, type ExecutionContext } from '@nestjs/common';
import type { Reflector } from '@nestjs/core';
import { RolesGuard } from './roles.guard';

function contextWithRole(role?: string): ExecutionContext {
  const request = role ? { context: { user: { role } } } : {};
  return {
    getHandler:   () => undefined,
    getClass:     () => undefined,
    switchToHttp: () => ({ getRequest: () => request }),
  } as unknown as ExecutionContext;
}

const guardRequiring = (roles?: string[]) =>
  new RolesGuard({ getAllAndOverride: jest.fn().mockReturnValue(roles) } as unknown as Reflector);

describe('RolesGuard', () => {
  it('permite cuando el endpoint no declara roles', () => {
    expect(guardRequiring(undefined).canActivate(contextWithRole('RECEPTIONIST'))).toBe(true);
  });

  it('permite cuando el rol del usuario está en la lista', () => {
    expect(guardRequiring(['CLINIC_ADMIN', 'DOCTOR']).canActivate(contextWithRole('DOCTOR'))).toBe(true);
  });

  it('rechaza cuando el rol no está en la lista o no hay contexto', () => {
    expect(() => guardRequiring(['CLINIC_ADMIN']).canActivate(contextWithRole('RECEPTIONIST'))).toThrow(ForbiddenException);
    expect(() => guardRequiring(['CLINIC_ADMIN']).canActivate(contextWithRole())).toThrow(ForbiddenException);
  });
});
