import { describe, expect, it } from 'vitest';
import { SUMMARY_FIELDS } from '@medicalos/types';
import { cancelDocumentSchema, consentTemplateSchema, issueDocumentSchema, studyResultSchema } from './document';

const item = { name: 'Paracetamol', presentation: '', dose: '500 mg', route: 'Oral', frequency: 'Cada 8 h', duration: '3 días' };
const ok = (value: unknown) => issueDocumentSchema.safeParse(value).success;

describe('issueDocumentSchema', () => {
  it('receta: exige un medicamento con dosis, vía, frecuencia y duración', () => {
    expect(ok({ type: 'PRESCRIPTION', content: { items: [item] } })).toBe(true);
    expect(ok({ type: 'PRESCRIPTION', content: { items: [] } })).toBe(false);
    for (const field of ['name', 'dose', 'route', 'frequency', 'duration']) {
      expect(ok({ type: 'PRESCRIPTION', content: { items: [{ ...item, [field]: ' ' }] } })).toBe(false);
    }
  });

  it('el contenido debe ser el del tipo', () => {
    expect(ok({ type: 'CERTIFICATE', content: { items: [item] } })).toBe(false);
    expect(ok({ type: 'CERTIFICATE', content: { body: 'Sano' } })).toBe(true);
    expect(ok({ type: 'OTRO', content: { body: 'x' } })).toBe(false);
  });

  it('reposo: de 1 a 180 días y con fecha válida', () => {
    const rest = (days: number, startDate = '2026-12-10') => ok({ type: 'REST_NOTE', content: { startDate, days, body: 'x' } });
    expect([rest(1), rest(180), rest(0), rest(181), rest(1.5), rest(3, '2026-02-30')]).toEqual([true, true, false, false, false, false]);
  });
});

describe('consentimiento', () => {
  const text = { title: ' Extracción  dental ', procedure: 'Extracción', risks: 'Sangrado', benefits: 'Alivio', authorization: 'Acepto' };

  it('exige procedimiento, riesgos, beneficios y autorización; las alternativas no', () => {
    expect(consentTemplateSchema.parse({ ...text, alternatives: '' })).toMatchObject({ title: 'Extracción dental', alternatives: null });
    for (const field of Object.keys(text)) expect(consentTemplateSchema.safeParse({ ...text, [field]: ' ' }).success).toBe(false);
  });

  it('si firma otra persona, con su nombre y parentesco', () => {
    const consent = (representative?: unknown) => ok({ type: 'CONSENT', content: { ...text, representative } });
    expect([consent(), consent(null), consent({ name: 'Eva Paz', relationship: 'Madre' }), consent({ name: 'Eva Paz', relationship: '' })]).toEqual([true, true, true, false]);
  });
});

describe('resumen clínico', () => {
  const content = Object.fromEntries(SUMMARY_FIELDS.map(({ name }) => [name, 'x']));

  it('exige lo mínimo de la norma; los antecedentes no', () => {
    expect(ok({ type: 'SUMMARY', content })).toBe(true);
    for (const { name, optional } of SUMMARY_FIELDS) expect([name, ok({ type: 'SUMMARY', content: { ...content, [name]: ' ' } })]).toEqual([name, optional]);
  });

  it('los largos son los que ofrece la pantalla', () => {
    for (const { name, max } of SUMMARY_FIELDS) {
      const sized = (length: number) => ok({ type: 'SUMMARY', content: { ...content, [name]: 'x'.repeat(length) } });
      expect([name, sized(max), sized(max + 1)]).toEqual([name, true, false]);
    }
  });
});

it('un resultado dice qué estudios trae', () => {
  const fileId = '8c6f7a52-3a0e-4d6e-9a41-0f6d4b1f2c33';
  const valid  = (items: unknown) => studyResultSchema.safeParse({ fileId, items }).success;
  expect([valid([0]), valid([0, 29]), valid([]), valid([30]), valid([-1]), valid([0.5])]).toEqual([true, true, false, false, false, false]);
});

it('cancelar exige motivo', () => {
  expect(cancelDocumentSchema.safeParse({ reason: '  ' }).success).toBe(false);
});
