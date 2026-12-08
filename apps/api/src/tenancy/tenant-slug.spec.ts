import { buildTenantDatabaseUrl, isValidTenantSchemaName } from '@medicalos/db';
import {
  isAssignableTenantSlug,
  isReservedTenantSlug,
  isValidTenantSlug,
  RESERVED_TENANT_SLUGS,
  resolveTenantSlug,
  slugFromHost,
} from '@medicalos/types';

describe('slugFromHost', () => {
  it('extrae el subdominio inmediato', () => {
    expect(slugFromHost('clinicaabc.medicalos.mx', 'medicalos.mx')).toBe('clinicaabc');
    expect(slugFromHost('clinicaabc.localhost:3001', 'localhost')).toBe('clinicaabc');
  });

  it('ignora el dominio raíz, subdominios anidados y dominios ajenos', () => {
    expect(slugFromHost('medicalos.mx', 'medicalos.mx')).toBeNull();
    expect(slugFromHost('a.b.medicalos.mx', 'medicalos.mx')).toBeNull();
    expect(slugFromHost('clinica.evil.com', 'medicalos.mx')).toBeNull();
    expect(slugFromHost(undefined, 'medicalos.mx')).toBeNull();
  });
});

describe('resolveTenantSlug', () => {
  it('prioriza el header sobre el host', () => {
    expect(resolveTenantSlug('ClinicaB', 'clinicaa.localhost', 'localhost')).toBe('clinicab');
  });

  it('usa el host si no hay header', () => {
    expect(resolveTenantSlug(undefined, 'clinicaa.localhost', 'localhost')).toBe('clinicaa');
  });

  it('rechaza slugs con formato inválido', () => {
    expect(resolveTenantSlug('../public', undefined, 'localhost')).toBeNull();
    expect(resolveTenantSlug('-clinica', undefined, 'localhost')).toBeNull();
    expect(resolveTenantSlug("x'; drop", undefined, 'localhost')).toBeNull();
  });
});

describe('slugs reservados', () => {
  it.each(['api', 'www', 'app', 'admin', 'static', 'mail'])('reserva el subdominio técnico %s', (slug) => {
    expect(isReservedTenantSlug(slug)).toBe(true);
    expect(isAssignableTenantSlug(slug)).toBe(false);
  });

  it('ignora mayúsculas y espacios', () => {
    expect(isReservedTenantSlug(' API ')).toBe(true);
  });

  it('permite slugs normales de clínica', () => {
    expect(isReservedTenantSlug('clinicaabc')).toBe(false);
    expect(isAssignableTenantSlug('clinicaabc')).toBe(true);
    expect(isAssignableTenantSlug('api-dental')).toBe(true);
  });

  it('todos los reservados tienen formato de slug válido (si no, la lista no protegería nada)', () => {
    expect(RESERVED_TENANT_SLUGS.filter((slug) => !isValidTenantSlug(slug))).toEqual([]);
  });

  it('resolveTenantSlug no resuelve un slug reservado ni por header ni por host', () => {
    expect(resolveTenantSlug('www', undefined, 'medicalos.mx')).toBeNull();
    expect(resolveTenantSlug(undefined, 'api.medicalos.mx', 'medicalos.mx')).toBeNull();
  });
});

describe('buildTenantDatabaseUrl', () => {
  const base = 'postgresql://u:p@localhost:5432/db?schema=tenant_template';

  it('reemplaza el schema y fija el límite de conexiones', () => {
    const url = new URL(buildTenantDatabaseUrl(base, 'tenant_clinicaabc', 3));
    expect(url.searchParams.get('schema')).toBe('tenant_clinicaabc');
    expect(url.searchParams.get('connection_limit')).toBe('3');
  });

  it('rechaza nombres de schema fuera del patrón tenant_*', () => {
    expect(isValidTenantSchemaName('public')).toBe(false);
    expect(isValidTenantSchemaName('tenant_abc&schema=public')).toBe(false);
    expect(() => buildTenantDatabaseUrl(base, 'public')).toThrow();
  });
});
