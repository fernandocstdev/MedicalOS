import { readdirSync } from 'node:fs';
import path from 'node:path';
import { HttpException, RequestMethod, type ExecutionContext } from '@nestjs/common';
import { METHOD_METADATA } from '@nestjs/common/constants';
import type { Reflector } from '@nestjs/core';
import { isReadOnly, paidPeriodOf, paidUntilAfter, trialOf } from '@medicalos/types';
import { ALLOWED_IN_READ_ONLY_KEY } from './read-only.decorator';
import { ReadOnlyGuard } from './read-only.guard';

const CDMX = 'America/Mexico_City';
const tenant = (trialEndsAt: string | null, status = 'TRIALING', timezone = CDMX) => ({ status, trialEndsAt: trialEndsAt ? new Date(trialEndsAt) : null, paidUntil: null, timezone });

describe('trialOf', () => {
  // 18:00 del 10 de enero en Ciudad de México
  const ends = '2027-01-11T00:00:00Z';

  it.each([
    ['2026-12-27T18:00:00Z', 14, false],
    ['2027-01-09T18:00:00Z', 1, false],
    ['2027-01-10T18:00:00Z', 0, false],
    // Ya pasó la hora exacta, pero no la medianoche de la clínica
    ['2027-01-11T05:59:00Z', 0, false],
    ['2027-01-11T06:00:00Z', -1, true],
  ])('a las %s quedan %i días', (now, daysLeft, readOnly) => {
    expect(trialOf(tenant(ends), new Date(now))).toEqual({ endsOn: '2027-01-10', daysLeft });
    expect(isReadOnly(tenant(ends), new Date(now))).toBe(readOnly);
  });

  it('usa el día de la zona de la clínica', () => {
    // 00:30 del 11 en Cancún, todavía 10 en Tijuana
    const now = new Date('2027-01-11T05:30:00Z');
    expect(isReadOnly(tenant('2027-01-10T18:00:00Z', 'TRIALING', 'America/Cancun'), now)).toBe(true);
    expect(isReadOnly(tenant('2027-01-10T18:00:00Z', 'TRIALING', 'America/Tijuana'), now)).toBe(false);
  });

  it('no aplica a una clínica activa ni a una prueba sin fecha límite', () => {
    const now = new Date('2030-01-01T00:00:00Z');
    expect(isReadOnly(tenant(ends, 'ACTIVE'), now)).toBe(false);
    expect(isReadOnly(tenant(null), now)).toBe(false);
  });
});

describe('clínica que paga por fuera', () => {
  const paid = (day: string, status = 'ACTIVE') => ({ ...tenant(null, status), paidUntil: new Date(day) });

  it.each([
    ['2027-01-05T18:00:00Z', 5, false],
    // Último día, hasta la medianoche de la clínica
    ['2027-01-11T05:59:00Z', 0, false],
    ['2027-01-11T06:00:00Z', -1, false],
    // Fin de los cinco días de tolerancia
    ['2027-01-16T05:59:00Z', -5, false],
    ['2027-01-16T06:00:00Z', -6, true],
  ])('a las %s quedan %i días', (now, daysLeft, readOnly) => {
    expect(paidPeriodOf(paid('2027-01-10'), new Date(now))).toEqual({ paidUntil: '2027-01-10', daysLeft, graceEndsOn: '2027-01-15' });
    expect(isReadOnly(paid('2027-01-10'), new Date(now))).toBe(readOnly);
  });

  it('sin fecha no vence, y la fecha solo cuenta para una clínica activa', () => {
    expect(paidPeriodOf(tenant(null, 'ACTIVE'))).toBeNull();
    expect(paidPeriodOf(paid('2020-01-01', 'PAST_DUE'))).toBeNull();
  });

  const NOW = new Date('2027-01-12T18:00:00Z');
  it.each([
    ['antes de vencer, sigue desde su fecha', paid('2027-01-20'), 'month', '2027-02-20'],
    ['en los días de tolerancia, también', paid('2027-01-10'), 'month', '2027-02-10'],
    ['ya en solo lectura, desde hoy', paid('2026-12-01'), 'month', '2027-02-12'],
    ['durante la prueba, al terminarla', tenant('2027-01-15T18:00:00Z'), 'year', '2028-01-15'],
    ['con la prueba vencida, desde hoy', tenant('2027-01-05T18:00:00Z'), 'month', '2027-02-12'],
    ['activada sin fecha, desde hoy', tenant(null, 'ACTIVE'), 'month', '2027-02-12'],
    ['el fin de mes no recorta días', paid('2027-01-31'), 'month', '2027-02-28'],
    ['ni después de febrero', paid('2027-02-28'), 'month', '2027-03-31'],
    ['cambia de año', paid('2027-12-30'), 'month', '2028-01-30'],
    ['año bisiesto', paid('2028-02-29'), 'year', '2029-02-28'],
  ] as const)('un pago %s', (_, current, interval, expected) => {
    expect(paidUntilAfter(current, interval, NOW)).toBe(expected);
  });
});

describe('ReadOnlyGuard', () => {
  const ENDED = tenant('2020-01-01T00:00:00Z');

  function run(method: string, found: object | undefined, allowed = false) {
    const guard = new ReadOnlyGuard({ getAllAndOverride: () => allowed } as unknown as Reflector);
    return guard.canActivate({
      getHandler: () => undefined, getClass: () => undefined,
      switchToHttp: () => ({ getRequest: () => ({ method, context: found && { tenant: found } }) }),
    } as unknown as ExecutionContext);
  }

  it.each(['POST', 'PATCH', 'PUT', 'DELETE'])('con la prueba vencida rechaza %s con 402 TRIAL_ENDED', (method) => {
    let error: unknown;
    try { run(method, ENDED); } catch (thrown) { error = thrown; }
    expect((error as HttpException).getStatus()).toBe(402);
    expect((error as HttpException).getResponse()).toMatchObject({ code: 'TRIAL_ENDED' });
  });

  it('una suscripción terminada también queda en solo lectura; con un pago pendiente se sigue trabajando', () => {
    expect(run('GET', tenant(null, 'CANCELLED'))).toBe(true);
    expect(run('POST', tenant(null, 'PAST_DUE'))).toBe(true);
    let error: unknown;
    try { run('POST', tenant(null, 'CANCELLED')); } catch (thrown) { error = thrown; }
    expect((error as HttpException).getResponse()).toMatchObject({ statusCode: 402, code: 'SUBSCRIPTION_ENDED' });
  });

  it('deja consultar, lo marcado, las clínicas vigentes y lo que no es de una clínica', () => {
    expect(run('GET', ENDED)).toBe(true);
    expect(run('POST', ENDED, true)).toBe(true);
    expect(run('POST', tenant(null, 'ACTIVE'))).toBe(true);
    expect(run('POST', undefined)).toBe(true);
  });

  it('lo único que se puede cambiar en solo lectura es esta lista', () => {
    const root = path.resolve(__dirname, '..');
    const controllers = readdirSync(root, { recursive: true, encoding: 'utf8' })
      .filter((file) => file.endsWith('.controller.ts'))
      .flatMap((file) => Object.values(jest.requireActual<Record<string, { name: string; prototype: Record<string, object> }>>(path.join(root, file))))
      .filter((exported) => typeof exported === 'function');
    const allowed = controllers.flatMap(({ name: controller, prototype }) => Object.getOwnPropertyNames(prototype)
      .filter((name) => Reflect.getMetadata(ALLOWED_IN_READ_ONLY_KEY, prototype[name]))
      .map((name) => {
        expect(Reflect.getMetadata(METHOD_METADATA, prototype[name])).not.toBe(RequestMethod.GET);
        return `${controller}.${name}`;
      }));
    expect(allowed.sort()).toEqual([
      'ArcoController.create', 'ArcoController.resolve',
      'BranchesController.update',
      'CashController.close',
      'ClinicController.completeOnboarding', 'ClinicController.hideSetupList', 'ClinicController.updatePrivacyNotice',
      'EncountersController.cancel', 'EncountersController.sign', 'EncountersController.update',
      'SubscriptionController.choosePlan', 'SubscriptionController.portal',
      'UsersController.cancelInvitation', 'UsersController.update',
    ]);
  });
});
