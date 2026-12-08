import { TenantClientRegistry } from '@medicalos/db';
import { loadApiConfig } from './api-config';

const BASE_ENV = {
  CLERK_SECRET_KEY:    'sk_test_x',
  TENANT_DATABASE_URL: 'postgresql://u:p@localhost:5432/db?schema=tenant_template',
};

describe('loadApiConfig: pools de clínicas', () => {
  it('deja los límites sin definir si no hay variables (usa los defaults del registro)', () => {
    const config = loadApiConfig({ ...BASE_ENV });
    expect(config.tenantDbMaxClients).toBeUndefined();
    expect(config.tenantDbConnectionLimit).toBeUndefined();
  });

  it('lee los límites de las variables', () => {
    const config = loadApiConfig({ ...BASE_ENV, TENANT_DB_MAX_CLIENTS: '40', TENANT_DB_CONNECTION_LIMIT: ' 2 ' });
    expect(config.tenantDbMaxClients).toBe(40);
    expect(config.tenantDbConnectionLimit).toBe(2);
  });

  it.each(['0', '-1', '2.5', 'diez'])('falla al arrancar con un valor inválido (%s)', (value) => {
    expect(() => loadApiConfig({ ...BASE_ENV, TENANT_DB_MAX_CLIENTS: value })).toThrow(/TENANT_DB_MAX_CLIENTS/);
  });
});

describe('TenantClientRegistry.limits', () => {
  const baseUrl = BASE_ENV.TENANT_DATABASE_URL;

  it('por defecto cabe en el max_connections por defecto de Postgres (100)', () => {
    expect(new TenantClientRegistry({ baseUrl }).limits.maxConnections).toBeLessThan(100);
  });

  it('calcula el tope con los valores configurados', () => {
    expect(new TenantClientRegistry({ baseUrl, maxClients: 10, connectionLimit: 4 }).limits)
      .toEqual({ maxClients: 10, connectionLimit: 4, maxConnections: 40 });
  });
});
