import { BadRequestException, ConflictException, ForbiddenException, NotFoundException, type ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Prisma, type PrismaClient } from '@medicalos/db';
import { BASE_FORMS, type FormDefinition } from '@medicalos/validations';
import { RolesGuard } from '../auth/roles.guard';
import { FormsController } from './forms.controller';
import { FormsService } from './forms.service';

const service = new FormsService();
const CUSTOM: FormDefinition = { sections: [{ title: 'A', fields: [{ type: 'number', key: 'c_1', label: 'Pasos', unit: 'km', min: 0, max: 50, decimals: 1 }] }] };
const version = (overrides: object = {}) => ({ version: 1, baseVersion: 1, definition: BASE_FORMS.nutricion.definition, ...overrides });
const template = (latest: object = version(), isActive = true) => ({ id: 't1', isActive, versions: [latest] });

function setup(forms: object[] = [], { searchName = 'nutricion', previous = [] as object[] } = {}) {
  const row = { id: 'sp', name: 'Nutrición', searchName, confidential: false, providers: [{ user: { firstName: 'Ana', lastName: 'Ruiz' } }], forms };
  const db = {
    specialty:           { findUnique: jest.fn().mockResolvedValue(row), findMany: jest.fn().mockResolvedValue([{ ...row, id: 'sola', providers: [] }, row]) },
    formTemplate:        { create: jest.fn(), update: jest.fn() },
    formTemplateVersion: { findMany: jest.fn().mockResolvedValue(previous) },
  };
  return { db, client: db as unknown as PrismaClient };
}
const published = (db: ReturnType<typeof setup>['db']) => (db.formTemplate.create.mock.calls[0] ?? db.formTemplate.update.mock.calls[0])[0].data.versions.create;

describe('FormsService: lectura', () => {
  it.each([
    ['BASE', [], 'nutricion', 0], ['NONE', [], 'dermatologia', 0], ['BASE', [template()], 'nutricion', 1],
    ['CUSTOM', [template(version({ version: 4, baseVersion: null, definition: CUSTOM }))], 'nutricion', 4], ['OFF', [template(version(), false)], 'nutricion', 1],
  ])('%s', async (status, forms, searchName, number) => {
    await expect(service.get(setup(forms, { searchName }).client, 'sp')).resolves.toMatchObject({ status, version: number, hasBase: searchName === 'nutricion' });
  });

  it('si el de fábrica avanzó y no lo modificó, ya muestra el nuevo', async () => {
    const { definition } = await service.get(setup([template(version({ baseVersion: 0, definition: CUSTOM }))]).client, 'sp');
    expect(definition).toBe(BASE_FORMS.nutricion.definition);
  });

  it('en la lista van primero las que alguien ejerce, sin la definición', async () => {
    const list = await service.list(setup().client);
    expect(list.map(({ id }) => id)).toEqual(['sp', 'sola']);
    expect(list[0]).toEqual({ id: 'sp', name: 'Nutrición', confidential: false, providers: [{ firstName: 'Ana', lastName: 'Ruiz' }], status: 'BASE', fieldCount: 19 });
  });
});

describe('FormsService.publish', () => {
  const field = { type: 'boolean' as const, label: 'En ayuno' };
  const waist = BASE_FORMS.nutricion.definition.sections[0].fields[2];
  const input = (number: number, ...fields: object[]) => ({ version: number, definition: { sections: [{ title: 'A', fields }] } }) as never;

  it('crea la versión siguiente, la marca como de la clínica y da clave a los campos nuevos', async () => {
    const { db, client } = setup([template(version({ version: 3 }))]);
    await service.publish(client, 'sp', input(3, waist, field));
    const { definition, ...rest } = published(db);
    expect(rest).toEqual({ version: 4, baseVersion: null });
    expect(definition.sections[0].fields).toEqual([waist, { ...field, key: expect.stringMatching(/^c_[0-9a-f]{16}$/) }]);
    expect(db.formTemplate.update.mock.calls[0][0].data.isActive).toBe(true);
  });

  it('una especialidad sin formulario estrena el suyo', async () => {
    const { db, client } = setup([], { searchName: 'dermatologia' });
    await service.publish(client, 'sp', input(0, field));
    expect(db.formTemplate.create.mock.calls[0][0].data).toMatchObject({ specialtyId: 'sp', versions: { create: { version: 1, baseVersion: null } } });
  });

  it('si otra persona publicó mientras tanto, no la pisa', async () => {
    await expect(service.publish(setup([template(version({ version: 2, baseVersion: null }))]).client, 'sp', input(1, field))).rejects.toBeInstanceOf(ConflictException);
    const { db, client } = setup([template()]);
    db.formTemplate.update.mockRejectedValue(new Prisma.PrismaClientKnownRequestError('dup', { code: 'P2002', clientVersion: 'x' }));
    await expect(service.publish(client, 'sp', input(1, field))).rejects.toMatchObject({ response: { code: 'FORM_CHANGED' } });
  });

  it('que una consulta copie el de fábrica mientras se edita no es un conflicto', async () => {
    const { db, client } = setup([template()]);
    await service.publish(client, 'sp', input(0, waist));
    expect(published(db)).toMatchObject({ version: 2 });
  });

  it('una clave no cambia de tipo, unidad ni escala, aunque se haya quitado antes; el rango y el nombre sí', async () => {
    const previous = [{ definition: CUSTOM }];
    const custom = CUSTOM.sections[0].fields[0];
    const attempt = (item: object) => { const s = setup([template()], { previous }); return service.publish(s.client, 'sp', input(1, item)); };
    await expect(attempt({ ...custom, unit: 'm' })).rejects.toMatchObject({ response: { errors: [{ path: 'definition.sections.0.fields.0.type' }] } });
    await expect(attempt({ ...field, key: 'c_1' })).rejects.toBeInstanceOf(BadRequestException);
    await expect(attempt({ ...field, key: 'inventada' })).rejects.toBeInstanceOf(BadRequestException);
    await expect(attempt({ ...custom, label: 'Distancia', max: 99 })).resolves.toBeDefined();
  });
});

describe('FormsService: volver al de fábrica y dejar de usarlo', () => {
  it('vuelve publicando una versión nueva', async () => {
    const { db, client } = setup([template(version({ version: 5, baseVersion: null, definition: CUSTOM }))]);
    await service.restore(client, 'sp');
    expect(published(db)).toMatchObject({ version: 6, baseVersion: 1, definition: BASE_FORMS.nutricion.definition });
    await expect(service.restore(setup([], { searchName: 'dermatologia' }).client, 'sp')).rejects.toBeInstanceOf(NotFoundException);
  });

  it('dejar de usarlo funciona aunque nadie lo haya usado todavía', async () => {
    const unused = setup();
    await service.setActive(unused.client, 'sp', false);
    expect(unused.db.formTemplate.create.mock.calls[0][0].data).toMatchObject({ isActive: false, versions: { create: { baseVersion: 1 } } });
    const used = setup([template()]);
    await service.setActive(used.client, 'sp', false);
    expect(used.db.formTemplate.update).toHaveBeenCalledWith({ where: { id: 't1' }, data: { isActive: false } });
  });
});

describe('FormsController: solo el administrador', () => {
  const guard = new RolesGuard(new Reflector());
  it.each(['list', 'get', 'publish', 'restore', 'setActive'] as const)('%s', (handler) => {
    const ctx = (role: string) => ({
      getHandler: () => FormsController.prototype[handler], getClass: () => FormsController,
      switchToHttp: () => ({ getRequest: () => ({ context: { user: { role } } }) }),
    }) as unknown as ExecutionContext;
    expect(guard.canActivate(ctx('CLINIC_ADMIN'))).toBe(true);
    for (const role of ['DOCTOR', 'RECEPTIONIST', 'ASSISTANT', 'NURSE', 'ACCOUNTANT']) expect(() => guard.canActivate(ctx(role))).toThrow(ForbiddenException);
  });
});
