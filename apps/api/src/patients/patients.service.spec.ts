import { ConflictException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { Prisma, type PrismaClient } from '@medicalos/db';
import { PlanType } from '@medicalos/types';
import { PatientsService } from './patients.service';

const ID = '7d1f0c0e-2b4a-4c3e-9f3a-1a2b3c4d5e6f';
const row = {
  id: ID, firstName: 'Ana', lastName: 'Pérez', dateOfBirth: new Date('1990-05-17T00:00:00Z'), sex: 'FEMALE',
  curp: null, phone: '5512345678', email: null, consentGivenAt: new Date('2026-01-01T00:00:00Z'),
  remindersOptOutAt: null, deletedAt: null, createdAt: new Date('2026-01-01T00:00:00Z'), updatedAt: new Date('2026-01-01T00:00:00Z'),
  address: null, occupation: null, maritalStatus: null,
  emergencyContactName: 'Luis Pérez', emergencyContactRelationship: 'Esposo', emergencyContactPhone: '5598765432',
  medicalHistory: null, _count: { allergies: 0 },
};
const input = {
  firstName: 'Ana', lastName: 'Pérez', dateOfBirth: '1990-05-17', sex: 'FEMALE' as const,
  curp: null, phone: '5512345678', email: null, privacyConsent: true as const,
};

function mockDb() {
  const patient = {
    findMany:  jest.fn().mockResolvedValue([row]),
    findFirst: jest.fn().mockResolvedValue(row),
    count:     jest.fn().mockResolvedValue(1),
    create:    jest.fn().mockResolvedValue(row),
    update:    jest.fn().mockResolvedValue(row),
    findUnique: jest.fn(),
  };
  const empty = { findUnique: jest.fn().mockResolvedValue(null), findMany: jest.fn().mockResolvedValue([]) };
  return {
    db: { patient, patientMedicalHistory: empty, patientAllergy: empty, patientMedication: empty, encounter: empty, clinicalDocument: empty, charge: empty, provider: empty } as unknown as PrismaClient,
    patient,
  };
}

const viewer = { id: 'u-admin', role: 'CLINIC_ADMIN' as const };
const service = new PatientsService();

describe('PatientsService', () => {
  it('lista solo activos, pagina y busca palabras sin acentos', async () => {
    const { db, patient } = mockDb();
    const page = await service.list(db, { q: 'Gómez  ANA', page: 2, pageSize: 10 });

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

  it.each([['55 1234', '551234'], ['+52 55-1234-5678', '5512345678'], ['5678', '5678']])(
    'busca "%s" como teléfono', async (q, digits) => {
      const { db, patient } = mockDb();
      await service.list(db, { q, page: 1, pageSize: 20 });
      expect(patient.findMany.mock.calls[0][0].where.AND).toEqual([{ phone: { contains: digits } }]);
    },
  );

  it('guarda y actualiza el nombre de búsqueda normalizado', async () => {
    const { db, patient } = mockDb();
    await service.create(db, PlanType.PRO, { ...input, firstName: 'José Ángel', lastName: 'Núñez' });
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
    await service.create(db, PlanType.PRO, input);
    const { data } = patient.create.mock.calls[0][0];
    expect(data.consentGivenAt).toBeInstanceOf(Date);
    expect(data).not.toHaveProperty('privacyConsent');
    expect(data.dateOfBirth.toISOString()).toBe('1990-05-17T00:00:00.000Z');
  });

  it('respeta el límite de pacientes del plan', async () => {
    const { db, patient } = mockDb();
    patient.count.mockResolvedValueOnce(200);
    await expect(service.create(db, PlanType.STARTER, input)).rejects.toBeInstanceOf(ForbiddenException);
    expect(patient.create).not.toHaveBeenCalled();
  });

  it('traduce CURP duplicada a 409', async () => {
    const { db, patient } = mockDb();
    patient.create.mockRejectedValueOnce(
      new Prisma.PrismaClientKnownRequestError('dup', { code: 'P2002', clientVersion: 'test' }),
    );
    await expect(service.create(db, PlanType.PRO, input)).rejects.toBeInstanceOf(ConflictException);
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
    await service.create(db, PlanType.PRO, { ...input, remindersOptOut: true });
    await service.create(db, PlanType.PRO, input);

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

