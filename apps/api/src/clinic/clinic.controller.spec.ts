import { ForbiddenException, NotFoundException, type ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Tenant } from '@medicalos/db';
import { RolesGuard } from '../auth/roles.guard';
import type { ApiConfig } from '../config/api-config';
import type { TenantDirectoryService } from '../tenancy/tenant-directory.service';
import { ClinicController } from './clinic.controller';
import type { ClinicService } from './clinic.service';

const tenant = (overrides: Partial<Tenant> = {}): Tenant => ({
  id: '0b6f8a4e-6a55-4a8e-9a43-5d9e2f6f0c11', slug: 'clinicaabc', name: 'Clínica ABC',
  schemaName: 'tenant_clinicaabc', status: 'ACTIVE', plan: 'STARTER', timezone: 'America/Mexico_City',
  trialEndsAt: null, paidUntil: null, clerkOrganizationId: 'org_1', stripeCustomerId: null, stripeSubscriptionId: null,
  legalName: null, privacyAddress: null, privacyEmail: null, privacyPhone: null, privacyNoticeUpdatedAt: null,
  onboardingCompletedAt: null, setupListHiddenAt: null, remindersEnabled: false, reminderHoursBefore: 24, logoKey: null,
  createdByClerkUserId: null, createdAt: new Date(), updatedAt: new Date(), ...overrides,
});

function controllerWith(found: Tenant | null) {
  const directory = { findBySlug: jest.fn().mockResolvedValue(found) } as unknown as TenantDirectoryService;
  const config    = { tenantBaseDomain: 'localhost' } as ApiConfig;
  return { controller: new ClinicController({} as ClinicService, directory, config), directory };
}

describe('ClinicController.privacyNotice (público)', () => {
  it('marca el aviso como incompleto mientras falten datos del responsable', async () => {
    const { controller } = controllerWith(tenant({ legalName: 'Clínica ABC, S.C.' }));
    await expect(controller.privacyNotice('clinicaabc', undefined)).resolves.toMatchObject({ complete: false });
  });

  it('publica los datos del responsable sin exponer id, plan ni schema', async () => {
    const { controller } = controllerWith(tenant({
      legalName: 'Clínica ABC, S.C.', privacyAddress: 'Av. Reforma 100', privacyEmail: 'privacidad@abc.mx',
      privacyNoticeUpdatedAt: new Date('2026-12-01T00:00:00Z'),
    }));
    const notice = await controller.privacyNotice(undefined, 'clinicaabc.localhost:3001');
    expect(notice).toEqual({
      clinicName: 'Clínica ABC', legalName: 'Clínica ABC, S.C.', privacyAddress: 'Av. Reforma 100',
      privacyEmail: 'privacidad@abc.mx', privacyPhone: null, updatedAt: '2026-12-01T00:00:00.000Z', complete: true,
    });
  });

  it('sigue público si la suscripción terminó: la clínica aún es responsable de esos datos', async () => {
    const { controller } = controllerWith(tenant({ status: 'CANCELLED' }));
    await expect(controller.privacyNotice('clinicaabc', undefined)).resolves.toMatchObject({ clinicName: 'Clínica ABC' });
  });

  it.each([null, tenant({ status: 'SUSPENDED' })])(
    'responde 404 si la clínica no existe o está suspendida', async (found) => {
      const { controller } = controllerWith(found);
      await expect(controller.privacyNotice('clinicaabc', undefined)).rejects.toThrow(NotFoundException);
    },
  );

  it('responde 404 sin consultar si no hay slug válido', async () => {
    const { controller, directory } = controllerWith(tenant());
    await expect(controller.privacyNotice('../public', 'localhost:3001')).rejects.toThrow(NotFoundException);
    expect(directory.findBySlug).not.toHaveBeenCalled();
  });
});

describe('ClinicController: permisos por rol', () => {
  const guard = new RolesGuard(new Reflector());

  const HANDLERS = ['updatePrivacyNotice', 'updateSettings', 'reminders', 'updateReminders', 'logo', 'createLogoUpload', 'setLogo', 'removeLogo', 'onboarding', 'completeOnboarding', 'hideSetupList'] as const;

  const contextFor = (handler: (typeof HANDLERS)[number], role: string) => ({
    getHandler:   () => ClinicController.prototype[handler],
    getClass:     () => ClinicController,
    switchToHttp: () => ({ getRequest: () => ({ context: { user: { role } } }) }),
  }) as unknown as ExecutionContext;

  it.each(HANDLERS)('%s: solo el administrador', (handler) => {
    expect(guard.canActivate(contextFor(handler, 'CLINIC_ADMIN'))).toBe(true);
    for (const role of ['DOCTOR', 'RECEPTIONIST', 'ASSISTANT', 'NURSE', 'ACCOUNTANT']) {
      expect(() => guard.canActivate(contextFor(handler, role))).toThrow(ForbiddenException);
    }
  });
});
