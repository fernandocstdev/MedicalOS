import { describe, expect, it } from 'vitest';
import { inviteUserSchema, updateUserSchema } from './user';

const valid = { firstName: ' Ana ', lastName: 'Ruiz', email: ' Ana.Ruiz@Clinica.MX ', role: 'NURSE' };

describe('inviteUserSchema', () => {
  it('limpia espacios y pasa el correo a minúsculas', () => {
    expect(inviteUserSchema.parse(valid)).toEqual({ firstName: 'Ana', lastName: 'Ruiz', email: 'ana.ruiz@clinica.mx', role: 'NURSE' });
  });

  it.each([
    ['email', 'no-es-correo', 'Correo inválido'],
    ['email', '', 'Escribe el correo'],
    ['firstName', '  ', 'Escribe el nombre'],
    ['role', 'OWNER', 'Elige un rol'],
  ])('rechaza %s = %j', (field, value, message) => {
    const result = inviteUserSchema.safeParse({ ...valid, [field]: value });
    expect(result.success).toBe(false);
    expect(result.error?.issues.find((issue) => issue.path[0] === field)?.message).toBe(message);
  });

  it('no acepta campos de más', () => {
    expect(inviteUserSchema.safeParse({ ...valid, isActive: false }).success).toBe(false);
  });
});

describe('updateUserSchema', () => {
  it('acepta cambios parciales', () => {
    expect(updateUserSchema.parse({ role: 'ASSISTANT' })).toEqual({ role: 'ASSISTANT' });
    expect(updateUserSchema.parse({ isActive: false })).toEqual({ isActive: false });
  });

  it('rechaza un cuerpo vacío y cambiar el correo', () => {
    expect(updateUserSchema.safeParse({}).success).toBe(false);
    expect(updateUserSchema.safeParse({ email: 'otro@x.mx' }).success).toBe(false);
  });
});
