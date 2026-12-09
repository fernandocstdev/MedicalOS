import { ConflictException, ForbiddenException, NotFoundException, type ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { PrismaClient } from '@medicalos/db';
import type { UserRoleName } from '@medicalos/types';
import { RolesGuard } from '../auth/roles.guard';
import { MedicalRecordService } from './medical-record';
import { MedicalRecordController } from './medical-record.controller';

const PATIENT = '7d1f0c0e-2b4a-4c3e-9f3a-1a2b3c4d5e6f';
const USER    = 'u1';
const created = new Date('2026-12-01T10:00:00Z');

function mockDb(options: { patient?: object | null; activeAllergies?: number; activeMedications?: number } = {}) {
  const db = {
    patient:               { findFirst: jest.fn().mockResolvedValue('patient' in options ? options.patient : { id: PATIENT }) },
    patientMedicalHistory: {
      findUnique: jest.fn().mockResolvedValue(null),
      upsert:     jest.fn().mockResolvedValue({}),
      updateMany: jest.fn().mockReturnValue('history.updateMany'),
    },
    patientAllergy: {
      findMany:   jest.fn().mockResolvedValue([]),
      count:      jest.fn().mockResolvedValue(options.activeAllergies ?? 0),
      create:     jest.fn().mockReturnValue('allergy.create'),
      updateMany: jest.fn().mockResolvedValue({ count: 1 }),
    },
    patientMedication: {
      findMany:   jest.fn().mockResolvedValue([]),
      count:      jest.fn().mockResolvedValue(options.activeMedications ?? 0),
      create:     jest.fn().mockReturnValue('medication.create'),
      updateMany: jest.fn().mockResolvedValue({ count: 1 }),
    },
    $transaction: jest.fn().mockResolvedValue([]),
  };
  return { db, client: db as unknown as PrismaClient };
}

const service = new MedicalRecordService();

describe('MedicalRecordService', () => {
  it('arma la ficha médica: estados de alergias y medicamentos, y quién actualizó', async () => {
    const { db, client } = mockDb();
    db.patientMedicalHistory.findUnique.mockResolvedValue({
      patientId: PATIENT, bloodType: 'O_POS', noKnownAllergies: false, noCurrentMedications: true, familyHistory: 'DM2 madre',
      updatedById: USER, updatedAt: created, updatedBy: { firstName: 'Ana', lastName: 'Ruiz' },
    });
    db.patientAllergy.findMany.mockResolvedValue([{
      id: 'a1', substance: 'Penicilina', category: 'MEDICATION', reaction: 'Urticaria', severity: 'MODERATE',
      createdAt: created, removedAt: null, createdBy: { firstName: 'Ana', lastName: 'Ruiz' },
    }]);

    const record = await service.get(client, PATIENT);

    expect(record).toMatchObject({
      history: { bloodType: 'O_POS', familyHistory: 'DM2 madre', updatedBy: { firstName: 'Ana', lastName: 'Ruiz' } },
      allergyStatus: 'HAS', medicationStatus: 'NONE',
      allergies: [{ id: 'a1', substance: 'Penicilina', createdAt: created.toISOString() }],
    });
    expect(record.history).not.toHaveProperty('patientId');
    expect(record.allergies[0]).not.toHaveProperty('removedAt');
    expect(db.patientAllergy.findMany.mock.calls[0][0].where).toEqual({ patientId: PATIENT, removedAt: null });
  });

  it('404 si el paciente no existe o está dado de baja', async () => {
    const { client } = mockDb({ patient: null });
    await expect(service.get(client, PATIENT)).rejects.toBeInstanceOf(NotFoundException);
  });

  it('guarda los antecedentes con quién los actualizó', async () => {
    const { db, client } = mockDb();
    await service.updateHistory(client, PATIENT, USER, { bloodType: 'A_NEG', smoking: 'FORMER' });
    expect(db.patientMedicalHistory.upsert).toHaveBeenCalledWith({
      where:  { patientId: PATIENT },
      create: { patientId: PATIENT, bloodType: 'A_NEG', smoking: 'FORMER', updatedById: USER },
      update: { bloodType: 'A_NEG', smoking: 'FORMER', updatedById: USER },
    });
  });

  it('no deja marcar "niega alergias" ni "sin medicamentos" si hay registros vigentes', async () => {
    const withAllergies = mockDb({ activeAllergies: 1 });
    const error = await service.updateHistory(withAllergies.client, PATIENT, USER, { noKnownAllergies: true }).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ConflictException);
    expect((error as ConflictException).getResponse()).toMatchObject({ code: 'HAS_ALLERGIES' });

    const withMedications = mockDb({ activeMedications: 2 });
    await expect(service.updateHistory(withMedications.client, PATIENT, USER, { noCurrentMedications: true }))
      .rejects.toBeInstanceOf(ConflictException);
    expect(withMedications.db.patientMedicalHistory.upsert).not.toHaveBeenCalled();
  });

  it('registrar una alergia apaga "niega alergias" en la misma transacción', async () => {
    const { db, client } = mockDb();
    await service.addAllergy(client, PATIENT, USER, { substance: 'Nuez', category: 'FOOD', reaction: null, severity: 'SEVERE' });
    expect(db.patientAllergy.create).toHaveBeenCalledWith({ data: {
      patientId: PATIENT, substance: 'Nuez', category: 'FOOD', reaction: null, severity: 'SEVERE', createdById: USER,
    } });
    expect(db.patientMedicalHistory.updateMany).toHaveBeenCalledWith({
      where: { patientId: PATIENT, noKnownAllergies: true }, data: { noKnownAllergies: false, updatedById: USER },
    });
    expect(db.$transaction).toHaveBeenCalledWith(['allergy.create', 'history.updateMany']);
  });

  it('registrar un medicamento apaga "sin medicamentos"', async () => {
    const { db, client } = mockDb();
    await service.addMedication(client, PATIENT, USER, { name: 'Metformina', dosage: '850 mg c/12 h' });
    expect(db.$transaction).toHaveBeenCalledWith(['medication.create', 'history.updateMany']);
  });

  it('quitar no borra: marca removed_at y quién, solo si sigue vigente y es de este paciente', async () => {
    const { db, client } = mockDb();
    await service.removeAllergy(client, PATIENT, 'a1', USER);
    expect(db.patientAllergy.updateMany).toHaveBeenCalledWith({
      where: { id: 'a1', patientId: PATIENT, removedAt: null },
      data:  { removedAt: expect.any(Date), removedById: USER },
    });

    db.patientMedication.updateMany.mockResolvedValue({ count: 0 });
    await expect(service.removeMedication(client, PATIENT, 'm9', USER)).rejects.toBeInstanceOf(NotFoundException);
  });

  it('la exportación ARCO incluye lo quitado con su fecha', async () => {
    const { db, client } = mockDb();
    const { readMedicalRecord } = await import('./medical-record');
    db.patientMedication.findMany.mockResolvedValue([{
      id: 'm1', name: 'Losartán', dosage: null, createdAt: created, removedAt: created, createdBy: null,
    }]);
    const record = await readMedicalRecord(client, PATIENT, { includeRemoved: true });
    expect(db.patientMedication.findMany.mock.calls[0][0].where).toEqual({ patientId: PATIENT });
    expect(record.medications[0]).toMatchObject({ removedAt: created.toISOString() });
    expect(record.medicationStatus).toBe('UNKNOWN');
  });
});

type Handler = 'get' | 'updateHistory' | 'addAllergy' | 'removeAllergy' | 'addMedication' | 'removeMedication';
const ALL_ROLES: UserRoleName[] = ['CLINIC_ADMIN', 'DOCTOR', 'RECEPTIONIST', 'ASSISTANT', 'NURSE', 'ACCOUNTANT'];
/** Debe coincidir con docs/arquitectura/autenticacion-y-permisos.md */
const ALLOWED: UserRoleName[] = ['CLINIC_ADMIN', 'DOCTOR', 'NURSE'];
const HANDLERS: Handler[] = ['get', 'updateHistory', 'addAllergy', 'removeAllergy', 'addMedication', 'removeMedication'];

describe('MedicalRecordController: permisos por rol', () => {
  const guard = new RolesGuard(new Reflector());
  const cases = HANDLERS.flatMap((handler) => ALL_ROLES.map((role) => [handler, role, ALLOWED.includes(role)] as const));

  it.each(cases)('%s con rol %s → permitido: %s', (handler, role, allowed) => {
    const request = { context: { user: { role } } };
    const ctx = {
      getHandler:   () => MedicalRecordController.prototype[handler],
      getClass:     () => MedicalRecordController,
      switchToHttp: () => ({ getRequest: () => request }),
    } as unknown as ExecutionContext;
    if (allowed) expect(guard.canActivate(ctx)).toBe(true);
    else expect(() => guard.canActivate(ctx)).toThrow(ForbiddenException);
  });
});
