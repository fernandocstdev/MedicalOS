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

/** Por defecto Prisma abre `núcleos × 2 + 1` conexiones: en un servidor grande serían decenas para una tabla. */
const PUBLIC_CONNECTION_LIMIT = 3;

function publicDatabaseUrl(): string | undefined {
  const raw = process.env.DATABASE_URL;
  if (!raw || !URL.canParse(raw)) return undefined;
  const url = new URL(raw);
  if (!url.searchParams.has('connection_limit')) url.searchParams.set('connection_limit', String(PUBLIC_CONNECTION_LIMIT));
  return url.toString();
}

/** Cliente del schema `public` (registro de tenants). */
export const publicPrisma = globalForPrisma.publicPrisma
  ?? new PublicPrismaClient({ log: logLevels, datasourceUrl: publicDatabaseUrl() });

if (process.env.NODE_ENV !== 'production') {
  globalForPrisma.prisma       = prisma;
  globalForPrisma.publicPrisma = publicPrisma;
}

export * from '@prisma/client';
export * from './tenant-client';
export * from './provisioning';
export { PublicPrismaClient };
export type { Tenant, TenantStatus as DbTenantStatus, PlanType as DbPlanType } from '../generated/public-client';
