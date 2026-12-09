import { describe, expect, it } from 'vitest';
import { createAppointmentSchema } from './appointment';
import { availabilityQuerySchema } from './agenda';
import { createServiceSchema, priceSchema, updateServiceSchema } from './service';

const PROVIDER = '11111111-2b4a-4c3e-9f3a-1a2b3c4d5e6f';
const SERVICE  = '22222222-2b4a-4c3e-9f3a-1a2b3c4d5e6f';

describe('priceSchema', () => {
  it('acepta números y texto con signo de pesos y comas', () => {
    expect(priceSchema.parse(600)).toBe(600);
    expect(priceSchema.parse('$1,250.50')).toBe(1250.5);
    expect(priceSchema.parse('0')).toBe(0);
  });

  it('rechaza vacío, negativos, más de 2 decimales y texto', () => {
    expect(priceSchema.safeParse('').success).toBe(false);
    expect(priceSchema.safeParse(-1).success).toBe(false);
    expect(priceSchema.safeParse('10.555').success).toBe(false);
    expect(priceSchema.safeParse('diez').success).toBe(false);
  });
});

describe('createServiceSchema', () => {
  it('normaliza y deja la lista de médicos vacía por omisión', () => {
    expect(createServiceSchema.parse({ name: ' Limpieza ', description: ' ', durationMinutes: '45', price: '600' })).toEqual({
      name: 'Limpieza', description: null, durationMinutes: 45, price: 600, providerIds: [],
    });
  });

  it('rechaza duración fuera de rango, médicos repetidos y campos desconocidos', () => {
    const base = { name: 'Limpieza', durationMinutes: 45, price: 600 };
    expect(createServiceSchema.safeParse({ ...base, durationMinutes: 7 }).success).toBe(false);
    expect(createServiceSchema.safeParse({ ...base, providerIds: [PROVIDER, PROVIDER] }).success).toBe(false);
    expect(createServiceSchema.safeParse({ ...base, isActive: false }).success).toBe(false);
  });
});

describe('updateServiceSchema', () => {
  it('acepta desactivar o cambiar médicos y rechaza un cuerpo vacío', () => {
    expect(updateServiceSchema.safeParse({ isActive: false }).success).toBe(true);
    expect(updateServiceSchema.safeParse({ providerIds: [] }).success).toBe(true);
    expect(updateServiceSchema.safeParse({}).success).toBe(false);
  });
});

describe('servicio al agendar y en la disponibilidad', () => {
  const appointment = { providerId: PROVIDER, patientId: PROVIDER, startsAt: '2026-12-14T15:00:00.000Z' };

  it('el servicio es opcional y un texto vacío cuenta como ninguno', () => {
    expect(createAppointmentSchema.parse({ ...appointment, serviceId: '' }).serviceId).toBeUndefined();
    expect(createAppointmentSchema.parse({ ...appointment, serviceId: SERVICE }).serviceId).toBe(SERVICE);
  });

  it('no acepta servicio y duración a la vez', () => {
    expect(createAppointmentSchema.safeParse({ ...appointment, serviceId: SERVICE, durationMinutes: 30 }).success).toBe(false);
    expect(availabilityQuerySchema.safeParse({ date: '2026-12-14', serviceId: SERVICE, duration: '30' }).success).toBe(false);
    expect(availabilityQuerySchema.safeParse({ date: '2026-12-14', serviceId: SERVICE }).success).toBe(true);
  });
});
