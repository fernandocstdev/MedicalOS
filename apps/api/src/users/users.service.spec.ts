import { BadGatewayException, BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { Prisma, type PrismaClient, type Tenant, type User } from '@medicalos/db';
import { PlanType } from '@medicalos/types';
import { ClerkInvitationError, type ClerkOrganizations } from '../clerk/clerk-organizations';
import { RATE_LIMIT_DEFAULTS, type ApiConfig } from '../config/api-config';
import { invitationUrl, UsersService } from './users.service';

const NOW    = new Date('2026-12-08T18:00:00Z');
const ID     = '11111111-1111-4111-8111-111111111111';
const ADMIN  = '22222222-2222-4222-8222-222222222222';
const tenant = { slug: 'demo', clerkOrganizationId: 'org_1' } as Tenant;
const config = { appUrl: 'http://localhost:3000', rateLimit: RATE_LIMIT_DEFAULTS } as ApiConfig;
const actor  = { id: ADMIN, role: 'CLINIC_ADMIN' } as User;

const row = (overrides: Record<string, unknown> = {}) => ({
  id: ID, clerkId: 'user_9', email: 'ana@clinica.mx', firstName: 'Ana', lastName: 'Ruiz', role: 'RECEPTIONIST',
  isActive: true, clerkInvitationId: null, invitedAt: null, provider: null, ...overrides,
});
const pendingRow = (overrides: Record<string, unknown> = {}) =>
  row({ clerkId: null, clerkInvitationId: 'inv_1', invitedAt: NOW, ...overrides });

function setup(current: ReturnType<typeof row> | null = row()) {
  const user = {
    findUnique: jest.fn().mockResolvedValue(current),
    findMany:   jest.fn().mockResolvedValue([]),
    create:     jest.fn().mockImplementation(({ data }) => Promise.resolve(row({ ...data, clerkId: null }))),
    update:     jest.fn().mockImplementation(({ data }) => Promise.resolve({ ...current, ...data })),
    delete:     jest.fn().mockResolvedValue({}),
    count:      jest.fn().mockResolvedValue(1),
  };
  const clerk = {
    invite:           jest.fn().mockResolvedValue('inv_new'),
    revokeInvitation: jest.fn().mockResolvedValue(undefined),
    verifiedEmails:   jest.fn(),
  };
  const service = new UsersService(clerk as unknown as ClerkOrganizations, config);
  return { db: { user } as unknown as PrismaClient, user, clerk, service };
}

async function expectConflict(promise: Promise<unknown>, code: string) {
  const error = await promise.catch((caught: unknown) => caught);
  expect(error).toBeInstanceOf(ConflictException);
  expect((error as ConflictException).getResponse()).toMatchObject({ code });
}

const invite = { email: 'luis@clinica.mx', firstName: 'Luis', lastName: 'Mora', role: 'NURSE' as const };

describe('invitationUrl', () => {
  it('usa el subdominio de la clínica', () => {
    expect(invitationUrl('http://localhost:3000', 'demo')).toBe('http://demo.localhost:3000/invitacion');
    expect(invitationUrl('https://medicalos.mx', 'clinicaabc')).toBe('https://clinicaabc.medicalos.mx/invitacion');
  });
});

describe('UsersService.list', () => {
  it('calcula el estado: activo, invitado o desactivado', async () => {
    const { db, user, service } = setup();
    user.findMany.mockResolvedValueOnce([
      row(), pendingRow({ id: 'b' }), row({ id: 'c', isActive: false }), row({ id: 'd', provider: { id: 'p1' } }),
    ]);
    const list = await service.list(db);
    expect(list.map((item) => item.status)).toEqual(['ACTIVE', 'INVITED', 'INACTIVE', 'ACTIVE']);
    expect(list[1].invitedAt).toBe(NOW.toISOString());
    expect(list[3].providerId).toBe('p1');
  });
});

describe('UsersService.invite', () => {
  it('manda la invitación de Clerk al portal de la clínica y guarda a la persona pendiente', async () => {
    const { db, user, clerk, service } = setup(null);
    const result = await service.invite(db, tenant, invite, NOW);
    expect(clerk.invite).toHaveBeenCalledWith({
      organizationId: 'org_1', emailAddress: 'luis@clinica.mx', redirectUrl: 'http://demo.localhost:3000/invitacion',
    });
    expect(user.create.mock.calls[0][0].data).toEqual({ ...invite, clerkInvitationId: 'inv_new', invitedAt: NOW });
    expect(result.status).toBe('INVITED');
  });

  it('409 si el correo ya está en la clínica, sin invitar', async () => {
    const { db, clerk, service } = setup(row());
    await expectConflict(service.invite(db, tenant, invite, NOW), 'EMAIL_TAKEN');
    expect(clerk.invite).not.toHaveBeenCalled();
  });

  it.each([
    ['ALREADY_MEMBER', ConflictException],
    ['INVITATION_PENDING', ConflictException],
    ['REJECTED', BadRequestException],
    ['UNAVAILABLE', BadGatewayException],
  ] as const)('traduce el error de Clerk %s', async (reason, type) => {
    const { db, user, clerk, service } = setup(null);
    clerk.invite.mockRejectedValueOnce(new ClerkInvitationError(reason, 'x'));
    await expect(service.invite(db, tenant, invite, NOW)).rejects.toBeInstanceOf(type);
    expect(user.create).not.toHaveBeenCalled();
  });

  it('si no se puede guardar, revoca la invitación que ya se mandó', async () => {
    const { db, user, clerk, service } = setup(null);
    user.create.mockRejectedValueOnce(new Prisma.PrismaClientKnownRequestError('dup', { code: 'P2002', clientVersion: 'x' }));
    await expectConflict(service.invite(db, tenant, invite, NOW), 'EMAIL_TAKEN');
    expect(clerk.revokeInvitation).toHaveBeenCalledWith('org_1', 'inv_new');
  });
});

describe('UsersService.update', () => {
  it('cambia el rol y los datos', async () => {
    const { db, user, service } = setup();
    await service.update(db, PlanType.STARTER, actor, ID, { role: 'NURSE', firstName: 'Ana María' });
    expect(user.update.mock.calls[0][0].data).toEqual({ role: 'NURSE', firstName: 'Ana María' });
  });

  it('404 si no existe', async () => {
    const { db, service } = setup(null);
    await expect(service.update(db, PlanType.STARTER, actor, ID, { role: 'NURSE' })).rejects.toBeInstanceOf(NotFoundException);
  });

  it('nadie cambia su propio rol ni se desactiva; sí puede editar su nombre', async () => {
    const self = row({ id: ADMIN, role: 'CLINIC_ADMIN' });
    const { db, service } = setup(self);
    await expectConflict(service.update(db, PlanType.STARTER, actor, ADMIN, { role: 'DOCTOR' }), 'SELF_CHANGE');
    await expectConflict(service.update(db, PlanType.STARTER, actor, ADMIN, { isActive: false }), 'SELF_CHANGE');
    await expect(service.update(db, PlanType.STARTER, actor, ADMIN, { firstName: 'Fer', role: 'CLINIC_ADMIN' })).resolves.toBeDefined();
  });

  it('la clínica no se queda sin administradores activos', async () => {
    const { db, user, service } = setup(row({ role: 'CLINIC_ADMIN' }));
    user.count.mockResolvedValue(0);
    await expectConflict(service.update(db, PlanType.STARTER, actor, ID, { isActive: false }), 'LAST_ADMIN');
    await expectConflict(service.update(db, PlanType.STARTER, actor, ID, { role: 'DOCTOR' }), 'LAST_ADMIN');
    expect(user.count.mock.calls[0][0].where).toEqual({ id: { not: ID }, role: 'CLINIC_ADMIN', isActive: true, clerkId: { not: null } });
  });

  it('con perfil de médico solo puede tener un rol que da consulta', async () => {
    const { db, service } = setup(row({ role: 'DOCTOR', provider: { id: 'p1' } }));
    await expectConflict(service.update(db, PlanType.STARTER, actor, ID, { role: 'RECEPTIONIST' }), 'HAS_PROVIDER_PROFILE');
    await expect(service.update(db, PlanType.STARTER, actor, ID, { role: 'CLINIC_ADMIN' })).resolves.toBeDefined();
  });

  it('desactiva y reactiva; las invitaciones pendientes se cancelan, no se desactivan', async () => {
    const { db, user, service } = setup();
    await expect(service.update(db, PlanType.STARTER, actor, ID, { isActive: false })).resolves.toMatchObject({ status: 'INACTIVE' });
    user.findUnique.mockResolvedValueOnce(row({ isActive: false }));
    await expect(service.update(db, PlanType.STARTER, actor, ID, { isActive: true })).resolves.toBeDefined();
    user.findUnique.mockResolvedValueOnce(pendingRow());
    await expectConflict(service.update(db, PlanType.STARTER, actor, ID, { isActive: false }), 'PENDING_INVITATION');
  });

  it('reactivar a un médico vuelve a ocupar un lugar del plan', async () => {
    const { db, service } = setup(row({ isActive: false, role: 'DOCTOR', provider: { id: 'p1' } }));
    const count = jest.fn().mockResolvedValue(1);
    Object.assign(db, { provider: { count } });
    await expect(service.update(db, PlanType.STARTER, actor, ID, { isActive: true })).rejects.toMatchObject({ response: { code: 'PLAN_LIMIT' } });
    await expect(service.update(db, PlanType.CLINICA, actor, ID, { isActive: true })).resolves.toMatchObject({ status: 'ACTIVE' });
  });
});

describe('UsersService: invitaciones pendientes', () => {
  it('reenviar revoca la anterior y guarda la nueva', async () => {
    const { db, user, clerk, service } = setup(pendingRow());
    await service.resendInvitation(db, tenant, ID, NOW);
    expect(clerk.revokeInvitation).toHaveBeenCalledWith('org_1', 'inv_1');
    expect(clerk.invite).toHaveBeenCalledWith(expect.objectContaining({ emailAddress: 'ana@clinica.mx' }));
    expect(user.update.mock.calls[0][0].data).toEqual({ clerkInvitationId: 'inv_new', invitedAt: NOW });
  });

  it('cancelar revoca y borra a la persona', async () => {
    const { db, user, clerk, service } = setup(pendingRow());
    await service.cancelInvitation(db, tenant, ID);
    expect(clerk.revokeInvitation).toHaveBeenCalledWith('org_1', 'inv_1');
    expect(user.delete).toHaveBeenCalledWith({ where: { id: ID } });
  });

  it('no aplica a quien ya aceptó, ni se cancela si ya tiene perfil de médico', async () => {
    const accepted = setup(row());
    await expectConflict(accepted.service.resendInvitation(accepted.db, tenant, ID, NOW), 'NOT_PENDING');
    await expectConflict(accepted.service.cancelInvitation(accepted.db, tenant, ID), 'NOT_PENDING');

    const withProvider = setup(pendingRow({ provider: { id: 'p1' } }));
    await expectConflict(withProvider.service.cancelInvitation(withProvider.db, tenant, ID), 'HAS_PROVIDER_PROFILE');
    expect(withProvider.user.delete).not.toHaveBeenCalled();
  });
});
