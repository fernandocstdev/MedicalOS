import { HttpException, HttpStatus, Injectable, type CanActivate, type ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { readOnlyReason, type ReadOnlyReason } from '@medicalos/types';
import { ALLOWED_IN_READ_ONLY_KEY } from './read-only.decorator';
import type { RequestWithContext } from './request-context';

const MESSAGES: Record<ReadOnlyReason, string> = {
  TRIAL_ENDED:        'The trial ended; the clinic is read-only',
  SUBSCRIPTION_ENDED: 'The subscription ended; the clinic is read-only',
};

const READ_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

/**
 * Con la prueba vencida o la suscripción terminada, la clínica queda en solo lectura: conserva el acceso a sus expedientes (NOM-004) y
 * responde 402 a cualquier cambio, salvo los marcados con `@AllowedInReadOnly()`. Corre después de RolesGuard.
 */
@Injectable()
export class ReadOnlyGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<RequestWithContext & { method: string }>();
    // Sin contexto no hay clínica (endpoints públicos y de la cuenta)
    if (!request.context || READ_METHODS.has(request.method.toUpperCase())) return true;
    const code = readOnlyReason(request.context.tenant);
    if (!code) return true;
    if (this.reflector.getAllAndOverride<boolean>(ALLOWED_IN_READ_ONLY_KEY, [context.getHandler(), context.getClass()])) return true;

    throw new HttpException(
      { statusCode: HttpStatus.PAYMENT_REQUIRED, code, message: MESSAGES[code] },
      HttpStatus.PAYMENT_REQUIRED,
    );
  }
}
