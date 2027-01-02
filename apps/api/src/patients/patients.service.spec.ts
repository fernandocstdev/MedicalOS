import { ConflictException, NotFoundException } from '@nestjs/common';
import { Prisma, type PrismaClient } from '@medicalos/db';
import { patientStatusOf } from '@medicalos/types';
import type { StorageService } from '../storage/storage.service';
import { PatientsService } from './patients.service';

const ID = '7d1f0c0e-2b4a-4c3e-9f3a-1a2b3c4d5e6f';
const row = {
  id: ID, recordNumber: 12, tags: [], firstName: 'Ana', lastName: 'Pérez', dateOfBirth: new Date('1990-05-17T00:00:00Z'), sex: 'FEMALE',
  curp: null, phone: '5512345678', email: null, consentGivenAt: new Date('2026-01-01T00:00:00Z'),
  remindersOptOutAt: null, deletedAt: null, createdAt: new Date('2026-01-01T00:00:00Z'), updatedAt: new Date('2026-01-01T00:00:00Z'),
  address: null, occupation: null, maritalStatus: null, photoKey: null,
  emergencyContactName: 'Luis Pérez', emergencyContactRelationship: 'Esposo', emergencyContactPhone: '5598765432',
  medicalHistory: null, _count: { allergies: 0 },
};
const TZ = 'America/Mexico_City';
const input = {
  firstName: 'Ana', lastName: 'Pérez', dateOfBirth: '1990-05-17', sex: 'FEMALE' as const,
  curp: null, phone: '5512345678', email: null, privacyConsent: true as const,
};

function mockDb() {
  const patient = {
    // Sin parecidos al registrar; la lista lo sobrescribe
    findMany:  jest.fn().mockResolvedValue([]),
    findFirst: jest.fn().mockResolvedValue(row),
    count:     jest.fn().mockResolvedValue(1),
    create:    jest.fn().mockResolvedValue(row),
    update:    jest.fn().mockResolvedValue(row),
    findUnique: jest.fn(),
  };
  const patientTag = { count: jest.fn().mockResolvedValue(0) };
  const empty = { findUnique: jest.fn().mockResolvedValue(null), findMany: jest.fn().mockResolvedValue([]), count: jest.fn().mockResolvedValue(0) };
  // Visitas y citas por venir de la lista
  const $queryRaw = jest.fn().mockResolvedValue([]);
  return {
    db: { $queryRaw, patient, patientMedicalHistory: empty, patientAllergy: empty, patientMedication: empty, patientHistoryVersion: empty, patientTag, encounter: empty, clinicalDocument: empty, charge: empty, quote: empty, dentalChartEntry: empty, provider: empty, patientFile: empty } as unknown as PrismaClient,
    patient, patientTag, $queryRaw,
  };
}

const viewer = { id: 'u-admin', role: 'CLINIC_ADMIN' as const };
const storage = { enabled: true, downloadUrl: jest.fn().mockResolvedValue('https://archivos/foto') };
const service = new PatientsService(storage as unknown as StorageService);

describe('PatientsService', () => {
  it('lista solo activos, pagina y busca palabras sin acentos', async () => {
    const { db, patient } = mockDb();
    patient.findMany.mockResolvedValue([row]);
    const page = await service.list(db, TZ, { q: 'Gómez  ANA', page: 2, pageSize: 10 });

    const args = patient.findMany.mock.calls[0][0];
    expect(args.skip).toBe(10);
    expect(args.where.deletedAt).toBeNull();
    expect(args.where.AND).toEqual([
      { OR: [{ searchName: { contains: 'gomez' } }] },
      { OR: [{ searchName: { contains: 'ana' } }] },
    ]);
    expect(args.select).not.toHaveProperty('curp');
    expect(page.items[0].dateOfBirth).toBe('1990-05-17');
  });

  it.each([
    ['55 1234',          [{ phone: { contains: '551234' } }]],
    ['+52 55-1234-5678', [{ phone: { contains: '5512345678' } }]],
    ['5512345678',       [{ phone: { contains: '5512345678' } }]],
    ['5678',             [{ recordNumber: 5678 }, { phone: { contains: '5678' } }]],
    ['00012',            [{ recordNumber: 12 }, { phone: { contains: '00012' } }]],
    ['12',               [{ recordNumber: 12 }]],
  ])(
    'busca "%s" por teléfono o número de expediente', async (q, or) => {
      const { db, patient } = mockDb();
      await service.list(db, TZ, { q, page: 1, pageSize: 20 });
      expect(patient.findMany.mock.calls[0][0].where.AND).toEqual([{ OR: or }]);
    },
  );

  it('con "@" busca en el correo; con datos mínimos, solo el correo completo', async () => {
    const { db, patient } = mockDb();
    await service.list(db, TZ, { q: 'Gómez ANA@Correo', page: 1, pageSize: 20 });
    await service.list(db, TZ, { q: 'ana@correo.mx', page: 1, pageSize: 20 }, false);
    const [full, minimal] = patient.findMany.mock.calls.map(([args]) => args.where.AND);
    expect(full).toEqual([{ OR: [{ searchName: { contains: 'gomez' } }] }, { email: { contains: 'ana@correo' } }]);
    expect(minimal).toEqual([{ email: 'ana@correo.mx' }]);
  });

  it('con "#" busca solo el número de expediente', async () => {
    const { db, patient } = mockDb();
    await service.list(db, TZ, { q: '#5678', page: 1, pageSize: 20 });
    expect(patient.findMany.mock.calls[0][0].where.AND).toEqual([{ recordNumber: 5678 }]);
  });

  it('filtra por etiqueta, sexo y fecha de registro en la zona de la clínica', async () => {
    const { db, patient } = mockDb();
    await service.list(db, TZ, { page: 1, pageSize: 20, sex: 'FEMALE', tagId: 't1', registeredFrom: '2026-12-01', registeredTo: '2026-12-15' });
    expect(patient.findMany.mock.calls[0][0].where).toMatchObject({
      sex: 'FEMALE', tags: { some: { id: 't1' } },
      createdAt: { gte: new Date('2026-12-01T06:00:00Z'), lt: new Date('2026-12-16T06:00:00Z') },
    });
  });

  it('a quien no abre fichas no le da etiquetas, fotografía ni estatus, ni deja filtrar por etiqueta', async () => {
    const { db, patient, $queryRaw } = mockDb();
    patient.findMany.mockResolvedValue([{ ...row, photoKey: 'patients/c1/p1/photo/x', tags: [{ id: 't1', name: 'VIP' }] }]);
    const page = await service.list(db, TZ, { page: 1, pageSize: 20, tagId: 't1' }, false);
    expect(page.items[0]).toMatchObject({ tags: [], photoUrl: null, status: null });
    expect(page.items[0]).not.toHaveProperty('photoKey');
    expect(patient.findMany.mock.calls[0][0].where).not.toHaveProperty('tags');
    expect($queryRaw).not.toHaveBeenCalled();
  });

  it('da el enlace de la fotografía y el estatus de cada paciente, sin la ubicación del archivo', async () => {
    const { db, patient, $queryRaw } = mockDb();
    const createdAt = new Date();
    patient.findMany.mockResolvedValue([
      { ...row, id: 'p1', createdAt, photoKey: 'patients/c1/p1/photo/x' }, { ...row, id: 'p2', createdAt }, { ...row, id: 'p3', createdAt: new Date('2020-01-01') },
    ]);
    $queryRaw.mockResolvedValue([{ id: 'p1', lastVisitAt: new Date(), hasUpcoming: false }]);
    const { items } = await service.list(db, TZ, { page: 1, pageSize: 20 });
    expect(items.map(({ id, photoUrl, status }) => [id, photoUrl, status])).toEqual([
      ['p1', 'https://archivos/foto', 'ACTIVE'], ['p2', null, 'NEW'], ['p3', null, 'INACTIVE'],
    ]);
    expect(items[0]).not.toHaveProperty('photoKey');
    // Una consulta cancelada no es una visita
    expect($queryRaw.mock.calls[0][0].join('?')).toContain("e.status <> 'CANCELLED'");
  });

  it.each([
    ['se le atendió hace menos de un año',             '2020-01-01', '2026-01-10', false, 'ACTIVE'],
    ['se le atendió hace más de un año',               '2020-01-01', '2025-11-30', false, 'INACTIVE'],
    ['se le atendió hace mucho, pero ya tiene cita',   '2020-01-01', '2021-05-01', true,  'ACTIVE'],
    ['acaba de registrarse',                           '2026-12-01', null,         false, 'NEW'],
    ['se registró hace mucho y tiene su primera cita', '2020-01-01', null,         true,  'NEW'],
    ['se registró hace mucho y nunca vino',            '2020-01-01', null,         false, 'INACTIVE'],
  ] as const)('estatus: %s', (_case, createdAt, lastVisitAt, hasUpcoming, status) => {
    const activity = { createdAt: new Date(createdAt), lastVisitAt: lastVisitAt && new Date(lastVisitAt), hasUpcoming };
    expect(patientStatusOf(activity, new Date('2026-12-23T18:00:00Z'))).toBe(status);
  });

  it('avisa si hay pacientes parecidos, y registra si ya se revisaron', async () => {
    const { db, patient } = mockDb();
    patient.findMany.mockResolvedValueOnce([row]);
    const error = await service.create(db, input).catch((e: unknown) => e);
    expect((error as ConflictException).getResponse()).toMatchObject({
      code: 'POSSIBLE_DUPLICATE', patients: [{ id: ID, recordNumber: 12, dateOfBirth: '1990-05-17' }],
    });
    expect(patient.create).not.toHaveBeenCalled();

    const dateOfBirth = new Date('1990-05-17T00:00:00Z');
    await service.create(db, { ...input, ignoreDuplicates: [ID] });
    expect(patient.findMany.mock.calls[1][0].where).toEqual({
      deletedAt: null, id: { notIn: [ID] },
      OR: [
        { searchName: 'ana perez', dateOfBirth }, { searchName: 'ana perez', phone: '5512345678' }, { dateOfBirth, phone: '5512345678' },
      ],
    });
    expect(patient.create.mock.calls[0][0].data).not.toHaveProperty('ignoreDuplicates');
  });

  it('reemplaza las etiquetas, y rechaza una que ya no existe', async () => {
    const { db, patient, patientTag } = mockDb();
    patientTag.count.mockResolvedValueOnce(1);
    await service.update(db, ID, { tagIds: ['t1', 't1'] });
    expect(patient.update.mock.calls[0][0].data).toEqual({ tags: { set: [{ id: 't1' }] } });

    await service.update(db, ID, { tagIds: [] });
    expect(patient.update.mock.calls[1][0].data).toEqual({ tags: { set: [] } });

    const error = await service.update(db, ID, { tagIds: ['t9'] }).catch((e: unknown) => e);
    expect((error as ConflictException).getResponse()).toMatchObject({ code: 'TAG_NOT_FOUND' });
  });

  it('guarda y actualiza el nombre de búsqueda normalizado', async () => {
    const { db, patient } = mockDb();
    await service.create(db, { ...input, firstName: 'José Ángel', lastName: 'Núñez' });
    expect(patient.create.mock.calls[0][0].data.searchName).toBe('jose angel nunez');

    await service.update(db, ID, { lastName: 'Muñoz' });
    expect(patient.update.mock.calls[0][0].data.searchName).toBe('ana munoz');

    await service.update(db, ID, { phone: '5500000000' });
    expect(patient.update.mock.calls[1][0].data).not.toHaveProperty('searchName');
  });

  it('responde 404 para pacientes inexistentes o dados de baja', async () => {
    const { db, patient } = mockDb();
    patient.findFirst.mockResolvedValueOnce(null);
    await expect(service.get(db, ID)).rejects.toBeInstanceOf(NotFoundException);
    expect(patient.findFirst.mock.calls[0][0].where).toEqual({ id: ID, deletedAt: null });
  });

  it('al crear registra la fecha de consentimiento y no guarda el flag', async () => {
    const { db, patient } = mockDb();
    await service.create(db, input);
    const { data } = patient.create.mock.calls[0][0];
    expect(data.consentGivenAt).toBeInstanceOf(Date);
    expect(data).not.toHaveProperty('privacyConsent');
    expect(data.dateOfBirth.toISOString()).toBe('1990-05-17T00:00:00.000Z');
  });

  it('traduce CURP duplicada a 409', async () => {
    const { db, patient } = mockDb();
    patient.create.mockRejectedValueOnce(
      new Prisma.PrismaClientKnownRequestError('dup', { code: 'P2002', clientVersion: 'test' }),
    );
    await expect(service.create(db, input)).rejects.toBeInstanceOf(ConflictException);
  });

  it('la baja es lógica', async () => {
    const { db, patient } = mockDb();
    await service.remove(db, ID);
    expect(patient.update).toHaveBeenCalledWith({ where: { id: ID }, data: { deletedAt: expect.any(Date) } });
  });
});

describe('PatientsService: oposición a recordatorios', () => {
  it('al registrar guarda desde cuándo se opone, o null si no', async () => {
    const { db, patient } = mockDb();
    await service.create(db, { ...input, remindersOptOut: true });
    await service.create(db, input);

    expect(patient.create.mock.calls[0][0].data.remindersOptOutAt).toBeInstanceOf(Date);
    expect(patient.create.mock.calls[1][0].data.remindersOptOutAt).toBeNull();
    expect(patient.create.mock.calls[0][0].data).not.toHaveProperty('remindersOptOut');
  });

  it('al editar conserva la fecha original, la quita al retirar la oposición y no la toca si no viene', async () => {
    const since = new Date('2026-03-01T00:00:00Z');
    const { db, patient } = mockDb();
    patient.findFirst.mockResolvedValue({ ...row, remindersOptOutAt: since });

    await service.update(db, ID, { remindersOptOut: true });
    await service.update(db, ID, { remindersOptOut: false });
    await service.update(db, ID, { phone: '5599999999' });

    expect(patient.update.mock.calls[0][0].data.remindersOptOutAt).toEqual(since);
    expect(patient.update.mock.calls[1][0].data.remindersOptOutAt).toBeNull();
    expect(patient.update.mock.calls[2][0].data).not.toHaveProperty('remindersOptOutAt');
  });
});

describe('PatientsService: fotografía', () => {
  it('da un enlace temporal solo si tiene fotografía y hay almacenamiento', async () => {
    const { db, patient } = mockDb();
    await expect(service.get(db, ID)).resolves.toMatchObject({ hasPhoto: false, photoUrl: null });
    patient.findFirst.mockResolvedValue({ ...row, photoKey: 'patients/t/p/photo/1' });
    await expect(service.get(db, ID)).resolves.toMatchObject({ hasPhoto: true, photoUrl: 'https://archivos/foto' });
    const disabled = new PatientsService({ ...storage, enabled: false } as unknown as StorageService);
    await expect(disabled.get(db, ID)).resolves.toMatchObject({ hasPhoto: true, photoUrl: null });
  });

  it('nunca expone la ubicación del archivo', async () => {
    const { db, patient } = mockDb();
    patient.findFirst.mockResolvedValue({ ...row, photoKey: 'patients/t/p/photo/1' });
    expect(JSON.stringify(await service.get(db, ID))).not.toContain('patients/t');
  });
});

describe('PatientsService.export', () => {
  const tenant = { name: 'Clínica Demo', legalName: 'Clínica Demo S.C.' };
  const NOW = new Date('2026-12-08T18:00:00Z');

  it('incluye datos, citas y solicitudes ARCO, también de un paciente dado de baja', async () => {
    const { db, patient } = mockDb();
    patient.findUnique.mockResolvedValue({
      ...row,
      deletedAt: new Date('2026-06-01T00:00:00Z'),
      appointments: [{
        startsAt: new Date('2026-05-04T15:00:00Z'), endsAt: new Date('2026-05-04T15:30:00Z'), status: 'COMPLETED',
        reason: 'Revisión', cancelledAt: null, cancellationReason: null,
        provider: { specialty: 'Pediatría', user: { firstName: 'Luis', lastName: 'Gómez' } },
      }],
      arcoRequests: [{ type: 'ACCESS', status: 'PENDING', receivedOn: new Date('2026-12-07T00:00:00Z'), resolvedAt: null }],
    });

    const result = await service.export(db, tenant, ID, viewer, NOW);

    expect(patient.findUnique.mock.calls[0][0].where).toEqual({ id: ID });
    expect(result.generatedAt).toBe(NOW.toISOString());
    expect(result.clinic).toEqual(tenant);
    expect(result.patient).toMatchObject({ id: ID, deletedAt: '2026-06-01T00:00:00.000Z', remindersOptOutAt: null });
    expect(result.appointments).toEqual([expect.objectContaining({
      status: 'COMPLETED', provider: { firstName: 'Luis', lastName: 'Gómez', specialty: 'Pediatría' },
    })]);
    expect(result.arcoRequests).toEqual([{ type: 'ACCESS', status: 'PENDING', receivedOn: '2026-12-07', resolvedAt: null }]);
    expect(result.encounters).toEqual([]);
    expect(result.medical).toEqual({ history: null, allergyStatus: 'UNKNOWN', medicationStatus: 'UNKNOWN', allergies: [], medications: [] });
  });

  it('404 si el paciente no existe', async () => {
    const { db, patient } = mockDb();
    patient.findUnique.mockResolvedValue(null);
    await expect(service.export(db, tenant, ID, viewer)).rejects.toThrow(NotFoundException);
  });
});

describe('PatientsService: ficha ampliada', () => {
  it('devuelve el contacto de emergencia y la alerta de alergias sin el detalle', async () => {
    const { db, patient } = mockDb();
    await expect(service.get(db, ID)).resolves.toMatchObject({
      emergencyContact: { name: 'Luis Pérez', relationship: 'Esposo', phone: '5598765432' },
      allergyStatus: 'UNKNOWN',
    });
    patient.findFirst.mockResolvedValue({ ...row, _count: { allergies: 2 } });
    await expect(service.get(db, ID)).resolves.toMatchObject({ allergyStatus: 'HAS' });
    patient.findFirst.mockResolvedValue({ ...row, medicalHistory: { noKnownAllergies: true } });
    await expect(service.get(db, ID)).resolves.toMatchObject({ allergyStatus: 'NONE' });
    expect(patient.findFirst.mock.calls[0][0].include._count).toEqual({ select: { allergies: { where: { removedAt: null } } } });
  });
});

