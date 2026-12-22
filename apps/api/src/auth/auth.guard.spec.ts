import { ForbiddenException, NotFoundException, UnauthorizedException, type ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { RATE_LIMIT_DEFAULTS, type ApiConfig } from '../config/api-config';
import type { TenantDirectoryService } from '../tenancy/tenant-directory.service';
import type { TenantPrismaService } from '../tenancy/tenant-prisma.service';
import { AuthGuard } from './auth.guard';
import { IS_SESSION_ONLY_KEY } from './public.decorator';
import type { SessionTokenVerifier, VerifiedSession } from './clerk-token.verifier';
import type { RequestWithContext } from './request-context';
import type { ClerkOrganizations } from '../clerk/clerk-organizations';

const config: ApiConfig = {
  clerkSecretKey:    'sk_test',
  appUrl:            'http://localhost:3000',
  authorizedParties: ['http://localhost:3000'],
  tenantDatabaseUrl: 'postgresql://u:p@localhost/db?schema=tenant_template',
  tenantBaseDomain:  'localhost',
  rateLimit:         RATE_LIMIT_DEFAULTS,
};

const activeTenant = {
  id: 't1', slug: 'clinicaa', schemaName: 'tenant_clinicaa', status: 'ACTIVE', clerkOrganizationId: 'org_a',
};
const activeUser = { id: 'u1', clerkId: 'user_1', isActive: true, role: 'DOCTOR' };
const defaultSession: VerifiedSession = {
  clerkUserId: 'user_1', orgId: 'org_a', authorizedParty: 'http://clinicaa.localhost:3000',
};

function setup(overrides: {
  isPublic?: boolean;
  /** Endpoint `@SessionOnly()` (cuenta, sin clínica) */
  sessionOnly?: boolean;
  session?:  Partial<VerifiedSession> | null;
  tenant?:   Record<string, unknown> | null;
  user?:     Record<string, unknown> | null;
  /** Correos verificados en Clerk (para ligar invitaciones) */
  emails?:   string[] | Error;
  pending?:  Record<string, unknown> | null;
} = {}) {
  const reflector       = {
    getAllAndOverride: jest.fn((key: string) => key === IS_SESSION_ONLY_KEY ? overrides.sessionOnly ?? false : overrides.isPublic ?? false),
  } as unknown as Reflector;
  const session         = 'session' in overrides
    ? overrides.session && { ...defaultSession, ...overrides.session }
    : defaultSession;
  const tokenVerifier   = { verify: jest.fn().mockResolvedValue(session) } as unknown as SessionTokenVerifier;
  const tenantDirectory = { findBySlug: jest.fn().mockResolvedValue('tenant' in overrides ? overrides.tenant : activeTenant) } as unknown as TenantDirectoryService;
  const db              = {
    user: {
      findUnique: jest.fn().mockResolvedValue('user' in overrides ? overrides.user : activeUser),
      findFirst:  jest.fn().mockResolvedValue(overrides.pending ?? null),
      updateMany: jest.fn().mockResolvedValue({ count: 1 }),
    },
  };
  const tenantPrisma    = { forSchema: jest.fn().mockReturnValue(db) } as unknown as TenantPrismaService;
  const verifiedEmails  = overrides.emails instanceof Error
    ? jest.fn().mockRejectedValue(overrides.emails)
    : jest.fn().mockResolvedValue(overrides.emails ?? []);
  const clerk           = { verifiedEmails } as unknown as ClerkOrganizations;

  const guard = new AuthGuard(reflector, tokenVerifier, tenantDirectory, tenantPrisma, clerk, config);
  return { guard, tenantPrisma, db, verifiedEmails };
}

function contextFor(headers: RequestWithContext['headers']): { ctx: ExecutionContext; request: RequestWithContext } {
  const request: RequestWithContext = { headers };
  const ctx = {
    getHandler:   () => undefined,
    getClass:     () => undefined,
    switchToHttp: () => ({ getRequest: () => request }),
  } as unknown as ExecutionContext;
  return { ctx, request };
}

const validHeaders = { host: 'localhost:3001', 'x-tenant-slug': 'clinicaa', authorization: 'Bearer tok' };

describe('AuthGuard', () => {
  it('deja pasar endpoints públicos sin validar nada', async () => {
    const { guard } = setup({ isPublic: true });
    await expect(guard.canActivate(contextFor({}).ctx)).resolves.toBe(true);
  });

  it('adjunta tenant, usuario y cliente del schema correcto', async () => {
    const { guard, tenantPrisma, db } = setup();
    const { ctx, request } = contextFor(validHeaders);

    await expect(guard.canActivate(ctx)).resolves.toBe(true);
    expect(tenantPrisma.forSchema).toHaveBeenCalledWith('tenant_clinicaa');
    expect(request.context).toEqual({ tenant: activeTenant, user: activeUser, db });
  });

  it('404 si no se puede determinar el tenant', async () => {
    const { guard } = setup();
    await expect(guard.canActivate(contextFor({ host: 'localhost:3001', authorization: 'Bearer tok' }).ctx))
      .rejects.toBeInstanceOf(NotFoundException);
  });

  it('404 si el tenant no existe', async () => {
    const { guard } = setup({ tenant: null });
    await expect(guard.canActivate(contextFor(validHeaders).ctx)).rejects.toBeInstanceOf(NotFoundException);
  });

  it('403 si el tenant está suspendido', async () => {
    const { guard } = setup({ tenant: { ...activeTenant, status: 'SUSPENDED' } });
    await expect(guard.canActivate(contextFor(validHeaders).ctx)).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('una suscripción terminada sí entra: queda en solo lectura, no bloqueada', async () => {
    const { guard } = setup({ tenant: { ...activeTenant, status: 'CANCELLED' } });
    await expect(guard.canActivate(contextFor(validHeaders).ctx)).resolves.toBe(true);
  });

  it('401 sin token o con token inválido', async () => {
    const { guard } = setup();
    await expect(guard.canActivate(contextFor({ ...validHeaders, authorization: undefined }).ctx))
      .rejects.toBeInstanceOf(UnauthorizedException);

    const invalid = setup({ session: null });
    await expect(invalid.guard.canActivate(contextFor(validHeaders).ctx)).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('acepta un azp de origen configurado o sin azp', async () => {
    for (const authorizedParty of ['http://localhost:3000', null]) {
      const { guard } = setup({ session: { authorizedParty } });
      await expect(guard.canActivate(contextFor(validHeaders).ctx)).resolves.toBe(true);
    }
  });

  it('401 si el token se emitió en el subdominio de otra clínica o en un origen ajeno', async () => {
    for (const authorizedParty of ['http://clinicab.localhost:3000', 'https://evil.com']) {
      const { guard, tenantPrisma } = setup({ session: { authorizedParty } });
      await expect(guard.canActivate(contextFor(validHeaders).ctx)).rejects.toBeInstanceOf(UnauthorizedException);
      expect(tenantPrisma.forSchema).not.toHaveBeenCalled();
    }
  });

  it('403 si la organización del token no es la del tenant (header falsificado)', async () => {
    const { guard, tenantPrisma } = setup({ session: { orgId: 'org_b' } });
    await expect(guard.canActivate(contextFor(validHeaders).ctx)).rejects.toBeInstanceOf(ForbiddenException);
    expect(tenantPrisma.forSchema).not.toHaveBeenCalled();
  });

  it('403 si el tenant no tiene organización de Clerk vinculada', async () => {
    const { guard } = setup({ tenant: { ...activeTenant, clerkOrganizationId: null }, session: { orgId: null } });
    await expect(guard.canActivate(contextFor(validHeaders).ctx)).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('403 si el usuario no existe o está inactivo en el tenant', async () => {
    const missing = setup({ user: null });
    await expect(missing.guard.canActivate(contextFor(validHeaders).ctx)).rejects.toBeInstanceOf(ForbiddenException);

    const inactive = setup({ user: { ...activeUser, isActive: false } });
    await expect(inactive.guard.canActivate(contextFor(validHeaders).ctx)).rejects.toBeInstanceOf(ForbiddenException);
  });

  describe('persona invitada que entra por primera vez', () => {
    const pending = { id: 'u2', clerkId: null, email: 'ana@clinica.mx', isActive: true, role: 'NURSE' };

    it('la liga a su cuenta por el correo verificado', async () => {
      const { guard, db, verifiedEmails } = setup({ user: null, emails: ['ana@clinica.mx'], pending });
      const linked = { ...pending, clerkId: 'user_1' };
      db.user.findUnique.mockResolvedValueOnce(null).mockResolvedValueOnce(linked);
      const { ctx, request } = contextFor(validHeaders);

      await expect(guard.canActivate(ctx)).resolves.toBe(true);
      expect(verifiedEmails).toHaveBeenCalledWith('user_1');
      expect(db.user.findFirst.mock.calls[0][0].where).toEqual({ clerkId: null, isActive: true, email: { in: ['ana@clinica.mx'] } });
      expect(db.user.updateMany).toHaveBeenCalledWith({
        where: { id: 'u2', clerkId: null },
        data:  { clerkId: 'user_1', clerkInvitationId: null },
      });
      expect(request.context?.user).toEqual(linked);
    });

    it('403 sin correo verificado que coincida, o si Clerk falla', async () => {
      const noMatch = setup({ user: null, emails: ['otro@x.mx'], pending: null });
      await expect(noMatch.guard.canActivate(contextFor(validHeaders).ctx)).rejects.toBeInstanceOf(ForbiddenException);
      expect(noMatch.db.user.updateMany).not.toHaveBeenCalled();

      const unverified = setup({ user: null, emails: [] });
      await expect(unverified.guard.canActivate(contextFor(validHeaders).ctx)).rejects.toBeInstanceOf(ForbiddenException);
      expect(unverified.db.user.findFirst).not.toHaveBeenCalled();

      const down = setup({ user: null, emails: new Error('timeout') });
      await expect(down.guard.canActivate(contextFor(validHeaders).ctx)).rejects.toBeInstanceOf(ForbiddenException);
    });

    it('no busca invitaciones si la persona ya está ligada', async () => {
      const { guard, verifiedEmails } = setup();
      await guard.canActivate(contextFor(validHeaders).ctx);
      expect(verifiedEmails).not.toHaveBeenCalled();
    });
  });

  describe('endpoints de la cuenta (@SessionOnly)', () => {
    const rootSession = { orgId: null, authorizedParty: 'http://localhost:3000' };

    it('adjunta la sesión sin exigir clínica ni organización', async () => {
      const { guard, tenantPrisma } = setup({ sessionOnly: true, session: rootSession });
      const { ctx, request } = contextFor({ host: 'localhost:3001', authorization: 'Bearer tok' });
      await expect(guard.canActivate(ctx)).resolves.toBe(true);
      expect(request.session).toEqual({ clerkUserId: 'user_1' });
      expect(request.context).toBeUndefined();
      expect(tenantPrisma.forSchema).not.toHaveBeenCalled();
    });

    it('rechaza un token emitido en el portal de una clínica', async () => {
      const { guard } = setup({ sessionOnly: true, session: { authorizedParty: 'http://clinicaa.localhost:3000' } });
      await expect(guard.canActivate(contextFor({ authorization: 'Bearer tok' }).ctx)).rejects.toBeInstanceOf(UnauthorizedException);
    });

    it('exige sesión', async () => {
      const { guard } = setup({ sessionOnly: true, session: null });
      await expect(guard.canActivate(contextFor({}).ctx)).rejects.toBeInstanceOf(UnauthorizedException);
    });
  });
});

