import { TenantClientRegistry } from '@medicalos/db';
import { loadApiConfig, RATE_LIMIT_DEFAULTS } from './api-config';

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

describe('loadApiConfig: límites de uso', () => {
  it('usa los valores por defecto y deja Redis sin configurar si no hay variables', () => {
    const config = loadApiConfig({ ...BASE_ENV });
    expect(config.redisUrl).toBeUndefined();
    expect(config.rateLimit).toEqual(RATE_LIMIT_DEFAULTS);
  });

  it('lee REDIS_URL y los límites de las variables', () => {
    const config = loadApiConfig({
      ...BASE_ENV,
      REDIS_URL:                    'redis://localhost:6379',
      RATE_LIMIT_READ_PER_MINUTE:   '1000',
      RATE_LIMIT_WRITE_PER_MINUTE:  '30',
      RATE_LIMIT_PUBLIC_PER_MINUTE: '10',
    });
    expect(config.redisUrl).toBe('redis://localhost:6379');
    expect(config.rateLimit).toEqual({ readPerMinute: 1000, writePerMinute: 30, publicPerMinute: 10 });
  });

  it('falla al arrancar con un límite inválido', () => {
    expect(() => loadApiConfig({ ...BASE_ENV, RATE_LIMIT_WRITE_PER_MINUTE: '0' })).toThrow(/RATE_LIMIT_WRITE_PER_MINUTE/);
  });
});

describe('loadApiConfig: almacenamiento', () => {
  const S3 = { S3_ENDPOINT: 'http://localhost:7070', S3_BUCKET: 'b', S3_ACCESS_KEY: 'a', S3_SECRET_KEY: 's' };

  it('sin variables queda desactivado', () => {
    expect(loadApiConfig({ ...BASE_ENV, S3_ENDPOINT: '' }).storage).toBeUndefined();
  });

  it('lee las variables; la región es opcional', () => {
    expect(loadApiConfig({ ...BASE_ENV, ...S3 }).storage)
      .toEqual({ endpoint: 'http://localhost:7070', bucket: 'b', accessKey: 'a', secretKey: 's', region: 'auto' });
  });

  it('falla al arrancar si está a medias', () => {
    expect(() => loadApiConfig({ ...BASE_ENV, ...S3, S3_SECRET_KEY: '' })).toThrow(/S3_SECRET_KEY/);
  });
});

describe('loadApiConfig: cobro con Stripe', () => {
  const STRIPE = { STRIPE_SECRET_KEY: 'sk_test_1', STRIPE_WEBHOOK_SECRET: 'whsec_1' };

  it('es opcional, pero no a medias', () => {
    expect(loadApiConfig({ ...BASE_ENV, STRIPE_SECRET_KEY: '' }).stripe).toBeUndefined();
    expect(loadApiConfig({ ...BASE_ENV, ...STRIPE }).stripe).toEqual({ secretKey: 'sk_test_1', webhookSecret: 'whsec_1' });
    expect(() => loadApiConfig({ ...BASE_ENV, ...STRIPE, STRIPE_WEBHOOK_SECRET: '' })).toThrow(/STRIPE_WEBHOOK_SECRET/);
  });
});

describe('loadApiConfig: correo', () => {
  const EMAIL = { RESEND_API_KEY: 're_1', EMAIL_FROM: 'recordatorios@medicalos.mx' };

  it('es opcional, pero no a medias ni con un remitente inválido', () => {
    expect(loadApiConfig({ ...BASE_ENV, RESEND_API_KEY: '' }).email).toBeUndefined();
    expect(loadApiConfig({ ...BASE_ENV, ...EMAIL }).email).toEqual({ resendApiKey: 're_1', from: 'recordatorios@medicalos.mx' });
    expect(() => loadApiConfig({ ...BASE_ENV, ...EMAIL, EMAIL_FROM: '' })).toThrow(/EMAIL_FROM/);
    expect(() => loadApiConfig({ ...BASE_ENV, ...EMAIL, EMAIL_FROM: 'Clínica <a@b.mx>' })).toThrow(/EMAIL_FROM/);
  });
});
