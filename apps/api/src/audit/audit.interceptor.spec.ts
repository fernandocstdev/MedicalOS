import type { CallHandler, ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { lastValueFrom, of } from 'rxjs';
import { Audit } from './audit.decorator';
import { AuditInterceptor } from './audit.interceptor';
import { AuditService } from './audit.service';

const PATIENT_ID = '7d1f0c0e-2b4a-4c3e-9f3a-1a2b3c4d5e6f';
const USER_ID    = '0b6c1a52-8f0e-4a5b-b1c2-d3e4f5a6b7c8';

class Handlers {
  @Audit({ action: 'patient.read', entityType: 'Patient' })
  read() {}

  @Audit({ action: 'patient.create', entityType: 'Patient', entityId: 'response.id' })
  create() {}

  @Audit({ action: 'encounter.update', entityType: 'Encounter', nested: ['form'] })
  update() {}

  plain() {}
}

function setup(handler: keyof Handlers, request: Record<string, unknown>) {
  const create = jest.fn().mockResolvedValue({});
  const db = { auditLog: { create } };
  const interceptor = new AuditInterceptor(new Reflector(), new AuditService());
  const context = {
    getHandler:   () => Handlers.prototype[handler],
    getClass:     () => Handlers,
    switchToHttp: () => ({ getRequest: () => ({ ...request, context: request.context ?? { db, user: { id: USER_ID } } }) }),
  } as unknown as ExecutionContext;
  return { interceptor, context, create };
}

const respond = (value: unknown): CallHandler => ({ handle: () => of(value) });

describe('AuditInterceptor', () => {
  it('registra lecturas con el id de la ruta, el usuario y la IP', async () => {
    const { interceptor, context, create } = setup('read', { params: { id: PATIENT_ID }, ip: '10.0.0.1' });

    await lastValueFrom(interceptor.intercept(context, respond({ id: PATIENT_ID })));

    expect(create).toHaveBeenCalledWith({ data: {
      userId: USER_ID, action: 'patient.read', entityType: 'Patient', entityId: PATIENT_ID,
      changes: undefined, ipAddress: '10.0.0.1',
    } });
  });

  it('en create toma el id de la respuesta y guarda solo los nombres de campos', async () => {
    const { interceptor, context, create } = setup('create', {
      params: {}, body: { lastName: 'Pérez', firstName: 'Ana', curp: 'XXXX' },
    });

    await lastValueFrom(interceptor.intercept(context, respond({ id: PATIENT_ID })));

    const { data } = create.mock.calls[0][0];
    expect(data.entityId).toBe(PATIENT_ID);
    expect(data.changes).toEqual({ fields: ['curp', 'firstName', 'lastName'] });
    expect(JSON.stringify(data)).not.toContain('Pérez');
  });

  it('de un formulario registra qué campos cambiaron, nunca lo que se contestó', async () => {
    const { interceptor, context, create } = setup('update', {
      params: { id: PATIENT_ID }, body: { plan: 'Reposo', form: { mood: ['Triste'], sleep: null } },
    });
    await lastValueFrom(interceptor.intercept(context, respond({ id: PATIENT_ID })));
    const { data } = create.mock.calls[0][0];
    expect(data.changes).toEqual({ fields: ['form.mood', 'form.sleep', 'plan'] });
    expect(JSON.stringify(data)).not.toMatch(/Triste|Reposo/);
  });

  it('no hace nada en endpoints sin @Audit', async () => {
    const { interceptor, context, create } = setup('plain', {});
    await expect(lastValueFrom(interceptor.intercept(context, respond('ok')))).resolves.toBe('ok');
    expect(create).not.toHaveBeenCalled();
  });

  it('si la bitácora falla, la respuesta falla (no se entregan datos sin registro)', async () => {
    const { interceptor, context, create } = setup('read', { params: { id: PATIENT_ID } });
    create.mockRejectedValueOnce(new Error('db down'));
    await expect(lastValueFrom(interceptor.intercept(context, respond({})))).rejects.toThrow('db down');
  });

  it('falla si no puede resolver el id de la entidad', async () => {
    const { interceptor, context, create } = setup('read', { params: {} });
    await expect(lastValueFrom(interceptor.intercept(context, respond({})))).rejects.toThrow(/entityId/);
    expect(create).not.toHaveBeenCalled();
  });
});

