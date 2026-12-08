import { ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, type Branch, type PrismaClient, type Room } from '@medicalos/db';
import { FREEING_APPOINTMENT_STATUSES, PLAN_LIMITS, type PlanType } from '@medicalos/types';
import type { CreateBranchInput, CreateRoomInput, UpdateBranchInput, UpdateRoomInput } from '@medicalos/validations';

export interface RoomDto { id: string; name: string; isActive: boolean }

export interface BranchDto {
  id:       string;
  name:     string;
  address:  string | null;
  phone:    string | null;
  isActive: boolean;
  rooms:    RoomDto[];
}

/**
 * Conflictos al gestionar sucursales y consultorios:
 * - NAME_TAKEN: ya hay una sucursal (o un consultorio en esa sucursal) con ese nombre
 * - LAST_BRANCH: no se puede desactivar la única sucursal activa
 * - IN_USE: hay turnos del horario o citas próximas en esa sucursal o consultorio
 */
export type BranchConflictCode = 'NAME_TAKEN' | 'LAST_BRANCH' | 'IN_USE';

const conflict = (code: BranchConflictCode, message: string) => new ConflictException({ code, message });

const WITH_ROOMS = { rooms: { orderBy: { name: 'asc' } } } satisfies Prisma.BranchInclude;
type BranchWithRooms = Prisma.BranchGetPayload<{ include: typeof WITH_ROOMS }>;

const ACTIVE_APPOINTMENT = { status: { notIn: [...FREEING_APPOINTMENT_STATUSES] } } satisfies Prisma.AppointmentWhereInput;

@Injectable()
export class BranchesService {
  /** Todas las sucursales con sus consultorios (activas primero); la interfaz decide qué mostrar. */
  async list(db: PrismaClient): Promise<BranchDto[]> {
    const branches = await db.branch.findMany({ include: WITH_ROOMS, orderBy: [{ isActive: 'desc' }, { name: 'asc' }] });
    return branches.map(toDto);
  }

  async create(db: PrismaClient, plan: PlanType, input: CreateBranchInput): Promise<BranchDto> {
    await this.assertWithinPlan(db, plan);
    await assertNameFree(db.branch.findFirst({ where: { name: insensitive(input.name) }, select: { id: true } }));
    const branch = await withNameCheck(() => db.branch.create({
      data:    { name: input.name, address: input.address ?? null, phone: input.phone ?? null },
      include: WITH_ROOMS,
    }));
    return toDto(branch);
  }

  async update(db: PrismaClient, plan: PlanType, id: string, input: UpdateBranchInput, now = new Date()): Promise<BranchDto> {
    const current = await this.findOrFail(db, id);
    if (input.isActive === true && !current.isActive) await this.assertWithinPlan(db, plan);
    if (input.isActive === false && current.isActive) {
      const others = await db.branch.count({ where: { isActive: true, id: { not: id } } });
      if (others === 0) throw conflict('LAST_BRANCH', 'Cannot deactivate the only active branch');
      await this.assertUnused(db, { branchId: id }, now);
    }
    if (input.name !== undefined) {
      await assertNameFree(db.branch.findFirst({ where: { name: insensitive(input.name), id: { not: id } }, select: { id: true } }));
    }
    const branch = await withNameCheck(() => db.branch.update({ where: { id }, data: input, include: WITH_ROOMS }));
    return toDto(branch);
  }

  async createRoom(db: PrismaClient, branchId: string, input: CreateRoomInput): Promise<RoomDto> {
    await this.findOrFail(db, branchId);
    await assertNameFree(db.room.findFirst({ where: { branchId, name: insensitive(input.name) }, select: { id: true } }));
    const room = await withNameCheck(() => db.room.create({ data: { branchId, name: input.name } }));
    return toRoomDto(room);
  }

  async updateRoom(
    db: PrismaClient, branchId: string, roomId: string, input: UpdateRoomInput, now = new Date(),
  ): Promise<RoomDto> {
    const current = await db.room.findFirst({ where: { id: roomId, branchId } });
    if (!current) throw new NotFoundException('Room not found');
    if (input.isActive === false && current.isActive) await this.assertUnused(db, { roomId }, now);
    if (input.name !== undefined) {
      await assertNameFree(db.room.findFirst({
        where: { branchId, name: insensitive(input.name), id: { not: roomId } }, select: { id: true },
      }));
    }
    const room = await withNameCheck(() => db.room.update({ where: { id: roomId }, data: input }));
    return toRoomDto(room);
  }

  /** Activas cuentan contra el plan; al llegar al tope ya no se crea ni se reactiva otra. */
  private async assertWithinPlan(db: PrismaClient, plan: PlanType) {
    const { maxBranches } = PLAN_LIMITS[plan];
    if (Number.isFinite(maxBranches) && (await db.branch.count({ where: { isActive: true } })) >= maxBranches) {
      throw new ForbiddenException({ code: 'PLAN_LIMIT', message: `Plan limit reached: ${maxBranches} branches` });
    }
  }

  /** No se desactiva lo que sigue en el horario de un médico o tiene citas por venir: primero hay que moverlas. */
  private async assertUnused(db: PrismaClient, where: { branchId: string } | { roomId: string }, now: Date) {
    const [schedules, appointments] = await Promise.all([
      db.schedule.count({ where: { ...where, isActive: true } }),
      db.appointment.count({ where: { ...where, ...ACTIVE_APPOINTMENT, endsAt: { gt: now } } }),
    ]);
    if (schedules > 0 || appointments > 0) {
      throw new ConflictException({
        code:    'IN_USE' satisfies BranchConflictCode,
        message: 'Still used by provider schedules or upcoming appointments',
        schedules,
        appointments,
      });
    }
  }

  private async findOrFail(db: PrismaClient, id: string): Promise<Branch> {
    const branch = await db.branch.findUnique({ where: { id } });
    if (!branch) throw new NotFoundException('Branch not found');
    return branch;
  }
}

/** "Norte" y "norte" son el mismo nombre; el índice único de la base solo distingue el texto exacto. */
const insensitive = (name: string) => ({ equals: name, mode: 'insensitive' as const });

async function assertNameFree(existing: Promise<{ id: string } | null>) {
  if (await existing) throw conflict('NAME_TAKEN', 'Name already in use');
}

async function withNameCheck<T>(operation: () => Promise<T>): Promise<T> {
  try {
    return await operation();
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      throw conflict('NAME_TAKEN', 'Name already in use');
    }
    throw error;
  }
}

const toRoomDto = (room: Room): RoomDto => ({ id: room.id, name: room.name, isActive: room.isActive });

function toDto(branch: BranchWithRooms): BranchDto {
  return {
    id:       branch.id,
    name:     branch.name,
    address:  branch.address,
    phone:    branch.phone,
    isActive: branch.isActive,
    rooms:    branch.rooms.map(toRoomDto),
  };
}
