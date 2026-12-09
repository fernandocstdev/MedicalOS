import { execFile } from 'node:child_process';
import path from 'node:path';
import { promisify } from 'node:util';
import { isAssignableTenantSlug } from '@medicalos/types';
import { buildTenantDatabaseUrl, isValidTenantSchemaName } from './tenant-client';

const run = promisify(execFile);

/** Carpeta del paquete: `prisma/` vive junto a `dist/` (y a `src/` en pruebas). */
const PACKAGE_DIR = path.resolve(__dirname, '..');

/** Schema de Postgres de una clínica: `clinica-abc` → `tenant_clinica_abc`. Lanza si el slug no es asignable. */
export function tenantSchemaNameFor(slug: string): string {
  const schemaName = `tenant_${slug.replace(/-/g, '_')}`;
  if (!isAssignableTenantSlug(slug) || !isValidTenantSchemaName(schemaName)) {
    throw new Error(`Invalid or reserved tenant slug: "${slug}"`);
  }
  return schemaName;
}

/** SQL para crear o borrar el schema; el nombre ya validado contra ^tenant_[a-z0-9_]+$ se puede interpolar. */
export function createSchemaSql(schemaName: string): string {
  if (!isValidTenantSchemaName(schemaName)) throw new Error(`Invalid tenant schema name: "${schemaName}"`);
  return `CREATE SCHEMA IF NOT EXISTS "${schemaName}"`;
}

export function dropSchemaSql(schemaName: string): string {
  if (!isValidTenantSchemaName(schemaName)) throw new Error(`Invalid tenant schema name: "${schemaName}"`);
  return `DROP SCHEMA IF EXISTS "${schemaName}" CASCADE`;
}

/**
 * Aplica con `prisma migrate deploy` las migraciones del dominio al schema de una clínica, sin
 * bloquear el proceso (la API lo usa al registrar una clínica). Lanza si alguna falla.
 */
export async function migrateTenantSchemaAsync(baseTenantUrl: string, schemaName: string): Promise<void> {
  const cli = require.resolve('prisma/build/index.js');
  await run(process.execPath, [cli, 'migrate', 'deploy', '--schema', path.join(PACKAGE_DIR, 'prisma/tenant/schema.prisma')], {
    cwd:     PACKAGE_DIR,
    env:     { ...process.env, TENANT_DATABASE_URL: buildTenantDatabaseUrl(baseTenantUrl, schemaName) },
    timeout: 120_000,
  });
}
