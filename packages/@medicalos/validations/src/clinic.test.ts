import { describe, expect, it } from 'vitest';
import { privacyNoticeSettingsSchema } from './clinic';

const valid = {
  legalName:      'Clínica ABC, S.C.',
  privacyAddress: 'Av. Reforma 100, Col. Centro, CDMX, C.P. 06000',
  privacyEmail:   'Privacidad@ClinicaABC.mx',
};

describe('privacyNoticeSettingsSchema', () => {
  it('normaliza correo y teléfono', () => {
    const parsed = privacyNoticeSettingsSchema.parse({ ...valid, privacyPhone: '+52 55 1234 5678' });
    expect(parsed.privacyEmail).toBe('privacidad@clinicaabc.mx');
    expect(parsed.privacyPhone).toBe('5512345678');
  });

  it('el teléfono es opcional', () => {
    expect(privacyNoticeSettingsSchema.parse({ ...valid, privacyPhone: '' }).privacyPhone).toBeNull();
    expect(privacyNoticeSettingsSchema.parse(valid).privacyPhone).toBeUndefined();
  });

  it('exige razón social, domicilio y correo', () => {
    const result = privacyNoticeSettingsSchema.safeParse({ legalName: ' ', privacyAddress: '', privacyEmail: 'x' });
    expect(result.success).toBe(false);
    const paths = result.error!.issues.map((issue) => issue.path[0]);
    expect(paths).toEqual(expect.arrayContaining(['legalName', 'privacyAddress', 'privacyEmail']));
  });

  it('rechaza campos desconocidos', () => {
    expect(privacyNoticeSettingsSchema.safeParse({ ...valid, plan: 'PRO' }).success).toBe(false);
  });
});
