import { ForbiddenException } from '@nestjs/common';
import type { PrismaClient } from '@medicalos/db';
import { PLAN_LIMITS, type PlanType } from '@medicalos/types';

/** Lo que cuenta contra el plan. Un médico desactivado o una sucursal cerrada ya no ocupan lugar. */
export const countActiveDoctors  = (db: PrismaClient) => db.provider.count({ where: { user: { isActive: true } } });
export const countActiveBranches = (db: PrismaClient) => db.branch.count({ where: { isActive: true } });

const limitReached = (limit: number, what: string) => new ForbiddenException({ code: 'PLAN_LIMIT', message: `Plan limit reached: ${limit} ${what}` });

/** 403 `PLAN_LIMIT` si ya no cabe otro médico: al crear su perfil o al reactivarlo. */
export async function assertRoomForDoctor(db: PrismaClient, plan: PlanType): Promise<void> {
  const { maxDoctors } = PLAN_LIMITS[plan];
  if (Number.isFinite(maxDoctors) && (await countActiveDoctors(db)) >= maxDoctors) throw limitReached(maxDoctors, 'doctors');
}

/** 403 `PLAN_LIMIT` si ya no cabe otra sucursal activa: al crearla o al reactivarla. */
export async function assertRoomForBranch(db: PrismaClient, plan: PlanType): Promise<void> {
  const { maxBranches } = PLAN_LIMITS[plan];
  if (Number.isFinite(maxBranches) && (await countActiveBranches(db)) >= maxBranches) throw limitReached(maxBranches, 'branches');
}
