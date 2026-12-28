import {
  Injectable,
  Logger,
  type CallHandler,
  type ExecutionContext,
  type NestInterceptor,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { from, mergeMap, type Observable } from 'rxjs';
import type { RequestWithContext } from '../auth/request-context';
import { AUDIT_KEY, type AuditOptions } from './audit.decorator';
import { AuditService } from './audit.service';

type AuditedRequest = RequestWithContext & {
  params?: Record<string, string>;
  body?:   unknown;
  ip?:     string;
};

/**
 * Registra en la bitácora los endpoints marcados con `@Audit()` tras responder con éxito.
 * Si la escritura falla, la respuesta falla también: un acceso a datos de paciente que no
 * queda registrado no debe entregarse.
 */
@Injectable()
export class AuditInterceptor implements NestInterceptor {
  private readonly logger = new Logger(AuditInterceptor.name);

  constructor(
    private readonly reflector: Reflector,
    private readonly audit:     AuditService,
  ) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const options = this.reflector.getAllAndOverride<AuditOptions | undefined>(AUDIT_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!options) return next.handle();

    const request = context.switchToHttp().getRequest<AuditedRequest>();

    return next.handle().pipe(
      mergeMap((response) => from(this.write(options, request, response).then(() => response))),
    );
  }

  private async write(options: AuditOptions, request: AuditedRequest, response: unknown): Promise<void> {
    const ctx = request.context;
    if (!ctx) {
      // @Audit en un endpoint @Public(): error de programación, no del usuario
      this.logger.error(`@Audit(${options.action}) en un endpoint sin contexto autenticado`);
      throw new Error('Audited endpoint requires an authenticated context');
    }

    const entityId = options.entityId === 'response.id'
      ? (response as { id?: unknown } | null)?.id
      : request.params?.id;
    if (typeof entityId !== 'string') {
      throw new Error(`Cannot resolve entityId for audit action ${options.action}`);
    }

    const body = request.body;
    const changedFields = body && typeof body === 'object' && !Array.isArray(body)
      ? Object.entries(body).flatMap(([key, value]) => (options.nested?.includes(key) && value && typeof value === 'object'
          ? Object.keys(value).map((child) => `${key}.${child}`)
          : [key]))
      : undefined;

    await this.audit.record(ctx.db, {
      userId:     ctx.user.id,
      action:     options.action,
      entityType: options.entityType,
      entityId,
      changedFields,
      ipAddress:  request.ip ?? null,
    });
  }
}
