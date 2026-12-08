import { Logger } from '@nestjs/common';
import { RateLimitService, type RateLimitStore } from './rate-limit.service';

/** Redis en memoria que imita el script: contador por llave con caducidad. */
function memoryStore(now: () => number) {
  const keys = new Map<string, { count: number; expiresAt: number }>();
  const store: RateLimitStore = {
    eval: jest.fn(async (_script: string, _numKeys: number, key: string | number, windowMs: string | number) => {
      const current = keys.get(String(key));
      const entry = current && current.expiresAt > now()
        ? { ...current, count: current.count + 1 }
        : { count: 1, expiresAt: now() + Number(windowMs) };
      keys.set(String(key), entry);
      return [entry.count, entry.expiresAt - now()];
    }),
    quit: jest.fn(async () => 'OK'),
  };
  return store;
}

describe('RateLimitService', () => {
  beforeAll(() => {
    jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
  });
  afterAll(() => jest.restoreAllMocks());

  it('permite hasta el límite y rechaza el siguiente dentro de la misma ventana', async () => {
    const service = new RateLimitService(memoryStore(() => 1_000));
    const results = [];
    for (let i = 0; i < 4; i++) results.push(await service.hit('k', 3, 60_000));

    expect(results.map((r) => r?.allowed)).toEqual([true, true, true, false]);
    expect(results.map((r) => r?.remaining)).toEqual([2, 1, 0, 0]);
    expect(results[3]).toMatchObject({ limit: 3, resetMs: 60_000 });
  });

  it('reinicia el conteo cuando caduca la ventana', async () => {
    let now = 0;
    const service = new RateLimitService(memoryStore(() => now));
    await service.hit('k', 1, 60_000);
    expect((await service.hit('k', 1, 60_000))?.allowed).toBe(false);

    now = 60_001;
    expect((await service.hit('k', 1, 60_000))?.allowed).toBe(true);
  });

  it('cuenta cada llave por separado', async () => {
    const service = new RateLimitService(memoryStore(() => 0));
    await service.hit('a', 1, 60_000);
    expect((await service.hit('b', 1, 60_000))?.allowed).toBe(true);
  });

  it('sin Redis configurado queda deshabilitado y no limita', async () => {
    const service = new RateLimitService(null);
    expect(service.enabled).toBe(false);
    expect(await service.hit('k', 1, 60_000)).toBeNull();
  });

  it('si Redis falla deja pasar (null) y registra el error una sola vez por minuto', async () => {
    const store: RateLimitStore = { eval: jest.fn().mockRejectedValue(new Error('down')), quit: jest.fn() };
    const error = jest.spyOn(Logger.prototype, 'error').mockClear();
    const service = new RateLimitService(store);

    expect(await service.hit('k', 1, 60_000)).toBeNull();
    expect(await service.hit('k', 1, 60_000)).toBeNull();
    expect(error).toHaveBeenCalledTimes(1);
  });
});
