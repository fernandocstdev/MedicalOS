import {
  HttpException,
  HttpStatus,
  Inject,
  Injectable,
  type CanActivate,
  type ExecutionContext,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { resolveTenantSlug, TENANT_SLUG_HEADER } from '@medicalos/types';
import { API_CONFIG, type ApiConfig } from '../config/api-config';
import type { RequestWithContext } from '../auth/request-context';
import { RateLimitService } from './rate-limit.service';
import { SKIP_RATE_LIMIT_KEY } from './skip-rate-limit.decorator';

export const RATE_LIMIT_WINDOW_MS = 60_000;

const READ_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

interface RateLimitedRequest extends RequestWithContext {
  method: string;
  ip?:    string;
}

interface HeaderWriter {
  setHeader(name: string, value: string | number): void;
}

/**
 * Límites de uso por ventana de un minuto. Corre después del AuthGuard para conocer al usuario.
 *
 * Todas las llamadas llegan desde el servidor de Next, así que la IP no distingue a nadie: con
 * sesión se cuenta por usuario (consultas y cambios por separado); sin sesión, por clínica.
 */
@Injectable()
export class RateLimitGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly limiter:   RateLimitService,
    @Inject(API_CONFIG) private readonly config: ApiConfig,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    if (!this.limiter.enabled || this.isSkipped(context)) return true;

    const http     = context.switchToHttp();
    const request  = http.getRequest<RateLimitedRequest>();
    const response = http.getResponse<HeaderWriter>();
    const { key, limit } = this.bucketFor(request);

    const result = await this.limiter.hit(key, limit, RATE_LIMIT_WINDOW_MS);
    if (!result) return true;

    const resetSeconds = Math.max(1, Math.ceil(result.resetMs / 1000));
    response.setHeader('RateLimit-Limit', result.limit);
    response.setHeader('RateLimit-Remaining', result.remaining);
    response.setHeader('RateLimit-Reset', resetSeconds);
    if (result.allowed) return true;

    response.setHeader('Retry-After', resetSeconds);
    throw new HttpException(
      { statusCode: HttpStatus.TOO_MANY_REQUESTS, code: 'RATE_LIMITED', message: 'Too many requests' },
      HttpStatus.TOO_MANY_REQUESTS,
    );
  }

  private isSkipped(context: ExecutionContext): boolean {
    return this.reflector.getAllAndOverride<boolean>(SKIP_RATE_LIMIT_KEY, [
      context.getHandler(),
      context.getClass(),
    ]) === true;
  }

  private bucketFor(request: RateLimitedRequest): { key: string; limit: number } {
    const limits = this.config.rateLimit;
    if (request.context) {
      const { tenant, user } = request.context;
      const write = !READ_METHODS.has(request.method.toUpperCase());
      return {
        key:   `rl:user:${tenant.id}:${user.id}:${write ? 'write' : 'read'}`,
        limit: write ? limits.writePerMinute : limits.readPerMinute,
      };
    }
    if (request.session) {
      // Endpoints de la cuenta (sin clínica): por usuario de Clerk
      const write = !READ_METHODS.has(request.method.toUpperCase());
      return {
        key:   `rl:account:${request.session.clerkUserId}:${write ? 'write' : 'read'}`,
        limit: write ? limits.writePerMinute : limits.readPerMinute,
      };
    }
    // Sin sesión (endpoints públicos): por clínica; sin clínica reconocible, por IP
    const slug = resolveTenantSlug(
      request.headers[TENANT_SLUG_HEADER],
      request.headers.host as string | undefined,
      this.config.tenantBaseDomain,
    );
    return {
      key:   slug ? `rl:public:tenant:${slug}` : `rl:public:ip:${request.ip ?? 'unknown'}`,
      limit: limits.publicPerMinute,
    };
  }
}
