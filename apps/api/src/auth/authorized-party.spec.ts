import { isAuthorizedParty, tenantSlugFromOrigin } from './authorized-party';

const prod = { exactOrigins: ['https://medicalos.mx'], tenantBaseDomain: 'medicalos.mx' };
const dev  = { exactOrigins: ['http://localhost:3000'], tenantBaseDomain: 'localhost' };

describe('isAuthorizedParty', () => {
  it('acepta el subdominio de la clínica del request sin configurarlo', () => {
    expect(isAuthorizedParty('https://clinicaabc.medicalos.mx', 'clinicaabc', prod)).toBe(true);
    expect(isAuthorizedParty('http://clinicaabc.localhost:3000', 'clinicaabc', dev)).toBe(true);
  });

  it('acepta los orígenes configurados para cualquier clínica', () => {
    expect(isAuthorizedParty('https://medicalos.mx', 'clinicaabc', prod)).toBe(true);
    expect(isAuthorizedParty('http://localhost:3000', 'clinicaabc', dev)).toBe(true);
  });

  it('acepta un token sin azp (mismo criterio que Clerk)', () => {
    expect(isAuthorizedParty(null, 'clinicaabc', prod)).toBe(true);
    expect(isAuthorizedParty(undefined, 'clinicaabc', prod)).toBe(true);
  });

  it('rechaza el subdominio de otra clínica', () => {
    expect(isAuthorizedParty('https://otraclinica.medicalos.mx', 'clinicaabc', prod)).toBe(false);
  });

  it('rechaza dominios ajenos y parecidos', () => {
    for (const azp of [
      'https://clinicaabc.evil.com',
      'https://clinicaabc.medicalos.mx.evil.com',
      'https://clinicaabcmedicalos.mx',
      'https://evil.com/clinicaabc.medicalos.mx',
      'https://x.clinicaabc.medicalos.mx',
      '',
      'clinicaabc.medicalos.mx',
    ]) {
      expect(isAuthorizedParty(azp, 'clinicaabc', prod)).toBe(false);
    }
  });

  it('no compara orígenes configurados de forma laxa', () => {
    expect(isAuthorizedParty('https://medicalos.mx/', 'clinicaabc', prod)).toBe(false);
    expect(isAuthorizedParty('http://medicalos.mx', 'clinicaabc', prod)).toBe(false);
  });
});

describe('tenantSlugFromOrigin', () => {
  it('extrae el slug de un origen de clínica con o sin puerto', () => {
    expect(tenantSlugFromOrigin('https://clinicaabc.medicalos.mx', 'medicalos.mx')).toBe('clinicaabc');
    expect(tenantSlugFromOrigin('https://clinica-abc.medicalos.mx:8443', 'medicalos.mx')).toBe('clinica-abc');
  });

  it('rechaza lo que no es un origen exacto', () => {
    expect(tenantSlugFromOrigin('https://clinicaabc.medicalos.mx/', 'medicalos.mx')).toBeNull();
    expect(tenantSlugFromOrigin('https://clinicaabc.medicalos.mx/ruta', 'medicalos.mx')).toBeNull();
    expect(tenantSlugFromOrigin('https://clinicaabc.medicalos.mx?x=1', 'medicalos.mx')).toBeNull();
    expect(tenantSlugFromOrigin('https://user:pw@clinicaabc.medicalos.mx', 'medicalos.mx')).toBeNull();
    expect(tenantSlugFromOrigin('https://ClinicaABC.medicalos.mx', 'medicalos.mx')).toBeNull();
    expect(tenantSlugFromOrigin('no es una url', 'medicalos.mx')).toBeNull();
  });

  it('rechaza protocolos distintos de http(s)', () => {
    expect(tenantSlugFromOrigin('ftp://clinicaabc.medicalos.mx', 'medicalos.mx')).toBeNull();
    expect(tenantSlugFromOrigin('javascript://clinicaabc.medicalos.mx', 'medicalos.mx')).toBeNull();
  });

  it('rechaza slugs reservados y el dominio raíz', () => {
    expect(tenantSlugFromOrigin('https://api.medicalos.mx', 'medicalos.mx')).toBeNull();
    expect(tenantSlugFromOrigin('https://www.medicalos.mx', 'medicalos.mx')).toBeNull();
    expect(tenantSlugFromOrigin('https://medicalos.mx', 'medicalos.mx')).toBeNull();
  });
});
