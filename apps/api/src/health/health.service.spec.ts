import { publicPrisma } from '@medicalos/db';
import { HealthController } from './health.controller';
import { HealthService } from './health.service';

jest.mock('@medicalos/db', () => ({ publicPrisma: { $queryRaw: jest.fn() } }));
const query = publicPrisma.$queryRaw as unknown as jest.Mock;

describe('GET /health', () => {
  const controller = () => new HealthController(new HealthService());

  beforeEach(() => query.mockReset());
  afterEach(() => jest.useRealTimers());

  it('responde ok si la base contesta', async () => {
    query.mockResolvedValue([{ '?column?': 1 }]);
    await expect(controller().check()).resolves.toEqual({ status: 'ok' });
  });

  it('responde 503 si la base falla', async () => {
    query.mockRejectedValue(new Error("Can't reach database server"));
    await expect(controller().check()).rejects.toMatchObject({ status: 503 });
  });

  it('responde 503 si la base se queda sin contestar', async () => {
    jest.useFakeTimers();
    query.mockReturnValue(new Promise(() => {}));
    const check = expect(controller().check()).rejects.toMatchObject({ status: 503 });
    await jest.advanceTimersByTimeAsync(2_000);
    await check;
  });

  it('no consulta la base en cada llamada y se recupera sola', async () => {
    jest.useFakeTimers();
    const health = controller();
    query.mockRejectedValueOnce(new Error('caída')).mockResolvedValue([]);
    await expect(health.check()).rejects.toMatchObject({ status: 503 });
    await expect(health.check()).rejects.toMatchObject({ status: 503 });
    expect(query).toHaveBeenCalledTimes(1);
    jest.advanceTimersByTime(2_000);
    await expect(health.check()).resolves.toEqual({ status: 'ok' });
  });
});
