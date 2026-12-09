import { createParamDecorator, type ExecutionContext } from '@nestjs/common';
import type { PrismaClient, Tenant, User } from '@medicalos/db';

/** Contexto autenticado que el AuthGuard adjunta a cada request privado. */
export interface RequestContext {
  tenant: Tenant;
  user:   User;
  /** Cliente Prisma ya apuntando al schema del tenant */
  db:     PrismaClient;
}

/** Sesión sin clínica, en endpoints `@SessionOnly()`. */
export interface AccountSession {
  clerkUserId: string;
}

export interface RequestWithContext {
  headers: Record<string, string | string[] | undefined>;
  context?: RequestContext;
  session?: AccountSession;
}

export const CurrentSession = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): AccountSession => {
    const request = ctx.switchToHttp().getRequest<RequestWithContext>();
    if (!request.session) throw new Error('AccountSession missing: endpoint is not @SessionOnly()');
    return request.session;
  },
);

export const CurrentContext = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): RequestContext => {
    const request = ctx.switchToHttp().getRequest<RequestWithContext>();
    if (!request.context) {
      throw new Error('RequestContext missing: endpoint is not protected by AuthGuard');
    }
    return request.context;
  },
);
