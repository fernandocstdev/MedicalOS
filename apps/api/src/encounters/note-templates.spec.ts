import { ConflictException, ForbiddenException, NotFoundException, type ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Prisma, type PrismaClient } from '@medicalos/db';
import type { UserRoleName } from '@medicalos/types';
import { RolesGuard } from '../auth/roles.guard';
import { NoteTemplatesController } from './note-templates.controller';
import { NoteTemplatesService } from './note-templates.service';

const DOCTOR = { id: 'u-doc', role: 'DOCTOR' as const };
const ADMIN  = { id: 'u-admin', role: 'CLINIC_ADMIN' as const };
const input  = { name: 'Control', plan: 'Reposo' };

function setup() {
  const db = {
    provider: { findUnique: jest.fn().mockImplementation(({ where }) => Promise.resolve(where.userId === 'u-doc' ? { id: 'prov-doc', specialtyId: 's1' } : null)) },
    noteTemplate: {
      findMany: jest.fn().mockResolvedValue([]), count: jest.fn().mockResolvedValue(0), create: jest.fn().mockResolvedValue({ id: 't1' }),
      updateMany: jest.fn().mockResolvedValue({ count: 1 }), deleteMany: jest.fn().mockResolvedValue({ count: 1 }), findUniqueOrThrow: jest.fn().mockResolvedValue({ id: 't1' }),
    },
  };
  return { db: db.noteTemplate, client: db as unknown as PrismaClient };
}
const service = new NoteTemplatesService();
const codeOf = (promise: Promise<unknown>) => promise.then(() => null, (error) => error.getResponse().code);

describe('NoteTemplatesService', () => {
  it('lista, cambia y borra solo las propias', async () => {
    const { db, client } = setup();
    await service.list(client, DOCTOR);
    await service.replace(client, DOCTOR, 't1', input);
    await service.remove(client, DOCTOR, 't1');
    expect(db.findMany.mock.calls[0][0].where).toEqual({ providerId: 'prov-doc' });
    for (const call of [db.updateMany.mock.calls[0][0], db.deleteMany.mock.calls[0][0]]) expect(call.where).toEqual({ id: 't1', providerId: 'prov-doc' });
  });

  it('la de otra persona no existe', async () => {
    const { db, client } = setup();
    db.updateMany.mockResolvedValue({ count: 0 });
    db.deleteMany.mockResolvedValue({ count: 0 });
    await expect(service.replace(client, DOCTOR, 't9', input)).rejects.toThrow(NotFoundException);
    await expect(service.remove(client, DOCTOR, 't9')).rejects.toThrow(NotFoundException);
  });

  it('reemplazar vacía lo que no se envía', async () => {
    const { db, client } = setup();
    await service.replace(client, DOCTOR, 't1', input);
    expect(db.updateMany.mock.calls[0][0].data).toEqual({ name: 'Control', currentIllness: null, physicalExam: null, plan: 'Reposo', prognosis: null });
  });

  it('avisa si el nombre se repite o ya no caben más', async () => {
    const { db, client } = setup();
    db.create.mockRejectedValue(new Prisma.PrismaClientKnownRequestError('dup', { code: 'P2002', clientVersion: '5' }));
    expect(await codeOf(service.create(client, DOCTOR, input))).toBe('NAME_TAKEN');
    db.count.mockResolvedValue(50);
    await expect(service.create(client, DOCTOR, input)).rejects.toThrow(ConflictException);
    expect(await codeOf(service.create(client, DOCTOR, input))).toBe('TEMPLATE_LIMIT');
  });

  it('sin perfil de médico no tiene', async () => {
    const { db, client } = setup();
    expect(await service.list(client, ADMIN)).toEqual([]);
    expect(await codeOf(service.create(client, ADMIN, input))).toBe('NO_PROVIDER_PROFILE');
    expect(db.create).not.toHaveBeenCalled();
  });
});

/** Debe coincidir con docs/arquitectura/autenticacion-y-permisos.md */
it.each(['list', 'create', 'replace', 'remove'] as const)('permisos: %s', (handler) => {
  const guard = new RolesGuard(new Reflector());
  for (const role of ['CLINIC_ADMIN', 'DOCTOR', 'RECEPTIONIST', 'ASSISTANT', 'NURSE', 'ACCOUNTANT'] as UserRoleName[]) {
    const ctx = {
      getHandler: () => NoteTemplatesController.prototype[handler], getClass: () => NoteTemplatesController,
      switchToHttp: () => ({ getRequest: () => ({ context: { user: { role } } }) }),
    } as unknown as ExecutionContext;
    if (role === 'CLINIC_ADMIN' || role === 'DOCTOR') expect(guard.canActivate(ctx)).toBe(true);
    else expect(() => guard.canActivate(ctx)).toThrow(ForbiddenException);
  }
});
