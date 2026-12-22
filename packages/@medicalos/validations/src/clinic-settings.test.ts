import { describe, expect, it } from 'vitest';
import { CLINIC_TIME_ZONES } from '@medicalos/types';
import { clinicSettingsSchema } from './clinic';

describe('clinicSettingsSchema', () => {
  it('acepta las zonas de México, y todas existen', () => {
    for (const { value } of CLINIC_TIME_ZONES) {
      expect(clinicSettingsSchema.parse({ timezone: value })).toEqual({ timezone: value });
      expect(() => new Intl.DateTimeFormat('es-MX', { timeZone: value })).not.toThrow();
    }
  });

  it('rechaza una zona fuera de la lista', () => {
    expect(clinicSettingsSchema.safeParse({ timezone: 'Mars/Olympus' }).error?.issues[0].message).toBe('Selecciona la zona horaria');
  });
});
