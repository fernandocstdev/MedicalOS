import { ConflictException } from '@nestjs/common';
import { publicPrisma, type PrismaClient, type Tenant } from '@medicalos/db';
import type { ApiConfig } from '../config/api-config';
import type { StorageService } from '../storage/storage.service';
import type { TenantDirectoryService } from '../tenancy/tenant-directory.service';
import { ClinicService } from './clinic.service';

jest.mock('@medicalos/db', () => ({
  publicPrisma: { tenant: { update: jest.fn(), updateMany: jest.fn(), findUniqueOrThrow: jest.fn() } },
}));

const publicTenant = publicPrisma.tenant as unknown as Record<'update' | 'updateMany' | 'findUniqueOrThrow', jest.Mock>;

const TENANT = {
  id: 'tenant_1', slug: 'sonrisa', timezone: 'America/Mexico_City', onboardingCompletedAt: null, setupListHiddenAt: null,
  legalName: null, privacyAddress: null, privacyEmail: null, privacyNoticeUpdatedAt: null,
} as unknown as Tenant;

/** Clínica con solo lo que se indique; lo demás, vacío. */
function setup(found: Partial<Record<'branch' | 'provider' | 'schedule' | 'service' | 'appointment', boolean>> = {}, users = 1, email?: ApiConfig['email']) {
  const model = (exists = false) => ({ findFirst: jest.fn().mockResolvedValue(exists ? { id: 'x' } : null) });
  const db = {
    branch: model(found.branch), provider: model(found.provider), schedule: model(found.schedule), service: model(found.service),
    appointment: model(found.appointment), user: { count: jest.fn().mockResolvedValue(users) },
  };
  const directory = { invalidate: jest.fn() };
  const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const storage = {
    enabled: true, uploadUrl: jest.fn().mockResolvedValue('https://subir'), downloadUrl: jest.fn((key: string) => Promise.resolve(`https://ver/${key}`)),
    inspect: jest.fn().mockResolvedValue({ size: 1000, etag: '"e1"', head: png }), copy: jest.fn().mockResolvedValue(true), discard: jest.fn(),
  };
  const service = new ClinicService(directory as unknown as TenantDirectoryService, { email } as ApiConfig, storage as unknown as StorageService);
  return { service, storage, db: db as unknown as PrismaClient, mocks: db, directory };
}

beforeEach(() => {
  jest.clearAllMocks();
  publicTenant.findUniqueOrThrow.mockResolvedValue(TENANT);
  publicTenant.update.mockImplementation(({ data }) => Promise.resolve({ ...TENANT, ...data }));
});

describe('ClinicService.onboarding', () => {
  it('una clínica recién registrada tiene todo pendiente', async () => {
    const { service, db, mocks } = setup();
    await expect(service.onboarding(db, TENANT)).resolves.toEqual({
      completed: false, listHidden: false, hasTeam: false,
      steps: { clinic: false, provider: false, schedule: false, services: false, privacy: false },
    });
    // La sucursal "Principal" ya existe al registrarse: cuenta hasta que tiene domicilio
    expect(mocks.branch.findFirst).toHaveBeenCalledWith(expect.objectContaining({ where: { isActive: true, address: { not: null } } }));
  });

  it('marca lo que ya está, con los datos vigentes de la clínica y no los de la caché', async () => {
    publicTenant.findUniqueOrThrow.mockResolvedValue({
      ...TENANT, onboardingCompletedAt: new Date(), setupListHiddenAt: new Date(),
      legalName: 'Sonrisa, S.C.', privacyAddress: 'Reforma 1', privacyEmail: 'a@b.mx',
    });
    const { service, db } = setup({ branch: true, provider: true, schedule: true, service: true }, 2);
    await expect(service.onboarding(db, TENANT)).resolves.toEqual({
      completed: true, listHidden: true, hasTeam: true,
      steps: { clinic: true, provider: true, schedule: true, services: true, privacy: true },
    });
  });
});

describe('ClinicService.updateSettings', () => {
  it('cambia la zona horaria y descarta la caché', async () => {
    const { service, db, directory } = setup();
    await expect(service.updateSettings(db, TENANT, { timezone: 'America/Cancun' })).resolves.toEqual({ id: 'tenant_1', timezone: 'America/Cancun' });
    expect(directory.invalidate).toHaveBeenCalledWith('sonrisa');
  });

  it('con citas ya no se puede cambiar, pero sí guardar la misma', async () => {
    const { service, db } = setup({ appointment: true });
    await expect(service.updateSettings(db, TENANT, { timezone: 'America/Cancun' })).rejects.toThrow(ConflictException);
    expect(publicTenant.update).not.toHaveBeenCalled();
    await expect(service.updateSettings(db, TENANT, { timezone: 'America/Mexico_City' })).resolves.toMatchObject({ timezone: 'America/Mexico_City' });
  });
});

describe('ClinicService: cierre del asistente', () => {
  it('conserva la primera fecha si se repite', async () => {
    const { service, directory } = setup();
    await service.completeOnboarding(TENANT);
    await service.hideSetupList(TENANT);
    expect(publicTenant.updateMany).toHaveBeenNthCalledWith(1, { where: { id: 'tenant_1', onboardingCompletedAt: null }, data: { onboardingCompletedAt: expect.any(Date) } });
    expect(publicTenant.updateMany).toHaveBeenNthCalledWith(2, { where: { id: 'tenant_1', setupListHiddenAt: null }, data: { setupListHiddenAt: expect.any(Date) } });
    expect(directory.invalidate).toHaveBeenCalledTimes(2);
  });
});

describe('ClinicService: recordatorios', () => {
  const EMAIL = { resendApiKey: 're_1', from: 'recordatorios@medicalos.mx' };

  it('no se pueden activar si el servidor no envía correos, pero sí apagar', async () => {
    const { service } = setup();
    await expect(service.updateReminders(TENANT, { enabled: true, hoursBefore: 24 })).rejects.toBeInstanceOf(ConflictException);
    expect(publicTenant.update).not.toHaveBeenCalled();
    await expect(service.updateReminders(TENANT, { enabled: false, hoursBefore: 24 })).resolves.toMatchObject({ enabled: false, available: false });
  });

  it('guarda la anticipación y descarta la caché de la clínica', async () => {
    const { service, directory } = setup({}, 1, EMAIL);
    await expect(service.updateReminders(TENANT, { enabled: true, hoursBefore: 48 }))
      .resolves.toEqual({ id: 'tenant_1', enabled: true, hoursBefore: 48, available: true });
    expect(directory.invalidate).toHaveBeenCalledWith('sonrisa');
  });
});

describe('ClinicService: logotipo', () => {
  it('copia la imagen revisada, la registra y conserva la anterior para los documentos ya emitidos', async () => {
    const { service, storage, directory } = setup();
    const { id, logoUrl } = await service.setLogo({ ...TENANT, logoKey: 'clinics/tenant_1/logo/anterior' }, 'u1');
    const { logoKey } = publicTenant.update.mock.calls[0][0].data;
    expect(logoKey).toMatch(/^clinics\/tenant_1\/logo\/[0-9a-f-]{36}$/);
    expect(storage.copy).toHaveBeenCalledWith('uploads/tenant_1/logo/u1', logoKey, { etag: '"e1"', contentType: 'image/png' });
    expect({ id, logoUrl }).toEqual({ id: 'tenant_1', logoUrl: `https://ver/${logoKey}` });
    expect(storage.discard.mock.calls).toEqual([['uploads/tenant_1/logo/u1']]);
    expect(directory.invalidate).toHaveBeenCalledWith('sonrisa');
  });

  it('rechaza un PDF, y si la base falla no deja la imagen suelta', async () => {
    const pdf = setup();
    pdf.storage.inspect.mockResolvedValue({ size: 1000, etag: '"e1"', head: Buffer.from('%PDF-1.7') });
    await expect(pdf.service.setLogo(TENANT, 'u1')).rejects.toMatchObject({ response: { code: 'FILE_TYPE_NOT_ALLOWED' } });
    expect(publicTenant.update).not.toHaveBeenCalled();

    const broken = setup();
    publicTenant.update.mockRejectedValueOnce(new Error('db'));
    await expect(broken.service.setLogo(TENANT, 'u1')).rejects.toThrow('db');
    expect(broken.storage.discard).toHaveBeenLastCalledWith(expect.stringMatching(/^clinics\//));
  });

  it('quitarlo no borra la imagen', async () => {
    const { service, storage } = setup();
    await expect(service.removeLogo(TENANT)).resolves.toEqual({ id: 'tenant_1', logoUrl: null, available: true });
    expect(publicTenant.update).toHaveBeenCalledWith({ where: { id: 'tenant_1' }, data: { logoKey: null } });
    expect(storage.discard).not.toHaveBeenCalled();
  });

  it('sin almacenamiento configurado se lee como no disponible', async () => {
    const { service, storage } = setup();
    storage.enabled = false;
    publicTenant.findUniqueOrThrow.mockResolvedValue({ ...TENANT, logoKey: 'k' });
    await expect(service.logo(TENANT)).resolves.toEqual({ logoUrl: null, available: false });
  });
});
