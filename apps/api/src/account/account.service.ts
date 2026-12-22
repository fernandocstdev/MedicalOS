import { timingSafeEqual } from 'node:crypto';
import {
  BadGatewayException, BadRequestException, ConflictException, ForbiddenException, Inject, Injectable, Logger,
} from '@nestjs/common';
import {
  createSchemaSql, dropSchemaSql, migrateTenantSchemaAsync, tenantSchemaNameFor, type PublicPrismaClient,
} from '@medicalos/db';
import { isAssignableTenantSlug, MAX_CLINICS_PER_ACCOUNT, TRIAL_DAYS, TRIAL_PLAN } from '@medicalos/types';
import type { SignupClinicInput } from '@medicalos/validations';
import { ClerkOrganizations } from '../clerk/clerk-organizations';
import { tenantPortalUrl } from '../common/portal-url';
import { API_CONFIG, type ApiConfig } from '../config/api-config';
import { TenantDirectoryService } from '../tenancy/tenant-directory.service';
import { TenantPrismaService } from '../tenancy/tenant-prisma.service';

export interface SignupConfigDto {
  accessCodeRequired: boolean;
  trialDays:          number;
}

export type SlugUnavailableReason = 'RESERVED' | 'TAKEN';

export interface SlugAvailabilityDto {
  slug:      string;
  available: boolean;
  reason?:   SlugUnavailableReason;
}

export interface AccountClinicDto {
  name: string;
  slug: string;
  /** Portal de la clínica (su subdominio) */
  url:  string;
}

export interface CreatedClinicDto extends AccountClinicDto {
  /** Organización de Clerk, para activarla en la sesión antes de ir al portal */
  organizationId: string;
}

/** Pasos del alta, para deshacer lo que se alcanzó a crear si algo falla. */
interface Created {
  tenantId?:       string;
  organizationId?: string;
  schemaName?:     string;
}

const DAY_MS = 24 * 60 * 60 * 1000;

/** Cliente del schema `public`; se provee en AccountModule para poder sustituirlo en pruebas. */
export const PUBLIC_PRISMA = Symbol('PUBLIC_PRISMA');

/** P2002 del cliente de `public` (su clase de error no es la del cliente del dominio). */
const isUniqueViolation = (error: unknown) => (error as { code?: string } | null)?.code === 'P2002';

const conflict = (code: string, message: string) => new ConflictException({ code, message });
const fieldError = (path: string, message: string) => new BadRequestException({ message, errors: [{ path, message }] });

/**
 * La cuenta fuera de una clínica (portal raíz): registrar una clínica nueva por autoservicio y
 * listar las clínicas a las que pertenece la persona. Ver docs/arquitectura/registro-de-clinicas.md.
 */
@Injectable()
export class AccountService {
  private readonly logger = new Logger(AccountService.name);

  constructor(
    private readonly clerk:           ClerkOrganizations,
    private readonly tenantPrisma:    TenantPrismaService,
    private readonly tenantDirectory: TenantDirectoryService,
    @Inject(API_CONFIG) private readonly config: ApiConfig,
    @Inject(PUBLIC_PRISMA) private readonly publicDb: PublicPrismaClient,
  ) {}

  signupConfig(): SignupConfigDto {
    return { accessCodeRequired: Boolean(this.config.signupAccessCode), trialDays: TRIAL_DAYS };
  }

  async slugAvailability(slug: string): Promise<SlugAvailabilityDto> {
    if (!isAssignableTenantSlug(slug)) return { slug, available: false, reason: 'RESERVED' };
    const taken = await this.publicDb.tenant.findUnique({ where: { slug }, select: { id: true } });
    return taken ? { slug, available: false, reason: 'TAKEN' } : { slug, available: true };
  }

  /** Clínicas activas de la persona: sus organizaciones de Clerk que corresponden a una clínica. */
  async clinics(clerkUserId: string): Promise<AccountClinicDto[]> {
    const organizationIds = await this.clerk.organizationIdsOf(clerkUserId);
    if (organizationIds.length === 0) return [];
    const tenants = await this.publicDb.tenant.findMany({
      where:   { clerkOrganizationId: { in: organizationIds }, status: { not: 'SUSPENDED' } },
      select:  { name: true, slug: true },
      orderBy: { name: 'asc' },
    });
    return tenants.map((tenant) => ({ ...tenant, url: tenantPortalUrl(this.config.appUrl, tenant.slug) }));
  }

  /**
   * Registra una clínica: la fila en `public.tenants` (que aparta el subdominio), su organización de
   * Clerk, su schema con las migraciones y a la persona como administradora. Si un paso falla, deshace
   * los anteriores. Queda en prueba (`TRIALING`) con los límites de `TRIAL_PLAN`.
   */
  async createClinic(clerkUserId: string, input: SignupClinicInput, now = new Date()): Promise<CreatedClinicDto> {
    this.checkAccessCode(input.accessCode);
    if (!isAssignableTenantSlug(input.slug)) throw fieldError('slug', 'Ese subdominio está reservado; elige otro');

    const owned = await this.publicDb.tenant.count({ where: { createdByClerkUserId: clerkUserId } });
    if (owned >= MAX_CLINICS_PER_ACCOUNT) {
      throw new ForbiddenException({ code: 'CLINIC_LIMIT', message: `An account can register up to ${MAX_CLINICS_PER_ACCOUNT} clinics` });
    }

    const profile = await this.clerk.userProfile(clerkUserId);
    if (!profile.email) throw conflict('EMAIL_NOT_VERIFIED', 'Verify your email before registering a clinic');

    const schemaName = tenantSchemaNameFor(input.slug);
    const created: Created = {};
    try {
      // 1. La fila aparta el subdominio: si dos personas eligen el mismo a la vez, el índice único decide
      const tenant = await this.publicDb.tenant.create({
        data: {
          slug: input.slug, name: input.clinicName, schemaName, status: 'TRIALING', plan: TRIAL_PLAN,
          trialEndsAt: new Date(now.getTime() + TRIAL_DAYS * DAY_MS), createdByClerkUserId: clerkUserId,
        },
      }).catch((error: unknown) => {
        if (isUniqueViolation(error)) {
          throw conflict('SLUG_TAKEN', 'That subdomain is already taken');
        }
        throw error;
      });
      created.tenantId = tenant.id;

      // 2. Organización de Clerk (la persona queda como miembro)
      created.organizationId = await this.clerk.createOrganization(input.clinicName, clerkUserId);
      await this.publicDb.tenant.update({ where: { id: tenant.id }, data: { clerkOrganizationId: created.organizationId } });

      // 3. Schema con las migraciones del dominio
      await this.publicDb.$executeRawUnsafe(createSchemaSql(schemaName));
      created.schemaName = schemaName;
      await migrateTenantSchemaAsync(this.config.tenantDatabaseUrl, schemaName);

      // 4. La persona como administradora, y el alta en la bitácora de la clínica
      const db    = this.tenantPrisma.forSchema(schemaName);
      const admin = await db.user.create({
        data: { clerkId: clerkUserId, email: profile.email, firstName: input.firstName, lastName: input.lastName, role: 'CLINIC_ADMIN' },
      });
      await db.auditLog.create({
        data: { userId: admin.id, action: 'clinic.create', entityType: 'Tenant', entityId: tenant.id, changes: { slug: tenant.slug } },
      });

      this.tenantDirectory.invalidate(input.slug);
      this.logger.log(`Clinic "${input.slug}" registered by ${clerkUserId}`);
      return {
        name: tenant.name, slug: tenant.slug, url: tenantPortalUrl(this.config.appUrl, tenant.slug),
        organizationId: created.organizationId,
      };
    } catch (error) {
      await this.rollback(created);
      if (error instanceof ConflictException) throw error;
      this.logger.error(`Clinic signup "${input.slug}" failed: ${error instanceof Error ? error.message : String(error)}`);
      throw new BadGatewayException('Could not create the clinic; try again');
    }
  }

  private checkAccessCode(code: string | undefined): void {
    const expected = this.config.signupAccessCode;
    if (!expected) return;
    const given = Buffer.from(code ?? '');
    const valid = Buffer.from(expected);
    if (given.length !== valid.length || !timingSafeEqual(given, valid)) {
      throw fieldError('accessCode', 'Código de acceso incorrecto');
    }
  }

  /** Deshace en orden inverso; cada paso se intenta aunque otro falle, y se registra lo que quede. */
  private async rollback(created: Created): Promise<void> {
    const steps: [string, () => Promise<unknown>][] = [];
    if (created.schemaName) {
      const schemaName = created.schemaName;
      steps.push([`schema ${schemaName}`, () => this.publicDb.$executeRawUnsafe(dropSchemaSql(schemaName))]);
    }
    if (created.organizationId) {
      const organizationId = created.organizationId;
      steps.push([`organization ${organizationId}`, () => this.clerk.deleteOrganization(organizationId)]);
    }
    if (created.tenantId) {
      const tenantId = created.tenantId;
      steps.push([`tenant ${tenantId}`, () => this.publicDb.tenant.delete({ where: { id: tenantId } })]);
    }
    for (const [label, step] of steps) {
      await step().catch((error: unknown) =>
        this.logger.error(`Signup rollback could not remove ${label}: ${error instanceof Error ? error.message : String(error)}`));
    }
  }
}
