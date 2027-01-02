import { ConflictException, ForbiddenException, NotFoundException, type ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Prisma, type PrismaClient } from '@medicalos/db';
import type { CreateDentalEntryInput } from '@medicalos/validations';
import { RolesGuard } from '../auth/roles.guard';
import { DentalChartController } from './dental-chart.controller';
import { DentalChartService } from './dental-chart.service';
import { exportEncounters } from './encounter-export';
import { EncountersService } from './encounters.service';

const DENTIST = { id: 'u-doc', role: 'DOCTOR' as const };
const NURSE   = { id: 'u-nurse', role: 'NURSE' as const };
const BEFORE  = new Date('2026-06-01T16:00:00Z');
const name = { firstName: 'Ana', lastName: 'Ruiz' };

type Entry = Record<string, unknown> & { id: string; tooth: number; condition: string; status: string; surface: string | null; closedAt: Date | null; closedByEntryId: string | null };
const entry = (id: string, overrides: Partial<Entry> = {}): Entry => ({
  id, patientId: 'p1', encounterId: 'anterior', tooth: 16, surface: null, condition: 'CROWN', status: 'EXISTING', note: null, recordedById: 'u-doc', recordedBy: name,
  recordedAt: BEFORE, closedAt: null, closedEncounterId: null, closedByEntryId: null, ...overrides,
});

/** Filtro de Prisma: igualdad, `in`, `lte`, `gt`, `AND` y `OR`. */
function matches(row: Record<string, unknown>, where: Record<string, unknown>): boolean {
  return Object.entries(where).every(([key, expected]) => {
    if (key === 'AND') return (expected as Record<string, unknown>[]).every((item) => matches(row, item));
    if (key === 'OR') return (expected as Record<string, unknown>[]).some((item) => matches(row, item));
    const value = row[key];
    if (expected === null || typeof expected !== 'object') return value === expected;
    const { in: list, lte, gt, not } = expected as { in?: unknown[]; lte?: Date; gt?: Date; not?: unknown };
    if (not !== undefined) return value !== not;
    if (list) return list.includes(value);
    return value !== null && (lte ? (value as Date) <= lte : (value as Date) > gt!);
  });
}

function setup(seed: Entry[] = [], { specialty = 'Odontología', status = 'DRAFT', providerId = 'prov-doc', signedAt = null as Date | null } = {}) {
  let rows = [...seed];
  const encounter = {
    id: 'e1', status, providerId, appointmentId: null, appointment: null, startedAt: BEFORE, createdAt: BEFORE, signedAt, signedBy: null,
    reason: null, currentIllness: null, physicalExam: null, prognosis: null, plan: null, vitalSigns: [], diagnoses: [], addenda: [], form: null,
    specialtyRecord: { patientId: 'p1', specialty: { id: 'sp', name: specialty, confidential: false }, patient: { id: 'p1', ...name, dateOfBirth: BEFORE, sex: 'FEMALE' } },
    provider: { id: providerId, specialtyId: 'sp', licenseNumber: '123456', user: name },
  };
  const db = {
    patient:   { findFirst: jest.fn().mockResolvedValue({ id: 'p1' }) },
    provider:  { findUnique: jest.fn().mockResolvedValue({ id: 'prov-doc', specialtyId: 'sp' }) },
    encounter: { findFirst: jest.fn().mockResolvedValue(encounter), findMany: jest.fn().mockResolvedValue([encounter]), updateMany: jest.fn().mockResolvedValue({ count: 1 }) },
    clinicalDocument: { findMany: jest.fn().mockResolvedValue([]), count: jest.fn().mockResolvedValue(0) },
    dentalChartEntry: {
      findMany:   jest.fn(async ({ where }) => rows.filter((row) => matches(row, where)).map((row) => ({ ...row }))),
      findFirst:  jest.fn(async ({ where }) => rows.find((row) => matches(row, where)) ?? null),
      createMany: jest.fn(async ({ data }) => { rows.push(...data.map((item: Entry) => ({ ...entry(item.id), ...item }))); }),
      updateMany: jest.fn(async ({ where, data }) => { const found = rows.filter((row) => matches(row, where)); found.forEach((row) => Object.assign(row, data)); return { count: found.length }; }),
      delete:     jest.fn(async ({ where }) => { rows = rows.filter((row) => row.id !== where.id); }),
      deleteMany: jest.fn(async ({ where }) => { rows = rows.filter((row) => !matches(row, where)); }),
    },
    $transaction: jest.fn(),
  };
  db.$transaction.mockImplementation((run: (tx: unknown) => unknown) => run(db));
  const service = new DentalChartService(new EncountersService());
  const client  = db as unknown as PrismaClient;
  return {
    db, client, service, rows: () => rows,
    add: (input: Partial<CreateDentalEntryInput>) => service.add(client, DENTIST, 'e1', { teeth: [16], condition: 'CARIES', status: 'EXISTING', surfaces: [], ...input }),
    open: () => rows.filter((row) => !row.closedAt).map(({ tooth, condition, status, surface }) => [tooth, condition, status, surface].filter(Boolean).join(' ')).sort(),
  };
}
const codeOf = async (promise: Promise<unknown>) => {
  const error = await promise.then(() => { throw new Error('debió fallar'); }, (e: unknown) => e);
  if (!(error instanceof ConflictException || error instanceof ForbiddenException)) throw error;
  return (error.getResponse() as { code: string }).code;
};

describe('DentalChartService.add', () => {
  it('registra cada superficie de cada pieza', async () => {
    const chart = setup();
    const { dentalChart } = await chart.add({ teeth: [16, 26], surfaces: ['MESIAL', 'OCCLUSAL'] });
    expect(chart.open()).toEqual(['16 CARIES EXISTING MESIAL', '16 CARIES EXISTING OCCLUSAL', '26 CARIES EXISTING MESIAL', '26 CARIES EXISTING OCCLUSAL']);
    expect(dentalChart?.entries).toHaveLength(4);
    expect(dentalChart?.entries[0]).toMatchObject({ encounterId: 'e1', closedAt: null, replaced: false });
  });

  it('cierra lo que resuelve y lo liga con su reemplazo', async () => {
    const chart = setup([entry('caries', { condition: 'CARIES', surface: 'MESIAL' }), entry('otra', { condition: 'CARIES', surface: 'DISTAL' }), entry('plan', { condition: 'RESTORATION', status: 'PLANNED', surface: 'MESIAL' })]);
    const { dentalChart } = await chart.add({ condition: 'RESTORATION', status: 'DONE', surfaces: ['MESIAL'] });
    expect(chart.open()).toEqual(['16 CARIES EXISTING DISTAL', '16 RESTORATION DONE MESIAL']);
    expect(dentalChart?.closed.map(({ id, replaced }) => [id, replaced])).toEqual([['caries', true], ['plan', true]]);
  });

  it('no repite lo que ya está, pero sí agrega lo que falta', async () => {
    const chart = setup([entry('caries', { condition: 'CARIES', surface: 'MESIAL' })]);
    await expect(codeOf(chart.add({ surfaces: ['MESIAL'] }))).resolves.toBe('ALREADY_RECORDED');
    await chart.add({ surfaces: ['MESIAL', 'DISTAL'] });
    expect(chart.open()).toEqual(['16 CARIES EXISTING DISTAL', '16 CARIES EXISTING MESIAL']);
  });

  it('rehacer un tratamiento de otra consulta es un registro nuevo', async () => {
    const chart = setup([entry('corona', { status: 'DONE' })]);
    await chart.add({ condition: 'CROWN', status: 'DONE' });
    expect(chart.rows()).toHaveLength(2);
    expect(chart.open()).toEqual(['16 CROWN DONE']);
    await expect(codeOf(chart.add({ condition: 'CROWN', status: 'DONE' }))).resolves.toBe('ALREADY_RECORDED');
  });

  it('dice en qué piezas no aplica y no registra nada', async () => {
    const chart = setup([entry('ausente', { condition: 'ABSENT', tooth: 18 })]);
    await expect(chart.add({ teeth: [16, 18], surfaces: ['MESIAL'] })).rejects.toMatchObject({ response: { code: 'TOOTH_STATE', teeth: [18] } });
    expect(chart.rows()).toHaveLength(1);
  });

  it('si otra consulta registró lo mismo a la vez, avisa', async () => {
    const chart = setup();
    chart.db.dentalChartEntry.createMany.mockRejectedValue(new Prisma.PrismaClientKnownRequestError('dup', { code: 'P2002', clientVersion: 'x' }));
    await expect(codeOf(chart.add({ surfaces: ['MESIAL'] }))).resolves.toBe('LATER_CHANGES');
  });

  it('solo en una consulta dental, sin firmar y de quien atiende', async () => {
    await expect(codeOf(setup([], { specialty: 'Pediatría' }).add({ surfaces: ['MESIAL'] }))).resolves.toBe('NOT_DENTAL');
    await expect(codeOf(setup([], { status: 'SIGNED' }).add({ surfaces: ['MESIAL'] }))).resolves.toBe('SIGNED');
    await expect(codeOf(setup([], { providerId: 'otro' }).add({ surfaces: ['MESIAL'] }))).resolves.toBe('NOT_YOUR_ENCOUNTER');
    const signing = setup();
    signing.db.encounter.updateMany.mockResolvedValue({ count: 0 });
    await expect(codeOf(signing.add({ surfaces: ['MESIAL'] }))).resolves.toBe('SIGNED');
  });
});

describe('DentalChartService: deshacer y cerrar', () => {
  it('quitar lo registrado devuelve lo que había reemplazado', async () => {
    const chart = setup([entry('caries', { condition: 'CARIES', surface: 'MESIAL' })]);
    await chart.add({ condition: 'CROWN', status: 'DONE' });
    const crown = chart.rows().find(({ condition }) => condition === 'CROWN')!;
    await chart.service.undo(chart.client, DENTIST, 'e1', crown.id);
    expect(chart.rows()).toEqual([entry('caries', { condition: 'CARIES', surface: 'MESIAL' })]);
  });

  it('no quita lo de otra consulta ni lo que algo posterior reemplazó', async () => {
    const chart = setup([entry('vieja'), entry('hoy', { encounterId: 'e1', tooth: 11, closedAt: BEFORE })]);
    const undo = (id: string) => chart.service.undo(chart.client, DENTIST, 'e1', id);
    await expect(codeOf(undo('vieja'))).resolves.toBe('OTHER_ENCOUNTER');
    await expect(codeOf(undo('hoy'))).resolves.toBe('LATER_CHANGES');
    await expect(undo('nada')).rejects.toBeInstanceOf(NotFoundException);
  });

  it('cierra a mano y reabre en la misma consulta', async () => {
    const chart = setup([entry('lesion', { condition: 'PERIAPICAL' })]);
    const { dentalChart } = await chart.service.close(chart.client, DENTIST, 'e1', 'lesion');
    expect(dentalChart).toMatchObject({ entries: [], closed: [{ id: 'lesion', replaced: false }] });
    await expect(codeOf(chart.service.close(chart.client, DENTIST, 'e1', 'lesion'))).resolves.toBe('LATER_CHANGES');
    await chart.service.reopen(chart.client, DENTIST, 'e1', 'lesion');
    expect(chart.open()).toEqual(['16 PERIAPICAL EXISTING']);
  });

  it('no reabre lo que ya no aplica ni lo cerrado en otra consulta', async () => {
    const chart = setup([
      entry('caries', { condition: 'CARIES', surface: 'MESIAL', closedAt: BEFORE, closedEncounterId: 'e1' }), entry('fuera', { condition: 'EXTRACTION', status: 'DONE' }),
      entry('antes', { closedAt: BEFORE, closedEncounterId: 'anterior' }),
    ]);
    await expect(codeOf(chart.service.reopen(chart.client, DENTIST, 'e1', 'caries'))).resolves.toBe('LATER_CHANGES');
    await expect(codeOf(chart.service.reopen(chart.client, DENTIST, 'e1', 'antes'))).resolves.toBe('OTHER_ENCOUNTER');
  });
});

describe('lectura', () => {
  const signedAt = new Date('2026-07-01T00:00:00Z');
  const later    = new Date('2026-08-01T00:00:00Z');

  it('una consulta firmada muestra el odontograma de ese día', async () => {
    const { client } = setup([
      entry('vigente'), entry('cerrada-despues', { tooth: 11, closedAt: later, closedEncounterId: 'e2' }), entry('cerrada-antes', { tooth: 12, closedAt: BEFORE, closedEncounterId: 'anterior' }),
      entry('cerrada-aqui', { tooth: 13, closedAt: BEFORE, closedEncounterId: 'e1' }), entry('posterior', { tooth: 14, recordedAt: later }), entry('al-firmar', { tooth: 15, encounterId: 'e1', recordedAt: later }),
    ], { status: 'SIGNED', signedAt });
    const { dentalChart } = await new EncountersService().get(client, DENTIST, 'e1');
    expect(dentalChart?.entries.map(({ id }) => id)).toEqual(['vigente', 'cerrada-despues', 'al-firmar']);
    expect(dentalChart?.closed.map(({ id }) => id)).toEqual(['cerrada-aqui']);
  });

  it('no aparece en otra especialidad ni para enfermería', async () => {
    const other = setup([entry('x')], { specialty: 'Medicina general' });
    await expect(new EncountersService().get(other.client, DENTIST, 'e1')).resolves.toMatchObject({ dentalChart: null });
    await expect(new EncountersService().get(setup([entry('x')]).client, NURSE, 'e1')).resolves.toMatchObject({ access: 'VITALS', dentalChart: null });
  });

  it('la ficha trae la historia completa y la copia ARCO, lo de cada consulta', async () => {
    const { client, service } = setup([entry('a', { encounterId: 'e1' }), entry('b', { closedAt: later })]);
    await expect(service.listByPatient(client, 'p1')).resolves.toHaveLength(2);
    const [exported] = await exportEncounters(client, 'p1', DENTIST);
    expect(exported.detail?.dentalEntries.map(({ id }) => id)).toEqual(['a']);
  });
});

it('DentalChartController: solo médicos y administradores', () => {
  const guard = new RolesGuard(new Reflector());
  for (const handler of ['listByPatient', 'add', 'undo', 'close', 'reopen'] as const) {
    const ctx = (role: string) => ({
      getHandler: () => DentalChartController.prototype[handler], getClass: () => DentalChartController,
      switchToHttp: () => ({ getRequest: () => ({ context: { user: { role } } }) }),
    }) as unknown as ExecutionContext;
    for (const role of ['DOCTOR', 'CLINIC_ADMIN']) expect(guard.canActivate(ctx(role))).toBe(true);
    for (const role of ['NURSE', 'RECEPTIONIST', 'ASSISTANT', 'ACCOUNTANT']) expect(() => guard.canActivate(ctx(role))).toThrow(ForbiddenException);
  }
});

describe('al cancelar la consulta', () => {
  const cancel = (client: PrismaClient) => new EncountersService().cancel(client, DENTIST, 'e1');

  it('quita lo que registró y devuelve lo que había cerrado, aunque fuera en cadena', async () => {
    const chart = setup([
      entry('caries', { condition: 'CARIES', surface: 'OCCLUSAL' }),
      entry('sana', { tooth: 21, condition: 'FRACTURE' }),
    ]);
    const before = chart.open();
    await chart.add({ condition: 'RESTORATION', status: 'DONE', surfaces: ['OCCLUSAL'] });
    await chart.add({ condition: 'EXTRACTION', status: 'DONE' });
    await chart.service.close(chart.client, DENTIST, 'e1', 'sana');
    expect(chart.open()).not.toEqual(before);
    await cancel(chart.client);
    expect(chart.open()).toEqual(before);
    expect(chart.rows().every((row) => row.encounterId === 'anterior' && !row.closedByEntryId)).toBe(true);
  });

  it('respeta lo que otra consulta cambió después', async () => {
    const chart = setup([
      entry('caries', { condition: 'CARIES', surface: 'OCCLUSAL', closedAt: BEFORE, closedEncounterId: 'e1', closedByEntryId: 'resina' }),
      entry('resina', { encounterId: 'e1', condition: 'RESTORATION', surface: 'OCCLUSAL', closedAt: BEFORE, closedEncounterId: 'otra', closedByEntryId: 'corona' }),
      entry('corona', { encounterId: 'otra' }),
      // La cerró a mano esta consulta y otra la volvió a registrar
      entry('vieja', { tooth: 21, condition: 'FRACTURE', closedAt: BEFORE, closedEncounterId: 'e1' }),
      entry('nueva', { tooth: 21, condition: 'FRACTURE', encounterId: 'otra' }),
    ]);
    const before = JSON.stringify(chart.rows());
    await cancel(chart.client);
    expect(JSON.stringify(chart.rows())).toBe(before);
  });
});
