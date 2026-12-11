import { ConflictException, NotFoundException } from '@nestjs/common';
import type { Branch, PrismaClient } from '@medicalos/db';

/** La sucursal pedida; sin ella, la única activa. Si hay varias, 409 `BRANCH_REQUIRED`. */
export async function resolveBranch(db: PrismaClient, id: string | null | undefined): Promise<Branch> {
  if (id) {
    const branch = await db.branch.findUnique({ where: { id } });
    if (!branch) throw new NotFoundException('Branch not found');
    return branch;
  }
  const active = await db.branch.findMany({ where: { isActive: true }, take: 2 });
  if (active.length !== 1) throw new ConflictException({ code: 'BRANCH_REQUIRED', message: 'Select a branch' });
  return active[0];
}
