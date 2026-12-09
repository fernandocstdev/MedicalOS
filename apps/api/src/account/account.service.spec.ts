import { BadGatewayException, BadRequestException, ConflictException, ForbiddenException } from '@nestjs/common';
import type { PublicPrismaClient } from '@medicalos/db';
import { RATE_LIMIT_DEFAULTS, type ApiConfig } from '../config/api-config';
import type { ClerkOrganizations } from '../clerk/clerk-organizations';
import type { TenantDirectoryService } from '../tenancy/tenant-directory.service';
import type { TenantPrismaService } from '../tenancy/tenant-prisma.service';
import { AccountService } from './account.service';

const migrate = jest.fn().mockResolvedValue(undefined);
jest.mock('@medicalos/db', () => ({
  ...jest.requireActual('@medicalos/db'),
  migrateTenantSchemaAsync: (...args: unknown[]) => migrate(...args),
}));

const baseConfig: ApiConfig = {
  clerkSecretKey:    'sk_test',
  appUrl:            'http://localhost:3000',
  authorizedParties: ['http://localhost:3000'],
  tenantDatabaseUrl: 'postgresql://u:p@localhost/db?schema=tenant_template',
  tenantBaseDomain:  'localhost',
  rateLimit:         RATE_LIMIT_DEFAULTS,
};

const input = { clinicName: 'Clínica Sonrisa', slug: 'sonrisa', firstName: 'Ana', lastName: 'Ruiz' };
const NOW   = new Date('2026-12-08T12:00:00Z');

function setup(options: { config?: Partial<ApiConfig>; owned?: number; email?: string | null; createError?: unknown; orgError?: Error } = {}) {
  const publicDb = {
    tenant: {
      count:      jest.fn().mockResolvedValue(options.owned ?? 0),
      findUnique: jest.fn().mockResolvedValue(null),
      findMany:   jest.fn().mockResolvedValue([{ name: 'Clínica Sonrisa', slug: 'sonrisa' }]),
      create:     options.createError
        ? jest.fn().mockRejectedValue(options.createError)
        : jest.fn(({ data }) => Promise.resolve({ id: 't1', ...data })),
      update:     jest.fn().mockResolvedValue({}),
      delete:     jest.fn().mockResolvedValue({}),
    },
    $executeRawUnsafe: jest.fn().mockResolvedValue(0),
  };
  const clerk = {
    userProfile:        jest.fn().mockResolvedValue({ firstName: 'Ana', lastName: 'Ruiz', email: options.email === undefined ? 'ana@example.com' : options.email }),
    createOrganization: options.orgError ? jest.fn().mockRejectedValue(options.orgError) : jest.fn().mockResolvedValue('org_new'),
    deleteOrganization: jest.fn().mockResolvedValue(undefined),
    organizationIdsOf:  jest.fn().mockResolvedValue(['org_new']),
  };
  const db = {
    user:     { create: jest.fn().mockResolvedValue({ id: 'u1' }) },
    auditLog: { create: jest.fn().mockResolvedValue({}) },
  };
  const tenantPrisma = { forSchema: jest.fn().mockReturnValue(db) };
  const directory    = { invalidate: jest.fn() };
  const service = new AccountService(
    clerk as unknown as ClerkOrganizations,
    tenantPrisma as unknown as TenantPrismaService,
    directory as unknown as TenantDirectoryService,
    { ...baseConfig, ...options.config },
    publicDb as unknown as PublicPrismaClient,
  );
  return { service, publicDb, clerk, db, tenantPrisma, directory };
}

beforeEach(() => migrate.mockReset().mockResolvedValue(undefined));

describe('AccountService.createClinic', () => {
  it('da de alta la clínica en prueba, su organización, su schema y a la persona como administradora', async () => {
    const { service, publicDb, clerk, db, tenantPrisma, directory } = setup();
    await expect(service.createClinic('user_1', input, NOW)).resolves.toEqual({
      name: 'Clínica Sonrisa', slug: 'sonrisa', url: 'http://sonrisa.localhost:3000/', organizationId: 'org_new',
    });
    expect(publicDb.tenant.create).toHaveBeenCalledWith({ data: expect.objectContaining({
      slug: 'sonrisa', schemaName: 'tenant_sonrisa', status: 'TRIALING', plan: 'STARTER',
      trialEndsAt: new Date('2026-12-22T12:00:00Z'), createdByClerkUserId: 'user_1',
    }) });
    expect(clerk.createOrganization).toHaveBeenCalledWith('Clínica Sonrisa', 'user_1');
    expect(publicDb.tenant.update).toHaveBeenCalledWith({ where: { id: 't1' }, data: { clerkOrganizationId: 'org_new' } });
    expect(publicDb.$executeRawUnsafe).toHaveBeenCalledWith('CREATE SCHEMA IF NOT EXISTS "tenant_sonrisa"');
    expect(migrate).toHaveBeenCalledWith(baseConfig.tenantDatabaseUrl, 'tenant_sonrisa');
    expect(tenantPrisma.forSchema).toHaveBeenCalledWith('tenant_sonrisa');
    expect(db.user.create).toHaveBeenCalledWith({ data: {
      clerkId: 'user_1', email: 'ana@example.com', firstName: 'Ana', lastName: 'Ruiz', role: 'CLINIC_ADMIN',
    } });
    expect(db.auditLog.create).toHaveBeenCalledWith({ data: expect.objectContaining({ userId: 'u1', action: 'clinic.create', entityId: 't1' }) });
    expect(directory.invalidate).toHaveBeenCalledWith('sonrisa');
  });

  it('responde SLUG_TAKEN si el subdominio ya está ocupado, sin crear nada más', async () => {
    const { service, clerk } = setup({ createError: Object.assign(new Error('unique'), { code: 'P2002' }) });
    const error = await service.createClinic('user_1', input, NOW).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ConflictException);
    expect((error as ConflictException).getResponse()).toMatchObject({ code: 'SLUG_TAKEN' });
    expect(clerk.createOrganization).not.toHaveBeenCalled();
  });

  it('rechaza un subdominio reservado', async () => {
    const { service, publicDb } = setup();
    await expect(service.createClinic('user_1', { ...input, slug: 'admin' }, NOW)).rejects.toBeInstanceOf(BadRequestException);
    expect(publicDb.tenant.create).not.toHaveBeenCalled();
  });

  it('exige el código de acceso cuando está configurado', async () => {
    const { service, publicDb } = setup({ config: { signupAccessCode: 'piloto-2026' } });
    await expect(service.createClinic('user_1', input, NOW)).rejects.toBeInstanceOf(BadRequestException);
    await expect(service.createClinic('user_1', { ...input, accessCode: 'otro' }, NOW)).rejects.toBeInstanceOf(BadRequestException);
    expect(publicDb.tenant.create).not.toHaveBeenCalled();
    await expect(service.createClinic('user_1', { ...input, accessCode: 'piloto-2026' }, NOW)).resolves.toMatchObject({ slug: 'sonrisa' });
  });

  it('limita cuántas clínicas registra una cuenta', async () => {
    const { service } = setup({ owned: 3 });
    await expect(service.createClinic('user_1', input, NOW)).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('pide verificar el correo antes de registrar', async () => {
    const { service } = setup({ email: null });
    const error = await service.createClinic('user_1', input, NOW).catch((e: unknown) => e);
    expect((error as ConflictException).getResponse()).toMatchObject({ code: 'EMAIL_NOT_VERIFIED' });
  });

  it('si fallan las migraciones, borra el schema, la organización y la fila', async () => {
    const { service, publicDb, clerk } = setup();
    migrate.mockRejectedValue(new Error('migrate failed'));
    await expect(service.createClinic('user_1', input, NOW)).rejects.toBeInstanceOf(BadGatewayException);
    expect(publicDb.$executeRawUnsafe).toHaveBeenLastCalledWith('DROP SCHEMA IF EXISTS "tenant_sonrisa" CASCADE');
    expect(clerk.deleteOrganization).toHaveBeenCalledWith('org_new');
    expect(publicDb.tenant.delete).toHaveBeenCalledWith({ where: { id: 't1' } });
  });

  it('si falla Clerk, libera el subdominio aunque no haya schema ni organización', async () => {
    const { service, publicDb, clerk } = setup({ orgError: new Error('clerk down') });
    await expect(service.createClinic('user_1', input, NOW)).rejects.toBeInstanceOf(BadGatewayException);
    expect(publicDb.$executeRawUnsafe).not.toHaveBeenCalled();
    expect(clerk.deleteOrganization).not.toHaveBeenCalled();
    expect(publicDb.tenant.delete).toHaveBeenCalledWith({ where: { id: 't1' } });
  });
});

describe('AccountService (consultas)', () => {
  it('informa si el subdominio está libre, ocupado o reservado', async () => {
    const { service, publicDb } = setup();
    await expect(service.slugAvailability('sonrisa')).resolves.toEqual({ slug: 'sonrisa', available: true });
    publicDb.tenant.findUnique.mockResolvedValue({ id: 't1' });
    await expect(service.slugAvailability('sonrisa')).resolves.toEqual({ slug: 'sonrisa', available: false, reason: 'TAKEN' });
    await expect(service.slugAvailability('www')).resolves.toEqual({ slug: 'www', available: false, reason: 'RESERVED' });
  });

  it('lista solo las clínicas vigentes de las organizaciones de la persona, con su portal', async () => {
    const { service, publicDb } = setup();
    await expect(service.clinics('user_1')).resolves.toEqual([{ name: 'Clínica Sonrisa', slug: 'sonrisa', url: 'http://sonrisa.localhost:3000/' }]);
    expect(publicDb.tenant.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { clerkOrganizationId: { in: ['org_new'] }, status: { notIn: ['SUSPENDED', 'CANCELLED'] } },
    }));
  });

  it('dice si hace falta código de acceso', () => {
    expect(setup().service.signupConfig()).toEqual({ accessCodeRequired: false, trialDays: 14 });
    expect(setup({ config: { signupAccessCode: 'x' } }).service.signupConfig().accessCodeRequired).toBe(true);
  });
});
