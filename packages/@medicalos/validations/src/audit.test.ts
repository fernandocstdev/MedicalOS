import { describe, expect, it } from 'vitest';
import { auditLogQuerySchema } from './audit';

describe('auditLogQuerySchema', () => {
  it('acepta la consulta sin filtros y un solo extremo del periodo', () => {
    expect(auditLogQuerySchema.parse({})).toEqual({});
    expect(auditLogQuerySchema.safeParse({ from: '2026-12-01' }).success).toBe(true);
    expect(auditLogQuerySchema.safeParse({ from: '2026-12-01', to: '2026-12-01' }).success).toBe(true);
  });

  it('rechaza fechas invertidas, tipos desconocidos y filtros que no existen', () => {
    for (const query of [{ from: '2026-12-02', to: '2026-12-01' }, { kind: 'OTHER' }, { userId: 'x' }, { action: 'patient.read' }]) {
      expect(auditLogQuerySchema.safeParse(query).success).toBe(false);
    }
  });
});
