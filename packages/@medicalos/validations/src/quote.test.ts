import { describe, expect, it } from 'vitest';
import { groupPlanned, plannedText } from '@medicalos/types';
import { createQuoteSchema } from './quote';

const ID  = '00000000-0000-4000-8000-000000000001';
const ID2 = '00000000-0000-4000-8000-000000000002';
const base = { items: [{ description: 'Limpieza', unitPrice: '$1,250.50' }], validUntil: '2027-01-20' };
const issues = (value: object) => createQuoteSchema.safeParse({ ...base, ...value }).error?.issues.map(({ path }) => path.join('.'));

describe('createQuoteSchema', () => {
  it('lee montos con formato y completa lo opcional', () => {
    expect(createQuoteSchema.parse(base)).toMatchObject({ items: [{ unitPrice: 1250.5, quantity: 1, entryIds: [] }], discount: 0 });
  });

  it('cada concepto lleva servicio, descripción o tratamiento, y precio', () => {
    expect(issues({ items: [{ unitPrice: 10 }] })).toEqual(['items.0.description']);
    expect(issues({ items: [{ description: 'X', unitPrice: '' }] })).toEqual(['items.0.unitPrice']);
    expect(issues({ items: [{ serviceId: ID, unitPrice: 0 }, { entryIds: [ID], unitPrice: 10 }] })).toBeUndefined();
    expect(issues({ items: [] })).toEqual(['items']);
  });

  it('un tratamiento va una sola vez', () => {
    expect(issues({ items: [{ entryIds: [ID], unitPrice: 10, quantity: 2 }] })).toEqual(['items.0.quantity']);
    expect(issues({ items: [{ entryIds: [ID, ID2], unitPrice: 10 }, { entryIds: [ID2], unitPrice: 10 }] })).toEqual(['items']);
  });

  it('el descuento lleva motivo y la vigencia es una fecha que existe', () => {
    expect(issues({ discount: 10 })).toEqual(['discountReason']);
    expect(issues({ discount: 10, discountReason: 'Cortesía' })).toBeUndefined();
    expect(issues({ validUntil: '2027-02-30' })).toEqual(['validUntil']);
  });
});

describe('tratamientos por hacer', () => {
  const planned = (tooth: number, condition: 'RESTORATION' | 'CROWN' | 'DENTURE', surface: 'MESIAL' | 'OCCLUSAL' | null = null) => ({ tooth, condition, surface });

  it('van juntos por pieza; la prótesis, en uno solo', () => {
    const groups = groupPlanned([
      planned(36, 'RESTORATION', 'OCCLUSAL'), planned(15, 'DENTURE'), planned(36, 'RESTORATION', 'MESIAL'), planned(14, 'DENTURE'), planned(36, 'CROWN'),
    ]);
    expect(groups.map(plannedText)).toEqual(['Prótesis removible, piezas 14, 15', 'Obturación mesial, oclusal, pieza 36', 'Corona, pieza 36']);
  });

  it('nombra las superficies según la pieza', () => {
    expect(plannedText([planned(11, 'RESTORATION', 'OCCLUSAL')])).toBe('Obturación incisal, pieza 11');
  });
});
