import { describe, expect, it } from 'vitest';
import { createChargeSchema, createPaymentSchema } from './billing';

const id = '3f2504e0-4f89-41d3-9a0c-0305e82c3301';
const items = [{ description: 'Consulta', unitPrice: '$1,250.50', quantity: '2' }];

describe('createChargeSchema', () => {
  it('acepta un concepto libre o del catálogo, y lee montos como se escriben', () => {
    expect(createChargeSchema.parse({ patientId: id, items })).toMatchObject({ discount: 0, items: [{ unitPrice: 1250.5, quantity: 2 }] });
    expect(createChargeSchema.safeParse({ appointmentId: id, items: [{ serviceId: id, quantity: 1 }] }).success).toBe(true);
  });

  it('exige cita o paciente (no ambos), conceptos y motivo del descuento', () => {
    const bad = [{ items }, { patientId: id, appointmentId: id, items }, { patientId: id, items: [] }, { patientId: id, items, discount: 10 },
      { patientId: id, items: [{ serviceId: id, unitPrice: 1, quantity: 1 }] }];
    for (const value of bad) expect(createChargeSchema.safeParse(value).success).toBe(false);
  });
});

it('un pago es mayor que cero y con centavos exactos', () => {
  const ok = (amount: unknown) => createPaymentSchema.safeParse({ amount, method: 'CASH' }).success;
  expect([ok('0.01'), ok(0), ok(-5), ok('1.005'), ok(''), ok('abc')]).toEqual([true, false, false, false, false, false]);
});
