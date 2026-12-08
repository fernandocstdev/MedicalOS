import { HttpException, HttpStatus, type ExecutionContext } from '@nestjs/common';
import type { Reflector } from '@nestjs/core';
import type { ApiConfig } from '../config/api-config';
import { RATE_LIMIT_WINDOW_MS, RateLimitGuard } from './rate-limit.guard';
import type { RateLimitResult, RateLimitService } from './rate-limit.service';

const config = {
  tenantBaseDomain: 'localhost',
  rateLimit:        { readPerMinute: 600, writePerMinute: 60, publicPerMinute: 120 },
} as ApiConfig;

const signedIn = { tenant: { id: 't1' }, user: { id: 'u1' } };

function setup(options: { result?: RateLimitResult | null; enabled?: boolean; skip?: boolean } = {}) {
  const hit = jest.fn().mockResolvedValue(
    options.result === undefined ? { allowed: true, limit: 600, remaining: 599, resetMs: 42_300 } : options.result,
  );
  const limiter   = { enabled: options.enabled ?? true, hit } as unknown as RateLimitService;
  const reflector = { getAllAndOverride: jest.fn().mockReturnValue(options.skip) } as unknown as Reflector;
  const guard     = new RateLimitGuard(reflector, limiter, config);
  const headers: Record<string, string | number> = {};

  const contextFor = (request: Record<string, unknown>) => ({
    getHandler:   () => undefined,
    getClass:     () => undefined,
    switchToHttp: () => ({
      getRequest:  () => ({ headers: {}, ...request }),
      getResponse: () => ({ setHeader: (name: string, value: string | number) => { headers[name] = value; } }),
    }),
  }) as unknown as ExecutionContext;

  return { guard, hit, headers, contextFor };
}

describe('RateLimitGuard', () => {
  it('cuenta las consultas por usuario con el límite de lectura', async () => {
    const { guard, hit, headers, contextFor } = setup();
    await expect(guard.canActivate(contextFor({ method: 'GET', context: signedIn }))).resolves.toBe(true);

    expect(hit).toHaveBeenCalledWith('rl:user:t1:u1:read', 600, RATE_LIMIT_WINDOW_MS);
    expect(headers).toEqual({ 'RateLimit-Limit': 600, 'RateLimit-Remaining': 599, 'RateLimit-Reset': 43 });
  });

  it.each(['POST', 'PATCH', 'PUT', 'DELETE'])('cuenta %s como cambio, con su propio límite', async (method) => {
    const { guard, hit, contextFor } = setup();
    await guard.canActivate(contextFor({ method, context: signedIn }));
    expect(hit).toHaveBeenCalledWith('rl:user:t1:u1:write', 60, RATE_LIMIT_WINDOW_MS);
  });

  it('sin sesión cuenta por clínica (header o subdominio)', async () => {
    const { guard, hit, contextFor } = setup();
    await guard.canActivate(contextFor({ method: 'GET', headers: { 'x-tenant-slug': 'clinicaa' } }));
    await guard.canActivate(contextFor({ method: 'GET', headers: { host: 'clinicab.localhost:3001' } }));

    expect(hit).toHaveBeenNthCalledWith(1, 'rl:public:tenant:clinicaa', 120, RATE_LIMIT_WINDOW_MS);
    expect(hit).toHaveBeenNthCalledWith(2, 'rl:public:tenant:clinicab', 120, RATE_LIMIT_WINDOW_MS);
  });

  it('sin sesión ni clínica reconocible cuenta por IP', async () => {
    const { guard, hit, contextFor } = setup();
    await guard.canActivate(contextFor({ method: 'GET', ip: '203.0.113.7' }));
    expect(hit).toHaveBeenCalledWith('rl:public:ip:203.0.113.7', 120, RATE_LIMIT_WINDOW_MS);
  });

  it('al pasar el límite responde 429 con Retry-After', async () => {
    const { guard, headers, contextFor } = setup({ result: { allowed: false, limit: 60, remaining: 0, resetMs: 12_001 } });
    const attempt = guard.canActivate(contextFor({ method: 'POST', context: signedIn }));

    await expect(attempt).rejects.toBeInstanceOf(HttpException);
    await attempt.catch((error: HttpException) => {
      expect(error.getStatus()).toBe(HttpStatus.TOO_MANY_REQUESTS);
      expect(error.getResponse()).toMatchObject({ code: 'RATE_LIMITED' });
    });
    expect(headers['Retry-After']).toBe(13);
    expect(headers['RateLimit-Remaining']).toBe(0);
  });

  it('deja pasar si Redis no respondió', async () => {
    const { guard, headers, contextFor } = setup({ result: null });
    await expect(guard.canActivate(contextFor({ method: 'POST', context: signedIn }))).resolves.toBe(true);
    expect(headers).toEqual({});
  });

  it('no cuenta los endpoints con @SkipRateLimit ni cuando está deshabilitado', async () => {
    const skipped  = setup({ skip: true });
    const disabled = setup({ enabled: false });
    await skipped.guard.canActivate(skipped.contextFor({ method: 'GET' }));
    await disabled.guard.canActivate(disabled.contextFor({ method: 'GET', context: signedIn }));

    expect(skipped.hit).not.toHaveBeenCalled();
    expect(disabled.hit).not.toHaveBeenCalled();
  });
});
