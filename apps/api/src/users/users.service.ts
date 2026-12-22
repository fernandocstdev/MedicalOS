import { BadGatewayException, BadRequestException, ConflictException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, type PrismaClient, type Tenant, type User, type UserRole } from '@medicalos/db';
import { hasRole, PROVIDER_ELIGIBLE_ROLES, type PlanType } from '@medicalos/types';
import type { InviteUserInput, UpdateUserInput } from '@medicalos/validations';
import { ClerkInvitationError, ClerkOrganizations } from '../clerk/clerk-organizations';
import { assertRoomForDoctor } from '../common/plan-limits';
import { tenantPortalUrl } from '../common/portal-url';
import { API_CONFIG, type ApiConfig } from '../config/api-config';

/** Activo (ya entró), invitado (aún no acepta) o desactivado. */
export type StaffStatus = 'ACTIVE' | 'INVITED' | 'INACTIVE';

export interface StaffUserDto {
  id:         string;
  firstName:  string;
  lastName:   string;
  email:      string;
  role:       UserRole;
  isActive:   boolean;
  status:     StaffStatus;
  invitedAt:  string | null;
  /** Perfil de médico, si lo tiene */
  providerId: string | null;
}

/**
 * Conflictos al administrar el personal:
 * - EMAIL_TAKEN: ya hay una persona con ese correo en la clínica
 * - ALREADY_MEMBER / INVITATION_PENDING: Clerk ya lo tiene en la organización o invitado
 * - SELF_CHANGE: nadie puede cambiar su propio rol ni desactivarse
 * - LAST_ADMIN: la clínica se quedaría sin administradores activos
 * - HAS_PROVIDER_PROFILE: tiene perfil de médico y el cambio no es compatible
 * - NOT_PENDING / PENDING_INVITATION: la acción no aplica a ese estado de la invitación
 */
export type UserConflictCode =
  | 'EMAIL_TAKEN' | 'ALREADY_MEMBER' | 'INVITATION_PENDING' | 'SELF_CHANGE' | 'LAST_ADMIN'
  | 'HAS_PROVIDER_PROFILE' | 'NOT_PENDING' | 'PENDING_INVITATION';

const conflict = (code: UserConflictCode, message: string) => new ConflictException({ code, message });

const WITH_PROVIDER = { provider: { select: { id: true } } } satisfies Prisma.UserInclude;
type UserWithProvider = Prisma.UserGetPayload<{ include: typeof WITH_PROVIDER }>;

/** Página del portal de la clínica que recibe al invitado: `http://localhost:3000` → `http://demo.localhost:3000/invitacion`. */
export const invitationUrl = (appUrl: string, slug: string) => tenantPortalUrl(appUrl, slug, '/invitacion');

@Injectable()
export class UsersService {
  constructor(
    private readonly clerk: ClerkOrganizations,
    @Inject(API_CONFIG) private readonly config: ApiConfig,
  ) {}

  /** Todo el personal: activos e invitados primero, luego desactivados; por apellido. */
  async list(db: PrismaClient): Promise<StaffUserDto[]> {
    const users = await db.user.findMany({
      include: WITH_PROVIDER,
      orderBy: [{ isActive: 'desc' }, { lastName: 'asc' }, { firstName: 'asc' }],
    });
    return users.map(toDto);
  }

  async get(db: PrismaClient, id: string): Promise<StaffUserDto> {
    return toDto(await this.find(db, id));
  }

  async invite(db: PrismaClient, tenant: Tenant, input: InviteUserInput, now = new Date()): Promise<StaffUserDto> {
    const organizationId = this.organizationOf(tenant);
    if (await db.user.findUnique({ where: { email: input.email }, select: { id: true } })) {
      throw conflict('EMAIL_TAKEN', 'There is already a user with this email');
    }

    const invitationId = await this.sendInvitation(tenant, organizationId, input.email);
    try {
      const user = await db.user.create({
        data:    { ...input, clerkInvitationId: invitationId, invitedAt: now },
        include: WITH_PROVIDER,
      });
      return toDto(user);
    } catch (error) {
      // Si no se pudo guardar (p. ej. otra persona invitó el mismo correo a la vez), no dejar la invitación viva
      await this.clerk.revokeInvitation(organizationId, invitationId);
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw conflict('EMAIL_TAKEN', 'There is already a user with this email');
      }
      throw error;
    }
  }

  /** Manda una invitación nueva (la anterior se revoca). Solo para invitaciones pendientes. */
  async resendInvitation(db: PrismaClient, tenant: Tenant, id: string, now = new Date()): Promise<StaffUserDto> {
    const user = await this.find(db, id);
    if (user.clerkId || !user.isActive) throw conflict('NOT_PENDING', 'The user has no pending invitation');
    const organizationId = this.organizationOf(tenant);

    if (user.clerkInvitationId) await this.clerk.revokeInvitation(organizationId, user.clerkInvitationId);
    const invitationId = await this.sendInvitation(tenant, organizationId, user.email);
    const updated = await db.user.update({
      where:   { id },
      data:    { clerkInvitationId: invitationId, invitedAt: now },
      include: WITH_PROVIDER,
    });
    return toDto(updated);
  }

  /** Cancela una invitación pendiente: la revoca en Clerk y borra a la persona (nunca entró). */
  async cancelInvitation(db: PrismaClient, tenant: Tenant, id: string): Promise<void> {
    const user = await this.find(db, id);
    if (user.clerkId) throw conflict('NOT_PENDING', 'The user already accepted the invitation; deactivate instead');
    if (user.provider) throw conflict('HAS_PROVIDER_PROFILE', 'The user has a provider profile');

    if (user.clerkInvitationId) await this.clerk.revokeInvitation(this.organizationOf(tenant), user.clerkInvitationId);
    await db.user.delete({ where: { id } });
  }

  async update(db: PrismaClient, plan: PlanType, actor: User, id: string, input: UpdateUserInput): Promise<StaffUserDto> {
    const user = await this.find(db, id);
    const changesRole = input.role !== undefined && input.role !== user.role;
    const deactivates = input.isActive === false && user.isActive;

    if (input.isActive !== undefined && !user.clerkId) {
      throw conflict('PENDING_INVITATION', 'Pending invitations are cancelled, not deactivated');
    }
    if (user.id === actor.id && (changesRole || deactivates)) {
      throw conflict('SELF_CHANGE', 'You cannot change your own role or deactivate yourself');
    }
    if (user.role === 'CLINIC_ADMIN' && user.isActive && user.clerkId && (changesRole || deactivates)) {
      const otherAdmins = await db.user.count({
        where: { id: { not: id }, role: 'CLINIC_ADMIN', isActive: true, clerkId: { not: null } },
      });
      if (otherAdmins === 0) throw conflict('LAST_ADMIN', 'The clinic needs at least one active administrator');
    }
    if (changesRole && user.provider && !hasRole(input.role!, PROVIDER_ELIGIBLE_ROLES)) {
      throw conflict('HAS_PROVIDER_PROFILE', 'The user has a provider profile; that role cannot give consultations');
    }

    // Al reactivar a un médico vuelve a ocupar un lugar del plan
    if (input.isActive && !user.isActive && user.provider) await assertRoomForDoctor(db, plan);

    const updated = await db.user.update({ where: { id }, data: input, include: WITH_PROVIDER });
    return toDto(updated);
  }

  private async find(db: PrismaClient, id: string): Promise<UserWithProvider> {
    const user = await db.user.findUnique({ where: { id }, include: WITH_PROVIDER });
    if (!user) throw new NotFoundException('User not found');
    return user;
  }

  private organizationOf(tenant: Tenant): string {
    if (!tenant.clerkOrganizationId) throw new ConflictException('The clinic has no Clerk organization');
    return tenant.clerkOrganizationId;
  }

  private async sendInvitation(tenant: Tenant, organizationId: string, emailAddress: string): Promise<string> {
    try {
      return await this.clerk.invite({ organizationId, emailAddress, redirectUrl: invitationUrl(this.config.appUrl, tenant.slug) });
    } catch (error) {
      if (!(error instanceof ClerkInvitationError)) throw error;
      switch (error.reason) {
        case 'ALREADY_MEMBER':     throw conflict('ALREADY_MEMBER', error.message);
        case 'INVITATION_PENDING': throw conflict('INVITATION_PENDING', error.message);
        case 'REJECTED':
          throw new BadRequestException({ message: 'Invalid email', errors: [{ path: 'email', message: error.message }] });
        default:                   throw new BadGatewayException('Could not send the invitation; try again');
      }
    }
  }
}

function toDto({ provider, ...user }: UserWithProvider): StaffUserDto {
  return {
    id:         user.id,
    firstName:  user.firstName,
    lastName:   user.lastName,
    email:      user.email,
    role:       user.role,
    isActive:   user.isActive,
    status:     !user.isActive ? 'INACTIVE' : user.clerkId ? 'ACTIVE' : 'INVITED',
    invitedAt:  user.invitedAt?.toISOString() ?? null,
    providerId: provider?.id ?? null,
  };
}
