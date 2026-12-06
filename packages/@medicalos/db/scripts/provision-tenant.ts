/**
 * Da de alta una clínica: crea su schema, aplica las migraciones del dominio,
 * registra el tenant en `public.tenants` y crea su usuario administrador.
 *
 * Uso:
 *   pnpm db:tenant:provision --slug clinicaabc --name "Clínica ABC" \
 *     --org org_xxx --admin-clerk-id user_xxx --admin-email a@b.mx \
 *     --admin-first-name Ana --admin-last-name Pérez
 */
import { execFileSync } from 'node:child_process';
import { parseArgs } from 'node:util';
import { PrismaClient as TenantPrismaClient } from '@prisma/client';
import { isValidTenantSlug } from '@medicalos/types';
import { PrismaClient as PublicPrismaClient } from '../generated/public-client';
import { buildTenantDatabaseUrl, isValidTenantSchemaName } from '../src/tenant-client';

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

function schemaNameFor(slug: string): string {
  const schemaName = `tenant_${slug.replace(/-/g, '_')}`;
  if (!isValidTenantSlug(slug) || !isValidTenantSchemaName(schemaName)) {
    throw new Error(`Invalid slug: "${slug}"`);
  }
  return schemaName;
}

function migrateTenantSchema(tenantUrl: string): void {
  execFileSync('prisma', ['migrate', 'deploy', '--schema', 'prisma/tenant/schema.prisma'], {
    stdio: 'inherit',
    env:   { ...process.env, TENANT_DATABASE_URL: tenantUrl },
  });
}

async function main(): Promise<void> {
  const args       = readArgs();
  const slug       = args.slug.toLowerCase();
  const schemaName = schemaNameFor(slug);
  const tenantUrl  = buildTenantDatabaseUrl(requireEnv('TENANT_DATABASE_URL'), schemaName);

  const publicDb = new PublicPrismaClient();
  const tenantDb = new TenantPrismaClient({ datasourceUrl: tenantUrl });
  try {
    // schemaName ya está validado contra ^tenant_[a-z0-9_]+$, por eso es seguro interpolarlo
    await publicDb.$executeRawUnsafe(`CREATE SCHEMA IF NOT EXISTS "${schemaName}"`);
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
        email:     args['admin-email'],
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
