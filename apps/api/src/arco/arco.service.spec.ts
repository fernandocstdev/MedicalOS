import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import type { PrismaClient } from '@medicalos/db';
import { ArcoService } from './arco.service';

const TZ      = 'America/Mexico_City';
const ID      = '22222222-2b4a-4c3e-9f3a-1a2b3c4d5e6f';
const PATIENT = '11111111-2b4a-4c3e-9f3a-1a2b3c4d5e6f';
const USER    = '33333333-2b4a-4c3e-9f3a-1a2b3c4d5e6f';
/** Martes 8 de diciembre de 2026, 23:30 en Ciudad de México (ya es día 9 en UTC) */
const NOW     = new Date('2026-12-09T05:30:00Z');

const person = { id: USER, firstName: 'Fernanda', lastName: 'Ruiz' };
const row = (overrides: Record<string, unknown> = {}) => ({
  id: ID, patientId: PATIENT, type: 'ACCESS', status: 'PENDING',
  receivedOn: new Date('2026-12-08T00:00:00Z'), dueOn: new Date('2027-01-06T00:00:00Z'),
  description: 'Copia de mis datos', response: null, resolvedAt: null, createdAt: NOW,
  patient: { id: PATIENT, firstName: 'Ana', lastName: 'Pérez', deletedAt: null },
  createdBy: person, resolvedBy: null,
  ...overrides,
});

function mockDb() {
  const arcoRequest = {
    findMany:   jest.fn().mockResolvedValue([row()]),
    findUnique: jest.fn().mockResolvedValue(row()),
    create:     jest.fn().mockImplementation(({ data }) => Promise.resolve(row(data))),
    updateMany: jest.fn().mockResolvedValue({ count: 1 }),
  };
  const patient = { findUnique: jest.fn().mockResolvedValue({ id: PATIENT }) };
  return { db: { arcoRequest, patient } as unknown as PrismaClient, arcoRequest, patient };
}

const service = new ArcoService();
const input = { patientId: PATIENT, type: 'ACCESS' as const, receivedOn: '2026-12-08', description: 'Copia de mis datos' };

describe('ArcoService.create', () => {
  it('calcula la fecha límite en días hábiles y guarda quién la registró', async () => {
    const { db, arcoRequest } = mockDb();
    const created = await service.create(db, TZ, USER, input, NOW);

    const data = arcoRequest.create.mock.calls[0][0].data;
    // 20 días hábiles desde el 8 de diciembre: sin fines de semana, 25 de diciembre ni 1 de enero
    expect(data.dueOn).toEqual(new Date('2027-01-07T00:00:00Z'));
    expect(data.receivedOn).toEqual(new Date('2026-12-08T00:00:00Z'));
    expect(data.createdById).toBe(USER);
    expect(created).toMatchObject({ receivedOn: '2026-12-08', status: 'PENDING', patient: { deleted: false } });
  });

  it('usa el día local de la clínica para rechazar fechas futuras', async () => {
    const { db } = mockDb();
    // En UTC ya es 9, pero en la clínica sigue siendo 8: el 9 es futuro
    await expect(service.create(db, TZ, USER, { ...input, receivedOn: '2026-12-09' }, NOW)).rejects.toThrow(BadRequestException);
  });

  it('404 si el paciente no existe; acepta pacientes dados de baja', async () => {
    const { db, patient } = mockDb();
    expect(patient.findUnique).not.toHaveBeenCalled();
    await service.create(db, TZ, USER, input, NOW);
    expect(patient.findUnique.mock.calls[0][0].where).toEqual({ id: PATIENT });

    patient.findUnique.mockResolvedValue(null);
    await expect(service.create(db, TZ, USER, input, NOW)).rejects.toThrow(NotFoundException);
  });
});

describe('ArcoService.resolve', () => {
  it('resuelve solo si sigue pendiente y guarda quién y cuándo', async () => {
    const { db, arcoRequest } = mockDb();
    await service.resolve(db, ID, USER, { status: 'COMPLETED', response: 'Se entregó copia' }, NOW);

    expect(arcoRequest.updateMany).toHaveBeenCalledWith({
      where: { id: ID, status: 'PENDING' },
      data:  { status: 'COMPLETED', response: 'Se entregó copia', resolvedAt: NOW, resolvedById: USER },
    });
  });

  it('409 ALREADY_RESOLVED si ya se había resuelto; 404 si no existe', async () => {
    const { db, arcoRequest } = mockDb();
    arcoRequest.updateMany.mockResolvedValue({ count: 0 });
    const attempt = service.resolve(db, ID, USER, { status: 'DENIED', response: 'x' }, NOW);
    await expect(attempt).rejects.toThrow(ConflictException);
    await attempt.catch((error: ConflictException) => expect(error.getResponse()).toMatchObject({ code: 'ALREADY_RESOLVED' }));

    arcoRequest.findUnique.mockResolvedValue(null);
    await expect(service.resolve(db, ID, USER, { status: 'DENIED', response: 'x' }, NOW)).rejects.toThrow(NotFoundException);
  });
});

describe('ArcoService.list', () => {
  it('pendientes primero por fecha límite y marca a los pacientes dados de baja', async () => {
    const { db, arcoRequest } = mockDb();
    arcoRequest.findMany.mockResolvedValue([row({ patient: { id: PATIENT, firstName: 'Ana', lastName: 'Pérez', deletedAt: NOW } })]);
    const [item] = await service.list(db, { status: 'PENDING' });

    expect(arcoRequest.findMany.mock.calls[0][0]).toMatchObject({
      where:   { status: 'PENDING' },
      orderBy: [{ status: 'asc' }, { dueOn: 'asc' }, { createdAt: 'desc' }],
    });
    expect(item.patient).toEqual({ id: PATIENT, firstName: 'Ana', lastName: 'Pérez', deleted: true });
  });
});
