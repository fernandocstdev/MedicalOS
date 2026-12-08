import { publicPrisma } from '@medicalos/db';
import { TenantDirectoryService } from './tenant-directory.service';

jest.mock('@medicalos/db', () => ({ publicPrisma: { tenant: { findUnique: jest.fn() } } }));

const findUnique = publicPrisma.tenant.findUnique as jest.Mock;

describe('TenantDirectoryService', () => {
  beforeEach(() => findUnique.mockReset().mockResolvedValue(null));

  it('guarda en caché también los slugs que no existen', async () => {
    const directory = new TenantDirectoryService();
    await directory.findBySlug('no-existe');
    await directory.findBySlug('no-existe');
    expect(findUnique).toHaveBeenCalledTimes(1);
  });

  it('no crece sin tope: descarta la entrada más antigua', async () => {
    const directory = new TenantDirectoryService();
    for (let i = 0; i <= 1_000; i++) await directory.findBySlug(`slug-${i}`);
    findUnique.mockClear();

    await directory.findBySlug('slug-1000');
    expect(findUnique).not.toHaveBeenCalled();
    await directory.findBySlug('slug-0');
    expect(findUnique).toHaveBeenCalledTimes(1);
  });
});
