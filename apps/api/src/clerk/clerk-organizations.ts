import { Inject, Injectable, Logger } from '@nestjs/common';
import { createClerkClient, type ClerkClient } from '@clerk/backend';
import { isClerkAPIResponseError } from '@clerk/backend/errors';
import { API_CONFIG, type ApiConfig } from '../config/api-config';

/** Lo que se usa de un error de la API de Clerk (el type guard del SDK no estrecha el tipo). */
interface ClerkApiError {
  status:  number;
  message: string;
  errors:  { code: string; message: string; longMessage?: string }[];
}

const clerkApiError = (error: unknown): ClerkApiError | null =>
  isClerkAPIResponseError(error) ? (error as unknown as ClerkApiError) : null;

/**
 * Error de Clerk al invitar:
 * - ALREADY_MEMBER: el correo ya es miembro de la organización
 * - INVITATION_PENDING: ya tiene una invitación pendiente a la organización
 * - REJECTED: Clerk rechazó el correo (dominio bloqueado, formato…)
 * - UNAVAILABLE: Clerk no respondió o falló
 */
export class ClerkInvitationError extends Error {
  constructor(readonly reason: 'ALREADY_MEMBER' | 'INVITATION_PENDING' | 'REJECTED' | 'UNAVAILABLE', message: string) {
    super(message);
  }
}

export interface InviteParams {
  organizationId: string;
  emailAddress:   string;
  /** Página del portal de la clínica a la que llega la persona desde el correo */
  redirectUrl:    string;
}

/** Datos de una cuenta de Clerk para darla de alta en una clínica. */
export interface ClerkUserProfile {
  firstName: string | null;
  lastName:  string | null;
  /** Correo principal en minúsculas, solo si está verificado */
  email:     string | null;
}

/** Abstracción sobre la API de organizaciones de Clerk para poder sustituirla en pruebas. */
export abstract class ClerkOrganizations {
  abstract userProfile(clerkUserId: string): Promise<ClerkUserProfile>;
  /** Crea la organización de una clínica nueva; `createdBy` queda como su administrador en Clerk. */
  abstract createOrganization(name: string, createdBy: string): Promise<string>;
  abstract deleteOrganization(organizationId: string): Promise<void>;
  /** Organizaciones a las que pertenece una cuenta. */
  abstract organizationIdsOf(clerkUserId: string): Promise<string[]>;
  /** Manda la invitación y devuelve su id. Lanza `ClerkInvitationError`. */
  abstract invite(params: InviteParams): Promise<string>;
  /** Revoca una invitación; si ya no estaba pendiente no hace nada. */
  abstract revokeInvitation(organizationId: string, invitationId: string): Promise<void>;
  /** Correos verificados de una cuenta, en minúsculas. */
  abstract verifiedEmails(clerkUserId: string): Promise<string[]>;
}

@Injectable()
export class ClerkBackendOrganizations extends ClerkOrganizations {
  private readonly logger = new Logger(ClerkBackendOrganizations.name);
  private readonly clerk: ClerkClient;

  constructor(@Inject(API_CONFIG) config: ApiConfig) {
    super();
    this.clerk = createClerkClient({ secretKey: config.clerkSecretKey });
  }

  async invite({ organizationId, emailAddress, redirectUrl }: InviteParams): Promise<string> {
    try {
      const invitation = await this.clerk.organizations.createOrganizationInvitation({
        organizationId, emailAddress, redirectUrl, role: 'org:member',
      });
      return invitation.id;
    } catch (error) {
      throw this.toInvitationError(error);
    }
  }

  async revokeInvitation(organizationId: string, invitationId: string): Promise<void> {
    try {
      await this.clerk.organizations.revokeOrganizationInvitation({ organizationId, invitationId });
    } catch (error) {
      // Ya aceptada, revocada o vencida: no hay nada que revocar
      if ((clerkApiError(error)?.status ?? 500) < 500) return;
      throw error;
    }
  }

  async userProfile(clerkUserId: string): Promise<ClerkUserProfile> {
    const user    = await this.clerk.users.getUser(clerkUserId);
    const primary = user.emailAddresses.find((email) => email.id === user.primaryEmailAddressId);
    return {
      firstName: user.firstName,
      lastName:  user.lastName,
      email:     primary?.verification?.status === 'verified' ? primary.emailAddress.toLowerCase() : null,
    };
  }

  async createOrganization(name: string, createdBy: string): Promise<string> {
    const organization = await this.clerk.organizations.createOrganization({ name, createdBy });
    return organization.id;
  }

  async deleteOrganization(organizationId: string): Promise<void> {
    await this.clerk.organizations.deleteOrganization(organizationId);
  }

  async organizationIdsOf(clerkUserId: string): Promise<string[]> {
    const memberships = await this.clerk.users.getOrganizationMembershipList({ userId: clerkUserId, limit: 100 });
    return memberships.data.map((membership) => membership.organization.id);
  }

  async verifiedEmails(clerkUserId: string): Promise<string[]> {
    const user = await this.clerk.users.getUser(clerkUserId);
    return user.emailAddresses
      .filter((email) => email.verification?.status === 'verified')
      .map((email) => email.emailAddress.toLowerCase());
  }

  private toInvitationError(error: unknown): ClerkInvitationError {
    const apiError = clerkApiError(error);
    if (apiError && apiError.status < 500) {
      const codes = apiError.errors.map((item) => item.code);
      if (codes.some((code) => code.includes('already_a_member'))) {
        return new ClerkInvitationError('ALREADY_MEMBER', 'Already a member of the organization');
      }
      if (codes.some((code) => code.includes('duplicate'))) {
        return new ClerkInvitationError('INVITATION_PENDING', 'There is already a pending invitation for this email');
      }
      return new ClerkInvitationError('REJECTED', apiError.errors[0]?.longMessage ?? apiError.message);
    }
    this.logger.error(`Clerk invitation failed: ${error instanceof Error ? error.message : String(error)}`);
    return new ClerkInvitationError('UNAVAILABLE', 'Clerk is unavailable');
  }
}
