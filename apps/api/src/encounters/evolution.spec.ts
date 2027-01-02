import { NotFoundException } from '@nestjs/common';
import { Prisma, type PrismaClient } from '@medicalos/db';
import type { FormDefinition } from '@medicalos/validations';
import { EvolutionService } from './evolution.service';

const NUTRITION  = { id: 'sp-nut', name: 'Nutrición', confidential: false };
const PSYCHOLOGY = { id: 'sp-psi', name: 'Psicología', confidential: true };
const NOT_CONFIDENTIAL = { specialtyRecord: { specialty: { confidential: false } } };
const doctor = { id: 'u-doc', role: 'DOCTOR' as const };
const admin  = { id: 'u-admin', role: 'CLINIC_ADMIN' as const };
const nurse  = { id: 'u-nurse', role: 'NURSE' as const };

const definition = (label: string, ...more: FormDefinition['sections'][number]['fields']): FormDefinition => ({ sections: [{ title: 'A', fields: [
  { type: 'number', key: 'session_number', label: 'Número de sesión', min: 1, max: 1000, decimals: 0 },
  { type: 'number', key: 'waist_cm', label, unit: 'cm', min: 20, max: 250, decimals: 1 },
  { type: 'textarea', key: 'notes', label: 'Notas', max: 2000 },
  ...more,
] }] });
const PAIN = { type: 'scale' as const, key: 'pain', label: 'Dolor', min: 0, max: 10, minLabel: 'Nada', maxLabel: 'Máximo' };

const response = (id: string, day: string, formVersionId: string, data: object, specialty = NUTRITION) => ({
  data, formVersionId, encounter: { id, startedAt: new Date(`${day}T16:00:00Z`), createdAt: new Date(`${day}T15:00:00Z`), specialtyRecord: { specialty } },
});

function setup({ patient = { id: 'p1' } as object | null, provider = null as object | null, vitals = [] as object[], responses = [] as object[], versions = [] as object[] } = {}) {
  const db = {
    patient:             { findFirst: jest.fn().mockResolvedValue(patient) },
    provider:            { findUnique: jest.fn().mockResolvedValue(provider) },
    vitalSigns:          { findMany: jest.fn().mockResolvedValue(vitals) },
    formResponse:        { findMany: jest.fn().mockResolvedValue(responses) },
    formTemplateVersion: { findMany: jest.fn().mockResolvedValue(versions) },
  };
  return { db, client: db as unknown as PrismaClient };
}

const service = new EvolutionService();

describe('EvolutionService', () => {
  it('404 si el paciente no existe', async () => {
    await expect(service.get(setup({ patient: null }).client, doctor, 'p1')).rejects.toBeInstanceOf(NotFoundException);
  });

  it('los signos vitales salen de lo más antiguo a lo más reciente, como números', async () => {
    const vital = (id: string, day: string, weight: string) => ({
      id, encounterId: `e-${id}`, weightKg: new Prisma.Decimal(weight), heightCm: null, systolic: 120, diastolic: 80, heartRate: null, respiratoryRate: null,
      temperatureC: null, spo2: null, glucose: null, measuredAt: new Date(`${day}T16:00:00Z`), recordedById: 'u-nurse',
    });
    const { client } = setup({ vitals: [vital('2', '2026-12-10', '70.50'), vital('1', '2026-11-10', '72')] });
    const { vitals } = await service.get(client, nurse, 'p1');
    expect(vitals.map(({ at, weightKg }) => [at, weightKg])).toEqual([['2026-11-10T16:00:00.000Z', 72], ['2026-12-10T16:00:00.000Z', 70.5]]);
    expect(vitals[0]).not.toHaveProperty('recordedById');
  });

  it('une la misma clave entre versiones con la etiqueta de la más nueva; omite texto y contadores de sesión', async () => {
    const { client } = setup({
      responses: [
        response('e3', '2026-12-10', 'v2', { session_number: 3, pain: 4 }),
        response('e2', '2026-11-10', 'v1', { session_number: 2, waist_cm: 97, notes: 'x' }),
        response('e1', '2026-10-10', 'v1', { waist_cm: 99.5 }),
      ],
      versions: [{ id: 'v1', definition: definition('Cintura') }, { id: 'v2', definition: definition('Perímetro de cintura', PAIN) }],
    });
    const { forms } = await service.get(client, doctor, 'p1');
    expect(forms).toEqual([{ specialty: NUTRITION, measures: [
      { key: 'waist_cm', label: 'Perímetro de cintura', unit: 'cm', scale: null, points: [
        { at: '2026-10-10T16:00:00.000Z', encounterId: 'e1', value: 99.5 }, { at: '2026-11-10T16:00:00.000Z', encounterId: 'e2', value: 97 },
      ] },
      { key: 'pain', label: 'Dolor', unit: null, scale: { min: 0, max: 10 }, points: [{ at: '2026-12-10T16:00:00.000Z', encounterId: 'e3', value: 4 }] },
    ] }]);
  });

  it('la misma clave en dos especialidades no se mezcla', async () => {
    const { client } = setup({
      responses: [response('e2', '2026-11-10', 'v1', { waist_cm: 97 }), response('e1', '2026-10-10', 'v9', { waist_cm: 1 }, PSYCHOLOGY)],
      versions: [{ id: 'v1', definition: definition('Cintura') }, { id: 'v9', definition: definition('Otra cosa') }],
    });
    const { forms } = await service.get(client, doctor, 'p1');
    expect(forms.map(({ specialty, measures }) => [specialty.name, measures[0].points.length])).toEqual([['Nutrición', 1], ['Psicología', 1]]);
  });

  it('las consultas confidenciales solo cuentan para sus profesionales y quien atendió', async () => {
    const own = [NOT_CONFIDENTIAL, { providerId: 'prov-psi' }, { specialtyRecord: { specialtyId: PSYCHOLOGY.id } }];
    for (const [viewer, provider, OR] of [[doctor, { id: 'prov-psi', specialtyId: PSYCHOLOGY.id }, own], [admin, null, [NOT_CONFIDENTIAL]]] as const) {
      const { db, client } = setup({ provider });
      await service.get(client, viewer, 'p1');
      const where = { encounter: { status: { not: 'CANCELLED' }, specialtyRecord: { patientId: 'p1' }, OR } };
      expect(db.vitalSigns.findMany.mock.calls[0][0].where).toEqual(where);
      expect(db.formResponse.findMany.mock.calls[0][0].where).toEqual(where);
    }
  });

  it('enfermería solo recibe signos vitales: no lee la nota', async () => {
    const { db, client } = setup();
    await expect(service.get(client, nurse, 'p1')).resolves.toEqual({ vitals: [], forms: [] });
    expect(db.formResponse.findMany).not.toHaveBeenCalled();
    expect(db.vitalSigns.findMany.mock.calls[0][0].where.encounter.OR).toEqual([NOT_CONFIDENTIAL]);
  });
});
