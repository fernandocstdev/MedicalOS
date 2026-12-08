import { describe, expect, it } from 'vitest';
import { createBranchSchema, createRoomSchema, updateBranchSchema, updateRoomSchema } from './branch';

describe('createBranchSchema', () => {
  it('acepta solo el nombre y vacía los opcionales en blanco', () => {
    expect(createBranchSchema.parse({ name: '  Centro ', address: ' ', phone: '' })).toEqual({ name: 'Centro', address: null, phone: null });
  });

  it('normaliza el teléfono a 10 dígitos', () => {
    expect(createBranchSchema.parse({ name: 'Sur', phone: '+52 55-1234-5678' }).phone).toBe('5512345678');
  });

  it('rechaza nombre vacío, teléfono inválido y campos desconocidos', () => {
    expect(createBranchSchema.safeParse({ name: '  ' }).success).toBe(false);
    expect(createBranchSchema.safeParse({ name: 'Sur', phone: '123' }).success).toBe(false);
    expect(createBranchSchema.safeParse({ name: 'Sur', plan: 'PRO' }).success).toBe(false);
  });
});

describe('updateBranchSchema', () => {
  it('acepta desactivar y rechaza un cuerpo vacío', () => {
    expect(updateBranchSchema.safeParse({ isActive: false }).success).toBe(true);
    expect(updateBranchSchema.safeParse({}).success).toBe(false);
  });
});

describe('rooms', () => {
  it('exige nombre de hasta 60 caracteres', () => {
    expect(createRoomSchema.parse({ name: ' Consultorio 1 ' }).name).toBe('Consultorio 1');
    expect(createRoomSchema.safeParse({ name: '' }).success).toBe(false);
    expect(createRoomSchema.safeParse({ name: 'x'.repeat(61) }).success).toBe(false);
  });

  it('permite renombrar o desactivar, no un cuerpo vacío', () => {
    expect(updateRoomSchema.safeParse({ isActive: false }).success).toBe(true);
    expect(updateRoomSchema.safeParse({}).success).toBe(false);
  });
});
