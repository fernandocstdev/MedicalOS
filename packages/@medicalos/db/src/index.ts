import { PrismaClient } from '@prisma/client';
import { PrismaClient as PublicPrismaClient } from '../generated/public-client';

const logLevels: ('query' | 'error' | 'warn')[] =
  process.env.NODE_ENV === 'development' ? ['query', 'error', 'warn'] : ['error'];

const globalForPrisma = globalThis as unknown as {
  prisma:       PrismaClient | undefined;
  publicPrisma: PublicPrismaClient | undefined;
};

/** Cliente del dominio (schema del tenant). La selección de schema por request llega con el middleware de tenant. */
export const prisma = globalForPrisma.prisma ?? new PrismaClient({ log: logLevels });

/** Cliente del schema `public` (registro de tenants). */
export const publicPrisma = globalForPrisma.publicPrisma ?? new PublicPrismaClient({ log: logLevels });

if (process.env.NODE_ENV !== 'production') {
  globalForPrisma.prisma       = prisma;
  globalForPrisma.publicPrisma = publicPrisma;
}

export * from '@prisma/client';
export * from './tenant-client';
export * from './provisioning';
export { PublicPrismaClient };
export type { Tenant, TenantStatus as DbTenantStatus, PlanType as DbPlanType } from '../generated/public-client';
