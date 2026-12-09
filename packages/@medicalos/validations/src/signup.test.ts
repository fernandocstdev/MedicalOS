import { describe, expect, it } from 'vitest';
import { signupClinicSchema, signupSlugSchema } from './signup';

const valid = { clinicName: ' Clínica Sonrisa ', slug: ' Sonrisa-Dental ', firstName: 'Ana', lastName: 'Ruiz' };

describe('signupClinicSchema', () => {
  it('limpia espacios y pasa el subdominio a minúsculas', () => {
    expect(signupClinicSchema.parse(valid)).toEqual({ clinicName: 'Clínica Sonrisa', slug: 'sonrisa-dental', firstName: 'Ana', lastName: 'Ruiz' });
  });

  it.each([
    ['ab', 'Usa al menos 3 caracteres'],
    ['a'.repeat(31), 'Máximo 30 caracteres'],
    ['-sonrisa', 'Solo letras sin acentos, números y guiones; sin guion al inicio ni al final'],
    ['clínica', 'Solo letras sin acentos, números y guiones; sin guion al inicio ni al final'],
    ['mi clinica', 'Solo letras sin acentos, números y guiones; sin guion al inicio ni al final'],
  ])('rechaza el subdominio %j', (slug, message) => {
    const result = signupSlugSchema.safeParse(slug);
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.message).toBe(message);
  });

  it('pide nombre de la clínica y de la persona', () => {
    const result = signupClinicSchema.safeParse({ ...valid, clinicName: ' ', firstName: '' });
    expect(result.error?.issues.map((issue) => issue.path[0])).toEqual(['clinicName', 'firstName']);
  });
});
