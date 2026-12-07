/**
 * Aplica las migraciones pendientes del dominio al schema de cada clínica
 * registrada en `public.tenants`. Corre en cada deploy, antes de que el código
 * nuevo reciba tráfico; también sirve en local después de `pnpm db:migrate`.
 *
 * Uso:
 *   pnpm db:migrate:tenants             # migra todas las clínicas
 *   pnpm db:migrate:tenants --dry-run   # solo lista qué schemas migraría
 *
 * Las clínicas se migran una por una: `prisma migrate deploy` toma un advisory
 * lock que es el mismo para toda la base, así que correrlas en paralelo no
 * ganaría tiempo y podría agotar la espera del lock. Al primer fallo se detiene
 * para no dejar más clínicas a medio migrar, y sale con código 1.
 */
import { parseArgs } from 'node:util';
import { PrismaClient as PublicPrismaClient } from '../generated/public-client';
import { buildTenantDatabaseUrl } from '../src/tenant-client';
import { migrateTenantSchema } from './migrate-tenant-schema';

function requireEnv(key: string): string {
  const value = process.env[key];
  if (!value) throw new Error(`Missing required environment variable: ${key}`);
  return value;
}

async function main(): Promise<void> {
  const { values } = parseArgs({ options: { 'dry-run': { type: 'boolean', default: false } } });
  const dryRun  = values['dry-run'] ?? false;
  const baseUrl = requireEnv('TENANT_DATABASE_URL');

  const publicDb = new PublicPrismaClient();
  try {
    const tenants = await publicDb.tenant.findMany({
      select:  { slug: true, schemaName: true },
      orderBy: { createdAt: 'asc' },
    });
    const existingSchemas = new Set(
      (await publicDb.$queryRaw<{ schema_name: string }[]>`
        SELECT schema_name FROM information_schema.schemata WHERE schema_name LIKE 'tenant%'
      `).map((row) => row.schema_name),
    );

    if (tenants.length === 0) {
      console.log('No hay clínicas registradas en public.tenants; nada que migrar.');
      return;
    }

    let migrated = 0;
    const skipped: string[] = [];
    for (const [index, tenant] of tenants.entries()) {
      const label = `[${index + 1}/${tenants.length}] ${tenant.slug} (${tenant.schemaName})`;

      // No recrear schemas borrados: `migrate deploy` crearía uno vacío con todas las tablas
      if (!existingSchemas.has(tenant.schemaName)) {
        console.warn(`${label}: el schema no existe, se omite.`);
        skipped.push(tenant.slug);
        continue;
      }
      if (dryRun) {
        console.log(`${label}: se migraría.`);
        continue;
      }

      console.log(`\n${label}`);
      try {
        migrateTenantSchema(buildTenantDatabaseUrl(baseUrl, tenant.schemaName, 1));
        migrated += 1;
      } catch (error) {
        const pending = tenants.length - index - 1;
        console.error(`\nFalló la migración de ${tenant.slug}. Se detiene aquí; clínicas sin intentar: ${pending}.`);
        throw error;
      }
    }

    if (dryRun) return;
    const omitted = skipped.length ? `; omitidas (sin schema): ${skipped.join(', ')}` : '';
    console.log(`\nListo: ${migrated} de ${tenants.length} clínicas al día${omitted}.`);
  } finally {
    await publicDb.$disconnect();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
