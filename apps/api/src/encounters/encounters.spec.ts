import { BadRequestException, ConflictException, ForbiddenException, NotFoundException, type ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Prisma, type PrismaClient } from '@medicalos/db';
import type { UserRoleName } from '@medicalos/types';
import { BASE_FORMS } from '@medicalos/validations';
import { RolesGuard } from '../auth/roles.guard';
import { encounterAccess } from './encounter-access';
import { attachForm } from './encounter-forms';
import { exportEncounters } from './encounter-export';
import { EncountersController } from './encounters.controller';
import { EncountersService } from './encounters.service';

const NOW  = new Date('2026-12-10T16:00:00Z');
const ana  = { firstName: 'Ana', lastName: 'Ruiz' };
const GENERAL = { id: 'sp-general', name: 'Medicina general', confidential: false };
const PSICO   = { id: 'sp-psico', name: 'Psicología', confidential: true };
const DOCTOR = { id: 'u-doc', role: 'DOCTOR' as const };
const ADMIN  = { id: 'u-admin', role: 'CLINIC_ADMIN' as const };
const NURSE  = { id: 'u-nurse', role: 'NURSE' as const };
const PROVIDERS: Record<string, { id: string; specialtyId: string }> = { 'u-doc': { id: 'prov-doc', specialtyId: GENERAL.id } };

function row(overrides: object = {}) {
  return {
    id: 'e1', status: 'DRAFT', providerId: 'prov-doc', appointmentId: 'a1', startedAt: NOW, createdAt: NOW, signedAt: null, signedBy: null,
    reason: 'Tos', currentIllness: 'Tres días de tos', physicalExam: null, prognosis: null, plan: 'Reposo',
    specialtyRecord: { specialty: GENERAL, patient: { id: 'p1', firstName: 'Eva', lastName: 'Paz', dateOfBirth: new Date('1990-01-02'), sex: 'FEMALE' } },
    provider: { id: 'prov-doc', specialtyId: GENERAL.id, licenseNumber: '123456', user: ana },
    appointment: { id: 'a1', startsAt: NOW, status: 'IN_PROGRESS' },
    vitalSigns: [{ id: 'v1', weightKg: new Prisma.Decimal('70.50'), heightCm: null, systolic: 120, diastolic: 80, heartRate: null, respiratoryRate: null,
      temperatureC: null, spo2: null, glucose: null, measuredAt: NOW, recordedBy: ana }],
    diagnoses: [{ cie10Code: 'J06.9', description: 'Rinofaringitis', isPrimary: true }],
    addenda: [], form: null,
    ...overrides,
  };
}

function appointmentRow(overrides: object = {}) {
  return {
    id: 'a1', providerId: 'prov-doc', patientId: 'p1', branchId: 'b1', status: 'WAITING', reason: 'Tos', encounter: null,
    provider: { id: 'prov-doc', specialtyId: GENERAL.id, specialty: 'Medicina general', specialtyRef: GENERAL }, ...overrides,
  };
}

function mockDb(options: { encounter?: object | null; appointment?: object | null; providers?: typeof PROVIDERS } = {}) {
  const providers = options.providers ?? PROVIDERS;
  const encounter = {
    findMany:   jest.fn().mockResolvedValue([options.encounter ?? row()]),
    findFirst:  jest.fn().mockImplementation(({ include }) => Promise.resolve(include ? ('encounter' in options ? options.encounter : row()) : null)),
    create:     jest.fn().mockResolvedValue({ id: 'e1' }),
    updateMany: jest.fn().mockResolvedValue({ count: 1 }),
  };
  const db = {
    encounter,
    clinicalDocument: { findMany: jest.fn().mockResolvedValue([]), count: jest.fn().mockResolvedValue(0) },
    dentalChartEntry: { findMany: jest.fn().mockResolvedValue([]), updateMany: jest.fn(), deleteMany: jest.fn() },
    provider: {
      findUnique:        jest.fn().mockImplementation(({ where }) => Promise.resolve(providers[where.userId] ?? null)),
      findUniqueOrThrow: jest.fn().mockResolvedValue({ id: 'prov-doc', specialtyId: GENERAL.id, specialty: 'Medicina general' }),
    },
    patient:     { findFirst: jest.fn().mockResolvedValue({ id: 'p1' }) },
    appointment: {
      findFirst:  jest.fn().mockResolvedValue('appointment' in options ? options.appointment : appointmentRow()),
      updateMany: jest.fn().mockResolvedValue({ count: 1 }),
    },
    specialty: { findUniqueOrThrow: jest.fn(), upsert: jest.fn() },
    patientSpecialtyRecord: {
      upsert:   jest.fn().mockResolvedValue({ id: 'r1' }),
      findMany: jest.fn().mockImplementation(async () => {
        const encounters = [options.encounter ?? row()] as ReturnType<typeof row>[];
        return [{ id: 'r1', specialty: encounters[0].specialtyRecord.specialty, primaryProvider: { id: 'prov-doc', user: ana },
          openedAt: NOW, encounters, _count: { encounters: 120 } }];
      }),
    },
    encounterDiagnosis: { deleteMany: jest.fn(), createMany: jest.fn(), findMany: jest.fn().mockResolvedValue([]) },
    encounterAddendum:  { create: jest.fn() },
    formTemplate:        { findMany: jest.fn().mockResolvedValue([]), create: jest.fn().mockResolvedValue({ versions: [{ id: 'fv1' }] }) },
    formTemplateVersion: { create: jest.fn().mockResolvedValue({ id: 'fv2' }) },
    formResponse:        { create: jest.fn(), update: jest.fn(), findUniqueOrThrow: jest.fn() },
    vitalSigns: { create: jest.fn(), deleteMany: jest.fn().mockResolvedValue({ count: 1 }) },
    $transaction: jest.fn(),
  };
  db.$transaction.mockImplementation((run: (tx: unknown) => unknown) => run(db));
  return { db, client: db as unknown as PrismaClient };
}

const service = new EncountersService();
const codeOf = async (promise: Promise<unknown>) => {
  const error = await promise.then(() => { throw new Error('debió fallar'); }, (e: unknown) => e);
  if (!(error instanceof ConflictException || error instanceof ForbiddenException)) throw error;
  return (error.getResponse() as { code: string }).code;
};

describe('encounterAccess', () => {
  const doctor = { user: DOCTOR, provider: { id: 'prov-doc', specialtyId: GENERAL.id } };
  const general = { providerId: 'otro', specialty: GENERAL };
  const psico   = { providerId: 'otro', specialty: PSICO };

  it('no confidencial: médico y administrador leen todo, enfermería solo signos vitales', () => {
    expect(encounterAccess(doctor, general)).toBe('FULL');
    expect(encounterAccess({ user: ADMIN, provider: null }, general)).toBe('FULL');
    expect(encounterAccess({ user: NURSE, provider: null }, general)).toBe('VITALS');
    expect(encounterAccess({ user: { id: 'x', role: 'RECEPTIONIST' }, provider: null }, general)).toBe('NONE');
  });

  it('confidencial: solo los profesionales de la especialidad; tampoco el administrador', () => {
    expect(encounterAccess(doctor, psico)).toBe('NONE');
    expect(encounterAccess({ user: ADMIN, provider: null }, psico)).toBe('NONE');
    expect(encounterAccess({ user: NURSE, provider: null }, psico)).toBe('NONE');
    expect(encounterAccess({ user: ADMIN, provider: { id: 'p', specialtyId: PSICO.id } }, psico)).toBe('FULL');
    expect(encounterAccess({ user: DOCTOR, provider: { id: 'p', specialtyId: null } }, psico)).toBe('NONE');
  });

  it('quien atendió siempre lee su consulta, aunque cambie de especialidad', () => {
    expect(encounterAccess(doctor, { providerId: 'prov-doc', specialty: PSICO })).toBe('FULL');
  });
});

describe('EncountersService.open', () => {
  it('el médico inicia: crea apartado y consulta con el motivo de la cita, y la cita pasa a En consulta', async () => {
    const { db, client } = mockDb();
    await service.open(client, DOCTOR, { appointmentId: 'a1' }, NOW);
    expect(db.patientSpecialtyRecord.upsert.mock.calls[0][0].create).toEqual({ patientId: 'p1', specialtyId: GENERAL.id, primaryProviderId: 'prov-doc' });
    expect(db.encounter.create.mock.calls[0][0].data).toEqual({
      specialtyRecordId: 'r1', appointmentId: 'a1', providerId: 'prov-doc', branchId: 'b1', reason: 'Tos', startedAt: NOW,
    });
    expect(db.appointment.updateMany).toHaveBeenCalledWith({
      where: { id: 'a1', status: { in: ['PENDING', 'CONFIRMED', 'WAITING'] } }, data: { status: 'IN_PROGRESS' },
    });
  });

  it('enfermería la abre sin iniciarla ni mover la cita', async () => {
    const { db, client } = mockDb();
    await service.open(client, NURSE, { appointmentId: 'a1' }, NOW);
    expect(db.encounter.create.mock.calls[0][0].data.startedAt).toBeNull();
    expect(db.appointment.updateMany).not.toHaveBeenCalled();
  });

  it('si la cita ya tenía consulta, la reutiliza', async () => {
    const { db, client } = mockDb({ appointment: appointmentRow({ encounter: { id: 'e1' } }) });
    await expect(service.open(client, DOCTOR, { appointmentId: 'a1' }, NOW)).resolves.toMatchObject({ id: 'e1' });
    expect(db.encounter.create).not.toHaveBeenCalled();
  });

  it('si otra persona la crea a la vez, devuelve esa', async () => {
    const { db, client } = mockDb();
    let created = false;
    db.encounter.create.mockImplementation(() => {
      created = true;
      return Promise.reject(new Prisma.PrismaClientKnownRequestError('dup', { code: 'P2002', clientVersion: 'x' }));
    });
    db.encounter.findFirst.mockImplementation(({ include, where }) => Promise.resolve(include ? row() : created && !where.form && !where.status ? { id: 'e1' } : null));
    await expect(service.open(client, DOCTOR, { appointmentId: 'a1' }, NOW)).resolves.toMatchObject({ id: 'e1' });
  });

  it('rechaza citas de otro médico, cerradas o inexistentes, y enfermería en una especialidad confidencial', async () => {
    expect(await codeOf(service.open(mockDb().client, ADMIN, { appointmentId: 'a1' }))).toBe('NOT_YOUR_ENCOUNTER');
    expect(await codeOf(service.open(mockDb({ appointment: appointmentRow({ status: 'CANCELLED' }) }).client, DOCTOR, { appointmentId: 'a1' }))).toBe('APPOINTMENT_CLOSED');
    await expect(service.open(mockDb({ appointment: null }).client, DOCTOR, { appointmentId: 'a1' })).rejects.toBeInstanceOf(NotFoundException);
    const psico = appointmentRow({ provider: { id: 'prov-doc', specialtyId: PSICO.id, specialty: 'Psicología', specialtyRef: PSICO } });
    expect(await codeOf(service.open(mockDb({ appointment: psico }).client, NURSE, { appointmentId: 'a1' }))).toBe('CONFIDENTIAL');
  });

  it('sin cita: solo quien tiene perfil de médico', async () => {
    const { db, client } = mockDb();
    await service.open(client, DOCTOR, { patientId: 'p1' }, NOW);
    expect(db.encounter.create.mock.calls[0][0].data).toMatchObject({ appointmentId: null, providerId: 'prov-doc', startedAt: NOW });
    expect(await codeOf(service.open(mockDb().client, NURSE, { patientId: 'p1' }))).toBe('NO_PROVIDER_PROFILE');
  });
});

describe('EncountersService: lectura', () => {
  it('enfermería recibe los signos vitales sin la nota ni el motivo', async () => {
    const dto = await service.get(mockDb().client, NURSE, 'e1');
    expect(dto).toMatchObject({ access: 'VITALS', note: null, vitalSigns: [{ weightKg: 70.5, systolic: 120 }], can: { edit: false, recordVitals: true, amend: false } });
    expect(JSON.stringify(dto)).not.toMatch(/Tos|Reposo|Rinofaringitis/);
  });

  it('una consulta confidencial se lista sin contenido y no se abre', async () => {
    const encounter = row({ providerId: 'otro', specialtyRecord: { ...row().specialtyRecord, specialty: PSICO } });
    const { client } = mockDb({ encounter });
    const [{ encounters: [summary] }] = await service.listByPatient(client, ADMIN, 'p1');
    expect(summary).toMatchObject({ access: 'NONE', reason: null, diagnoses: [], specialty: { name: 'Psicología' } });
    expect(await codeOf(service.get(client, ADMIN, 'e1'))).toBe('CONFIDENTIAL');
    const [exported] = await exportEncounters(client, 'p1', ADMIN);
    expect(exported.detail).toBeNull();
    expect(JSON.stringify([summary, exported])).not.toMatch(/Tos|Reposo|Rinofaringitis/);
  });

  it('agrupa por especialidad, con responsable, apertura y total de consultas', async () => {
    const { db, client } = mockDb();
    await expect(service.listByPatient(client, DOCTOR, 'p1')).resolves.toEqual([{
      id: 'r1', specialty: GENERAL, primaryProvider: { id: 'prov-doc', ...ana }, openedAt: NOW.toISOString(), encounterCount: 120,
      encounters: [expect.objectContaining({ id: 'e1', access: 'FULL', reason: 'Tos' })],
    }]);
    expect(db.patientSpecialtyRecord.findMany.mock.calls[0][0].where).toEqual({ patientId: 'p1', encounters: { some: { status: { not: 'CANCELLED' } } } });
  });

  it('otro médico la lee pero no la edita', async () => {
    const { client } = mockDb({ providers: { 'u-doc': { id: 'prov-2', specialtyId: GENERAL.id } } });
    await expect(service.get(client, DOCTOR, 'e1')).resolves.toMatchObject({ access: 'FULL', can: { edit: false } });
    expect(await codeOf(service.update(client, DOCTOR, 'e1', { plan: 'x' }))).toBe('NOT_YOUR_ENCOUNTER');
    expect(await codeOf(service.sign(client, DOCTOR, 'e1'))).toBe('NOT_YOUR_ENCOUNTER');
  });

  it('al editar dice cuál fue la consulta anterior del apartado; al leerla, no', async () => {
    const before = { id: 'e0', startedAt: new Date('2026-11-10T16:00:00Z'), provider: { user: ana } };
    const { db, client } = mockDb();
    db.encounter.findFirst.mockImplementation(({ include }) => Promise.resolve(include ? row({ specialtyRecordId: 'r1' }) : before));
    expect((await service.get(client, DOCTOR, 'e1')).previous).toEqual({ id: 'e0', date: '2026-11-10T16:00:00.000Z', provider: ana });
    expect(db.encounter.findFirst.mock.calls.at(-1)![0].where).toMatchObject({ specialtyRecordId: 'r1', status: 'SIGNED', startedAt: { lt: NOW } });
    expect((await service.get(client, ADMIN, 'e1')).previous).toBeNull();
  });

  it('404 si no existe o el paciente está dado de baja', async () => {
    const { db, client } = mockDb({ encounter: null });
    await expect(service.get(client, DOCTOR, 'e1')).rejects.toBeInstanceOf(NotFoundException);
    expect(db.encounter.findFirst.mock.calls[0][0].where).toEqual({ id: 'e1', specialtyRecord: { patient: { deletedAt: null } } });
  });
});

describe('EncountersService: nota y firma', () => {
  it('guarda la nota y reemplaza los diagnósticos en orden', async () => {
    const { db, client } = mockDb();
    await service.update(client, DOCTOR, 'e1', { plan: 'Reposo', diagnoses: [{ description: 'Gripe', isPrimary: true }] });
    expect(db.encounter.updateMany).toHaveBeenCalledWith({ where: { id: 'e1', status: 'DRAFT' }, data: { plan: 'Reposo', startedAt: NOW } });
    expect(db.encounterDiagnosis.createMany).toHaveBeenCalledWith({
      data: [{ encounterId: 'e1', position: 0, description: 'Gripe', cie10Code: null, isPrimary: true }],
    });
  });

  it('firma y completa la cita que estaba en consulta', async () => {
    const { db, client } = mockDb();
    await service.sign(client, DOCTOR, 'e1', NOW);
    expect(db.encounter.updateMany.mock.calls[0][0]).toEqual({
      where: { id: 'e1', status: 'DRAFT' }, data: { status: 'SIGNED', signedAt: NOW, signedById: 'u-doc', startedAt: NOW },
    });
    expect(db.appointment.updateMany).toHaveBeenCalledWith({ where: { id: 'a1', status: 'IN_PROGRESS' }, data: { status: 'COMPLETED' } });
  });

  it('no firma si falta lo obligatorio, y dice qué', async () => {
    const { db, client } = mockDb({ encounter: row({ plan: null, diagnoses: [] }) });
    const error = await service.sign(client, DOCTOR, 'e1').catch((e: ConflictException) => e);
    expect((error as ConflictException).getResponse()).toMatchObject({ code: 'INCOMPLETE', missing: ['plan', 'diagnoses'] });
    expect(db.$transaction).not.toHaveBeenCalled();
  });

  it('firmada: no se edita, ni se le agregan o quitan signos vitales', async () => {
    const { client } = mockDb({ encounter: row({ status: 'SIGNED', signedAt: NOW, signedBy: ana }) });
    expect(await codeOf(service.update(client, DOCTOR, 'e1', { plan: 'x' }))).toBe('SIGNED');
    expect(await codeOf(service.sign(client, DOCTOR, 'e1'))).toBe('SIGNED');
    expect(await codeOf(service.addVitalSigns(client, NURSE, 'e1', { spo2: 98 }))).toBe('SIGNED');
    expect(await codeOf(service.removeVitalSigns(client, NURSE, 'e1', 'v1'))).toBe('SIGNED');
  });

  it('si se firma mientras se guarda, no pisa la nota firmada', async () => {
    const { db, client } = mockDb();
    db.encounter.updateMany.mockResolvedValue({ count: 0 });
    expect(await codeOf(service.update(client, DOCTOR, 'e1', { diagnoses: [] }))).toBe('SIGNED');
    expect(db.encounterDiagnosis.deleteMany).not.toHaveBeenCalled();
  });

  it('adendas: solo en firmadas y de un profesional de la especialidad', async () => {
    const input = { reason: 'Error', content: 'Era 500 mg' };
    expect(await codeOf(service.addAddendum(mockDb().client, DOCTOR, 'e1', input))).toBe('NOT_SIGNED');
    const signed = mockDb({ encounter: row({ status: 'SIGNED', signedAt: NOW, signedBy: ana }) });
    expect(await codeOf(service.addAddendum(signed.client, ADMIN, 'e1', input))).toBe('NOT_YOUR_ENCOUNTER');
    await service.addAddendum(signed.client, DOCTOR, 'e1', input);
    expect(signed.db.encounterAddendum.create).toHaveBeenCalledWith({ data: { ...input, encounterId: 'e1', authorId: 'u-doc' } });
  });

  it('quitar signos vitales de otra consulta da 404', async () => {
    const { db, client } = mockDb();
    db.vitalSigns.deleteMany.mockResolvedValue({ count: 0 });
    await expect(service.removeVitalSigns(client, NURSE, 'e1', 'v9')).rejects.toBeInstanceOf(NotFoundException);
    expect(db.vitalSigns.deleteMany).toHaveBeenCalledWith({ where: { id: 'v9', encounterId: 'e1' } });
  });
});

describe('formularios por especialidad', () => {
  const FORM = { data: { waist_cm: 80, water_l: 2 }, version: { version: 1, definition: BASE_FORMS.nutricion.definition } };
  /** Consulta en borrador a la que le falta su formulario */
  const attachTo = (searchName: string, templates: object[] = []) => {
    const { db, client } = mockDb();
    db.encounter.findFirst.mockResolvedValue({ specialtyRecord: { specialty: { id: 'sp', searchName } } });
    db.formTemplate.findMany.mockResolvedValue(templates);
    return { db, run: () => attachForm(client, 'e1') };
  };
  const template = (version: object, isActive = true) => ({ id: 't1', isActive, versions: [{ id: 'fv0', version: 3, baseVersion: 1, ...version }] });

  it('la primera vez copia el de fábrica y lo liga a la consulta', async () => {
    const { db, run } = attachTo('nutricion');
    await run();
    expect(db.formTemplate.create.mock.calls[0][0].data).toMatchObject({ specialtyId: 'sp', versions: { create: { version: 1, baseVersion: 1 } } });
    expect(db.formResponse.create).toHaveBeenCalledWith({ data: { encounterId: 'e1', formVersionId: 'fv1' } });
  });

  it.each([
    ['usa la vigente', template({}), 'fv0'],
    ['publica la nueva de fábrica si la clínica no la modificó', template({ baseVersion: 0 }), 'fv2'],
    ['respeta la que modificó la clínica', template({ baseVersion: null }), 'fv0'],
    ['no retrocede si otra instancia ya tiene una más nueva', template({ baseVersion: 9 }), 'fv0'],
    ['no pone nada si la clínica lo desactivó', template({}, false), null],
  ])('%s', async (_, existing, expected) => {
    const { db, run } = attachTo('nutricion', [existing]);
    await run();
    if (expected) expect(db.formResponse.create).toHaveBeenCalledWith({ data: { encounterId: 'e1', formVersionId: expected } });
    else expect(db.formResponse.create).not.toHaveBeenCalled();
    expect(db.formTemplateVersion.create).toHaveBeenCalledTimes(expected === 'fv2' ? 1 : 0);
  });

  it('al abrir la consulta se pone, aunque la abra enfermería', async () => {
    const { db, client } = mockDb();
    db.encounter.findFirst.mockImplementation(({ include, where }) => Promise.resolve(include ? row()
      : where.form ? { specialtyRecord: { specialty: { id: GENERAL.id, searchName: 'medicina general' } } } : null));
    await service.open(client, NURSE, { appointmentId: 'a1' }, NOW);
    expect(db.formResponse.create).toHaveBeenCalledWith({ data: { encounterId: 'e1', formVersionId: 'fv1' } });
  });

  it('una especialidad sin formulario se atiende igual', async () => {
    const { db, run } = attachTo('dermatologia');
    await run();
    expect(db.formResponse.create).not.toHaveBeenCalled();
  });

  it('guarda solo lo que cambió y quita lo borrado', async () => {
    const { db, client } = mockDb({ encounter: row({ form: FORM }) });
    db.formResponse.findUniqueOrThrow.mockResolvedValue({ data: FORM.data });
    await service.update(client, DOCTOR, 'e1', { form: { waist_cm: '', hip_cm: '95,5' } });
    expect(db.formResponse.update).toHaveBeenCalledWith({ where: { encounterId: 'e1' }, data: { data: { water_l: 2, hip_cm: 95.5 } } });
    // La nota no recibe un campo "form"
    expect(db.encounter.updateMany.mock.calls[0][0].data).toEqual({ startedAt: NOW });
  });

  it('rechaza valores inválidos y campos que no son de su versión, sin guardar', async () => {
    const { db, client } = mockDb({ encounter: row({ form: FORM }) });
    const error = await service.update(client, DOCTOR, 'e1', { form: { waist_cm: '5', otra: 1 } }).catch((e: BadRequestException) => e);
    expect((error as BadRequestException).getResponse()).toMatchObject({
      errors: expect.arrayContaining([{ path: 'form.waist_cm', message: 'Entre 20 y 250 cm' }]),
    });
    await expect(service.update(mockDb().client, DOCTOR, 'e1', { form: { waist_cm: 80 } })).rejects.toBeInstanceOf(BadRequestException);
    expect(db.$transaction).not.toHaveBeenCalled();
  });

  it('enfermería y quien no lee la especialidad no reciben las respuestas', async () => {
    await expect(service.get(mockDb({ encounter: row({ form: FORM }) }).client, DOCTOR, 'e1')).resolves.toMatchObject({ form: { version: 1, data: FORM.data } });
    await expect(service.get(mockDb({ encounter: row({ form: FORM }) }).client, NURSE, 'e1')).resolves.toMatchObject({ form: null });
    const psico = row({ form: FORM, providerId: 'otro', specialtyRecord: { ...row().specialtyRecord, specialty: PSICO } });
    const { client } = mockDb({ encounter: psico });
    expect(JSON.stringify([await service.listByPatient(client, ADMIN, 'p1'), await exportEncounters(client, 'p1', ADMIN)])).not.toContain('waist_cm');
  });
});

describe('EncountersService.cancel', () => {
  const CANCELLED = row({ status: 'CANCELLED', cancelledAt: NOW, appointmentId: null, appointment: null });

  it('el borrador se conserva cancelado y la cita queda libre para atenderse otra vez', async () => {
    const { db, client } = mockDb();
    await service.cancel(client, DOCTOR, 'e1', NOW);
    expect(db.encounter.updateMany).toHaveBeenCalledWith({
      where: { id: 'e1', status: 'DRAFT' }, data: { status: 'CANCELLED', cancelledAt: NOW, appointmentId: null },
    });
    expect(db.appointment.updateMany).toHaveBeenCalledWith({ where: { id: 'a1', status: 'IN_PROGRESS' }, data: { status: 'PENDING' } });
  });

  it('si el paciente ya había llegado, la cita regresa a En espera; sin cita no se toca ninguna', async () => {
    const arrived = mockDb({ encounter: row({ appointment: { id: 'a1', startsAt: NOW, status: 'IN_PROGRESS', arrivedAt: NOW } }) });
    await service.cancel(arrived.client, DOCTOR, 'e1', NOW);
    expect(arrived.db.appointment.updateMany.mock.calls[0][0].data).toEqual({ status: 'WAITING' });
    const walkIn = mockDb({ encounter: row({ appointmentId: null, appointment: null }) });
    await service.cancel(walkIn.client, DOCTOR, 'e1', NOW);
    expect(walkIn.db.appointment.updateMany).not.toHaveBeenCalled();
  });

  it('solo quien atiende, solo en borrador y sin documentos vigentes', async () => {
    expect(await codeOf(service.cancel(mockDb().client, ADMIN, 'e1'))).toBe('NOT_YOUR_ENCOUNTER');
    expect(await codeOf(service.cancel(mockDb({ encounter: row({ status: 'SIGNED', signedAt: NOW }) }).client, DOCTOR, 'e1'))).toBe('SIGNED');
    expect(await codeOf(service.cancel(mockDb({ encounter: CANCELLED }).client, DOCTOR, 'e1'))).toBe('ENCOUNTER_CANCELLED');
    const issued = mockDb();
    issued.db.clinicalDocument.count.mockResolvedValue(1);
    expect(await codeOf(service.cancel(issued.client, DOCTOR, 'e1'))).toBe('HAS_DOCUMENTS');
    expect(issued.db.clinicalDocument.count).toHaveBeenCalledWith({ where: { encounterId: 'e1', cancelledAt: null } });
    expect(issued.db.appointment.updateMany).not.toHaveBeenCalled();
  });

  it('si alguien la firmó a la vez, no se cancela', async () => {
    const { db, client } = mockDb();
    db.encounter.updateMany.mockResolvedValue({ count: 0 });
    expect(await codeOf(service.cancel(client, DOCTOR, 'e1'))).toBe('SIGNED');
    expect(db.appointment.updateMany).not.toHaveBeenCalled();
  });

  it('cancelada se puede leer, pero no cambiar, firmar ni corregir', async () => {
    await expect(service.get(mockDb({ encounter: CANCELLED }).client, DOCTOR, 'e1')).resolves.toMatchObject({
      status: 'CANCELLED', cancelledAt: NOW.toISOString(), can: { edit: false, recordVitals: false, amend: false },
    });
    const client = () => mockDb({ encounter: CANCELLED }).client;
    expect(await codeOf(service.update(client(), DOCTOR, 'e1', { plan: 'x' }))).toBe('ENCOUNTER_CANCELLED');
    expect(await codeOf(service.sign(client(), DOCTOR, 'e1'))).toBe('ENCOUNTER_CANCELLED');
    expect(await codeOf(service.addVitalSigns(client(), DOCTOR, 'e1', {} as never))).toBe('ENCOUNTER_CANCELLED');
    expect(await codeOf(service.addAddendum(client(), DOCTOR, 'e1', { reason: 'x', content: 'x' }))).toBe('NOT_SIGNED');
  });

  it('ya no cuenta en el expediente ni en los pacientes recientes', async () => {
    const { db, client } = mockDb();
    await service.listByPatient(client, DOCTOR, 'p1');
    await service.recentPatients(client, DOCTOR);
    const active = { status: { not: 'CANCELLED' } };
    expect(db.patientSpecialtyRecord.findMany.mock.calls[0][0]).toMatchObject({
      where: { encounters: { some: active } }, include: { encounters: { where: active }, _count: { select: { encounters: { where: active } } } },
    });
    expect(db.encounter.findMany.mock.calls[0][0].where).toMatchObject(active);
  });
});

describe('recentPatients', () => {
  const seen = (id: string, startedAt: string) => ({
    startedAt: new Date(startedAt), specialtyRecord: { patient: { id, firstName: id, lastName: 'Paz' } },
  });

  it('cada paciente una vez, con su última consulta, hasta cinco y solo de quien pregunta', async () => {
    const { db, client } = mockDb();
    db.encounter.findMany.mockResolvedValue([
      seen('p1', '2026-12-10T16:00:00Z'), seen('p2', '2026-12-09T16:00:00Z'), seen('p1', '2026-12-08T16:00:00Z'),
      ...['p3', 'p4', 'p5', 'p6'].map((id) => seen(id, '2026-12-07T16:00:00Z')),
    ]);
    const recent = await service.recentPatients(client, DOCTOR);
    expect(recent.map(({ id }) => id)).toEqual(['p1', 'p2', 'p3', 'p4', 'p5']);
    expect(recent[0].lastSeenAt).toBe('2026-12-10T16:00:00.000Z');
    expect(db.encounter.findMany.mock.calls[0][0].where).toMatchObject({ providerId: 'prov-doc', specialtyRecord: { patient: { deletedAt: null } } });
  });

  it('sin perfil de médico no hay pacientes', async () => {
    const { db, client } = mockDb();
    expect(await service.recentPatients(client, ADMIN)).toEqual([]);
    expect(db.encounter.findMany).not.toHaveBeenCalled();
  });
});

describe('frequentDiagnoses', () => {
  const used = (description: string, cie10Code: string | null = null) => ({ description, cie10Code });

  it('los más usados primero, sin repetir por acentos o mayúsculas, solo de consultas propias y firmadas', async () => {
    const { db, client } = mockDb();
    db.encounterDiagnosis.findMany.mockResolvedValue([
      used('Rinofaringitis', 'J00'), used('Hipertensión arterial', 'I10'), used('hipertension  arterial', 'I10'), used('Otitis'),
    ]);
    expect(await service.frequentDiagnoses(client, DOCTOR)).toEqual([
      { description: 'Hipertensión arterial', cie10Code: 'I10' }, { description: 'Rinofaringitis', cie10Code: 'J00' }, { description: 'Otitis', cie10Code: null },
    ]);
    expect(db.encounterDiagnosis.findMany.mock.calls[0][0].where).toEqual({ encounter: { providerId: 'prov-doc', status: 'SIGNED' } });
  });

  it('si alguna vez llevó código, no se ofrece sin él; con dos códigos, se ofrecen los dos', async () => {
    const { db, client } = mockDb();
    db.encounterDiagnosis.findMany.mockResolvedValue([used('Caries'), used('Caries'), used('Caries', 'K02.1'), used('Caries', 'K02.9')]);
    expect((await service.frequentDiagnoses(client, DOCTOR)).map(({ cie10Code }) => cie10Code)).toEqual(['K02.1', 'K02.9']);
  });

  it('sin perfil de médico no hay', async () => {
    const { db, client } = mockDb();
    expect(await service.frequentDiagnoses(client, ADMIN)).toEqual([]);
    expect(db.encounterDiagnosis.findMany).not.toHaveBeenCalled();
  });
});

const ALL_ROLES: UserRoleName[] = ['CLINIC_ADMIN', 'DOCTOR', 'RECEPTIONIST', 'ASSISTANT', 'NURSE', 'ACCOUNTANT'];
/** Debe coincidir con docs/arquitectura/autenticacion-y-permisos.md */
const ALLOWED = {
  listByPatient: ['CLINIC_ADMIN', 'DOCTOR', 'NURSE'], open: ['CLINIC_ADMIN', 'DOCTOR', 'NURSE'], get: ['CLINIC_ADMIN', 'DOCTOR', 'NURSE'],
  addVitalSigns: ['CLINIC_ADMIN', 'DOCTOR', 'NURSE'], removeVitalSigns: ['CLINIC_ADMIN', 'DOCTOR', 'NURSE'],
  recentPatients: ['CLINIC_ADMIN', 'DOCTOR'], frequentDiagnoses: ['CLINIC_ADMIN', 'DOCTOR'], update: ['CLINIC_ADMIN', 'DOCTOR'], sign: ['CLINIC_ADMIN', 'DOCTOR'], cancel: ['CLINIC_ADMIN', 'DOCTOR'], addAddendum: ['CLINIC_ADMIN', 'DOCTOR'],
} satisfies Record<string, UserRoleName[]>;

describe('EncountersController: permisos por rol', () => {
  const guard = new RolesGuard(new Reflector());
  const cases = (Object.keys(ALLOWED) as (keyof typeof ALLOWED)[]).flatMap((handler) =>
    ALL_ROLES.map((role) => [handler, role, (ALLOWED[handler] as UserRoleName[]).includes(role)] as const));

  it.each(cases)('%s con rol %s → permitido: %s', (handler, role, allowed) => {
    const ctx = {
      getHandler:   () => EncountersController.prototype[handler],
      getClass:     () => EncountersController,
      switchToHttp: () => ({ getRequest: () => ({ context: { user: { role } } }) }),
    } as unknown as ExecutionContext;
    if (allowed) expect(guard.canActivate(ctx)).toBe(true);
    else expect(() => guard.canActivate(ctx)).toThrow(ForbiddenException);
  });
});
