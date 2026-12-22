import {
  ForbiddenException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  UnauthorizedException,
  type CanActivate,
  type ExecutionContext,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { PrismaClient, Tenant, User } from '@medicalos/db';
import { ClerkOrganizations } from '../clerk/clerk-organizations';
import { API_CONFIG, type ApiConfig } from '../config/api-config';
import { TenantDirectoryService } from '../tenancy/tenant-directory.service';
import { TenantPrismaService } from '../tenancy/tenant-prisma.service';
import { resolveTenantSlug, TENANT_SLUG_HEADER } from '@medicalos/types';
import { isAuthorizedParty } from './authorized-party';
import { SessionTokenVerifier } from './clerk-token.verifier';
import { IS_PUBLIC_KEY, IS_SESSION_ONLY_KEY } from './public.decorator';
import type { RequestWithContext } from './request-context';

/**
 * Guard global: resuelve el tenant, valida la sesión de Clerk, verifica que el token se haya
 * emitido en el subdominio de la clínica (`azp`) y que su organización sea la del tenant, y carga
 * el usuario desde el schema del tenant. La primera vez que entra una persona invitada, la liga a su
 * cuenta de Clerk por su correo verificado.
 */
@Injectable()
export class AuthGuard implements CanActivate {
  private readonly logger = new Logger(AuthGuard.name);

  constructor(
    private readonly reflector:       Reflector,
    private readonly tokenVerifier:   SessionTokenVerifier,
    private readonly tenantDirectory: TenantDirectoryService,
    private readonly tenantPrisma:    TenantPrismaService,
    private readonly clerk:           ClerkOrganizations,
    @Inject(API_CONFIG) private readonly config: ApiConfig,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    if (this.hasFlag(context, IS_PUBLIC_KEY)) return true;

    const request = context.switchToHttp().getRequest<RequestWithContext>();
    if (this.hasFlag(context, IS_SESSION_ONLY_KEY)) {
      // Portal raíz: el token debe venir de un origen configurado (no del subdominio de una clínica)
      const session = await this.verifySession(request);
      if (session.authorizedParty && !this.config.authorizedParties.includes(session.authorizedParty)) {
        throw new UnauthorizedException('Invalid authorized party');
      }
      request.session = { clerkUserId: session.clerkUserId };
      return true;
    }

    const tenant  = await this.resolveTenant(request);
    const session = await this.verifySession(request);

    // El token debe venir del portal de esta clínica (o de un origen configurado explícitamente)
    const authorized = isAuthorizedParty(session.authorizedParty, tenant.slug, {
      exactOrigins:     this.config.authorizedParties,
      tenantBaseDomain: this.config.tenantBaseDomain,
    });
    if (!authorized) throw new UnauthorizedException('Invalid authorized party');

    if (!tenant.clerkOrganizationId || session.orgId !== tenant.clerkOrganizationId) {
      throw new ForbiddenException('Session does not belong to this tenant');
    }

    const db   = this.tenantPrisma.forSchema(tenant.schemaName);
    const user = await db.user.findUnique({ where: { clerkId: session.clerkUserId } })
      ?? await this.linkInvitedUser(db, session.clerkUserId);
    if (!user || !user.isActive) {
      throw new ForbiddenException('User is not active in this tenant');
    }

    request.context = { tenant, user, db };
    return true;
  }

  /**
   * Persona invitada que entra por primera vez: ya es miembro de la organización (lo comprobó la
   * sesión), así que se liga el registro pendiente con el mismo correo, ya verificado en Clerk.
   */
  private async linkInvitedUser(db: PrismaClient, clerkUserId: string): Promise<User | null> {
    let emails: string[];
    try {
      emails = await this.clerk.verifiedEmails(clerkUserId);
    } catch (error) {
      this.logger.warn(`Could not read Clerk user ${clerkUserId}: ${error instanceof Error ? error.message : String(error)}`);
      return null;
    }
    if (emails.length === 0) return null;

    const pending = await db.user.findFirst({ where: { clerkId: null, isActive: true, email: { in: emails } } });
    if (!pending) return null;
    // Condición sobre clerkId: si dos requests llegan a la vez, solo uno liga
    await db.user.updateMany({
      where: { id: pending.id, clerkId: null },
      data:  { clerkId: clerkUserId, clerkInvitationId: null },
    });
    return db.user.findUnique({ where: { clerkId: clerkUserId } });
  }

  private hasFlag(context: ExecutionContext, key: string): boolean {
    return this.reflector.getAllAndOverride<boolean>(key, [
      context.getHandler(),
      context.getClass(),
    ]) === true;
  }

  private async resolveTenant(request: RequestWithContext): Promise<Tenant> {
    const slug = resolveTenantSlug(
      request.headers[TENANT_SLUG_HEADER],
      request.headers.host as string | undefined,
      this.config.tenantBaseDomain,
    );
    if (!slug) throw new NotFoundException('Tenant not specified');

    const tenant = await this.tenantDirectory.findBySlug(slug);
    // Mismo mensaje para inexistente y bloqueado: no revelar qué clínicas existen
    if (!tenant) throw new NotFoundException('Tenant not found');
    // `CANCELLED` (suscripción terminada) sí entra: conserva sus expedientes en solo lectura (ReadOnlyGuard)
    if (tenant.status === 'SUSPENDED') {
      throw new ForbiddenException('Tenant is not active');
    }
    return tenant;
  }

  private async verifySession(request: RequestWithContext) {
    const header = request.headers.authorization;
    const value  = Array.isArray(header) ? header[0] : header;
    const token  = value?.startsWith('Bearer ') ? value.slice('Bearer '.length).trim() : null;
    if (!token) throw new UnauthorizedException();

    const session = await this.tokenVerifier.verify(token);
    if (!session) throw new UnauthorizedException();
    return session;
  }
}
