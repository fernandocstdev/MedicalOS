import { execFileSync } from 'node:child_process';

/**
 * Aplica con `prisma migrate deploy` las migraciones pendientes del dominio
 * al schema de tenant al que apunta `tenantUrl`. Lanza si alguna falla.
 */
export function migrateTenantSchema(tenantUrl: string): void {
  execFileSync('prisma', ['migrate', 'deploy', '--schema', 'prisma/tenant/schema.prisma'], {
    stdio: 'inherit',
    env:   { ...process.env, TENANT_DATABASE_URL: tenantUrl },
  });
}
