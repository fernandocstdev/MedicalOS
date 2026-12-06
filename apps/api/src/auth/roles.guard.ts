import { ForbiddenException, Injectable, type CanActivate, type ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { UserRole } from '@medicalos/db';
import { ROLES_KEY } from './roles.decorator';
import type { RequestWithContext } from './request-context';

/** Corre después del AuthGuard; sin @Roles el endpoint queda abierto a cualquier usuario autenticado. */
@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const requiredRoles = this.reflector.getAllAndOverride<UserRole[] | undefined>(ROLES_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!requiredRoles?.length) return true;

    const { context: requestContext } = context.switchToHttp().getRequest<RequestWithContext>();
    if (!requestContext || !requiredRoles.includes(requestContext.user.role)) {
      throw new ForbiddenException('Insufficient role');
    }
    return true;
  }
}
