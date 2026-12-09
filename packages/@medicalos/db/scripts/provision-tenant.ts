/**
 * Da de alta una clínica: crea su schema, aplica las migraciones del dominio,
 * registra el tenant en `public.tenants` y crea su usuario administrador.
 *
 * Uso:
 *   pnpm db:tenant:provision --slug clinicaabc --name "Clínica ABC" \
 *     --org org_xxx --admin-clerk-id user_xxx --admin-email a@b.mx \
 *     --admin-first-name Ana --admin-last-name Pérez
 */
import { parseArgs } from 'node:util';
import { PrismaClient as TenantPrismaClient } from '@prisma/client';
import { PrismaClient as PublicPrismaClient } from '../generated/public-client';
import { createSchemaSql, tenantSchemaNameFor } from '../src/provisioning';
import { buildTenantDatabaseUrl } from '../src/tenant-client';
import { migrateTenantSchema } from './migrate-tenant-schema';

const REQUIRED_ARGS = ['slug', 'name', 'org', 'admin-clerk-id', 'admin-email', 'admin-first-name', 'admin-last-name'] as const;
type Args = Record<(typeof REQUIRED_ARGS)[number], string>;

function readArgs(): Args {
  const { values } = parseArgs({
    options: Object.fromEntries(REQUIRED_ARGS.map((key) => [key, { type: 'string' }])),
  });
  const missing = REQUIRED_ARGS.filter((key) => !values[key]?.toString().trim());
  if (missing.length) throw new Error(`Missing arguments: ${missing.map((key) => `--${key}`).join(', ')}`);
  return values as Args;
}

function requireEnv(key: string): string {
  const value = process.env[key];
  if (!value) throw new Error(`Missing required environment variable: ${key}`);
  return value;
}

async function main(): Promise<void> {
  const args       = readArgs();
  const slug       = args.slug.toLowerCase();
  const schemaName = tenantSchemaNameFor(slug);
  const tenantUrl  = buildTenantDatabaseUrl(requireEnv('TENANT_DATABASE_URL'), schemaName);

  const publicDb = new PublicPrismaClient();
  const tenantDb = new TenantPrismaClient({ datasourceUrl: tenantUrl });
  try {
    await publicDb.$executeRawUnsafe(createSchemaSql(schemaName));
    migrateTenantSchema(tenantUrl);

    const tenant = await publicDb.tenant.upsert({
      where:  { slug },
      update: { name: args.name, clerkOrganizationId: args.org },
      create: { slug, name: args.name, schemaName, clerkOrganizationId: args.org },
    });

    await tenantDb.user.upsert({
      where:  { clerkId: args['admin-clerk-id'] },
      update: { role: 'CLINIC_ADMIN', isActive: true },
      create: {
        clerkId:   args['admin-clerk-id'],
        email:     args['admin-email'].trim().toLowerCase(),
        firstName: args['admin-first-name'],
        lastName:  args['admin-last-name'],
        role:      'CLINIC_ADMIN',
      },
    });

    console.log(`Tenant "${tenant.slug}" listo en el schema ${schemaName}.`);
  } finally {
    await Promise.all([publicDb.$disconnect(), tenantDb.$disconnect()]);
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
