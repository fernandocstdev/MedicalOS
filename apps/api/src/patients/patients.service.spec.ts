import { ConflictException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { Prisma, type PrismaClient } from '@medicalos/db';
import { PlanType } from '@medicalos/types';
import { PatientsService } from './patients.service';

const ID = '7d1f0c0e-2b4a-4c3e-9f3a-1a2b3c4d5e6f';
const row = {
  id: ID, firstName: 'Ana', lastName: 'Pérez', dateOfBirth: new Date('1990-05-17T00:00:00Z'), sex: 'FEMALE',
  curp: null, phone: '5512345678', email: null, consentGivenAt: new Date('2026-01-01T00:00:00Z'),
  deletedAt: null, createdAt: new Date('2026-01-01T00:00:00Z'), updatedAt: new Date('2026-01-01T00:00:00Z'),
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
  };
  return { db: { patient } as unknown as PrismaClient, patient };
}

const service = new PatientsService();

describe('PatientsService', () => {
  it('lista solo activos, pagina y busca cada palabra en nombre/apellido/teléfono', async () => {
    const { db, patient } = mockDb();
    const page = await service.list(db, { q: 'ana 5512', page: 2, pageSize: 10 });

    const args = patient.findMany.mock.calls[0][0];
    expect(args.skip).toBe(10);
    expect(args.where.deletedAt).toBeNull();
    expect(args.where.AND).toHaveLength(2);
    expect(args.where.AND[1].OR).toContainEqual({ phone: { startsWith: '5512' } });
    expect(args.select).not.toHaveProperty('curp');
    expect(page.items[0].dateOfBirth).toBe('1990-05-17');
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
