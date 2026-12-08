import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, type PrismaClient, type ScheduleBlock, type User } from '@medicalos/db';
import {
  canManageSchedule,
  hasRole,
  PLAN_LIMITS,
  PROVIDER_ELIGIBLE_ROLES,
  type PlanType,
} from '@medicalos/types';
import type {
  AvailabilityQuery,
  CreateProviderInput,
  CreateScheduleBlockInput,
  UpdateProviderInput,
  WeeklyScheduleInput,
} from '@medicalos/validations';
import { computeSlots } from './availability';
import { dayOfWeekOf, localDateTimeToUtc, nextDate, zonedToUtc } from './zoned-time';

export interface ProviderDto {
  id:              string;
  userId:          string;
  firstName:       string;
  lastName:        string;
  specialty:       string;
  licenseNumber:   string;
  defaultDuration: number;
}

export interface ScheduleIntervalDto { dayOfWeek: number; startTime: string; endTime: string }

export interface ScheduleBlockDto { id: string; startsAt: string; endsAt: string; reason: string | null }

export interface ProviderDetailDto extends ProviderDto {
  schedule: ScheduleIntervalDto[];
  /** Bloqueos vigentes o futuros */
  blocks:   ScheduleBlockDto[];
}

export interface AvailabilityDto {
  providerId:      string;
  date:            string;
  timeZone:        string;
  durationMinutes: number;
  /** Horario del médico ese día (vacío si no consulta) */
  schedule:        Omit<ScheduleIntervalDto, 'dayOfWeek'>[];
  /** Bloqueos que tocan ese día */
  blocks:          ScheduleBlockDto[];
  slots:           { startsAt: string; endsAt: string }[];
}

/** Estados que liberan el espacio de la cita. */
const FREEING_STATUSES = ['CANCELLED'] as const;

const WITH_USER = { user: { select: { firstName: true, lastName: true } } } satisfies Prisma.ProviderInclude;
type ProviderWithUser = Prisma.ProviderGetPayload<{ include: typeof WITH_USER }>;

@Injectable()
export class ProvidersService {
  async list(db: PrismaClient): Promise<ProviderDto[]> {
    const providers = await db.provider.findMany({
      where:   { user: { isActive: true } },
      include: WITH_USER,
      orderBy: [{ user: { lastName: 'asc' } }, { user: { firstName: 'asc' } }],
    });
    return providers.map(toDto);
  }

  async get(db: PrismaClient, id: string, now = new Date()): Promise<ProviderDetailDto> {
    const provider = await db.provider.findUnique({
      where:   { id },
      include: {
        ...WITH_USER,
        schedules:      { where: { isActive: true }, orderBy: [{ dayOfWeek: 'asc' }, { startTime: 'asc' }] },
        scheduleBlocks: { where: { endsAt: { gt: now } }, orderBy: { startsAt: 'asc' } },
      },
    });
    if (!provider) throw new NotFoundException('Provider not found');
    return {
      ...toDto(provider),
      schedule: provider.schedules.map(({ dayOfWeek, startTime, endTime }) => ({ dayOfWeek, startTime, endTime })),
      blocks:   provider.scheduleBlocks.map(toBlockDto),
    };
  }

  async create(db: PrismaClient, plan: PlanType, input: CreateProviderInput): Promise<ProviderDto> {
    const user = await db.user.findUnique({ where: { id: input.userId }, include: { provider: true } });
    if (!user || !user.isActive) throw new NotFoundException('User not found');
    if (!hasRole(user.role, PROVIDER_ELIGIBLE_ROLES)) throw new BadRequestException('User role cannot be a provider');
    if (user.provider) throw new ConflictException('User is already a provider');

    const { maxDoctors } = PLAN_LIMITS[plan];
    if (Number.isFinite(maxDoctors) && (await db.provider.count()) >= maxDoctors) {
      throw new ForbiddenException(`Plan limit reached: ${maxDoctors} doctors`);
    }

    const provider = await withConflictCheck(() => db.provider.create({ data: input, include: WITH_USER }));
    return toDto(provider);
  }

  async update(db: PrismaClient, id: string, input: UpdateProviderInput): Promise<ProviderDto> {
    await this.findOrFail(db, id);
    const provider = await withConflictCheck(() => db.provider.update({ where: { id }, data: input, include: WITH_USER }));
    return toDto(provider);
  }

  /** Reemplaza el horario semanal completo (lo que el editor muestra es lo que queda). */
  async replaceSchedule(db: PrismaClient, actor: User, id: string, input: WeeklyScheduleInput): Promise<ScheduleIntervalDto[]> {
    await this.findManageable(db, actor, id);
    await db.$transaction([
      db.schedule.deleteMany({ where: { providerId: id } }),
      db.schedule.createMany({ data: input.intervals.map((interval) => ({ ...interval, providerId: id })) }),
    ]);
    return [...input.intervals].sort((a, b) => a.dayOfWeek - b.dayOfWeek || a.startTime.localeCompare(b.startTime));
  }

  async addBlock(
    db: PrismaClient, actor: User, timeZone: string, id: string, input: CreateScheduleBlockInput,
  ): Promise<ScheduleBlockDto> {
    await this.findManageable(db, actor, id);
    const block = await db.scheduleBlock.create({
      data: {
        providerId: id,
        startsAt:   localDateTimeToUtc(input.startsAt, timeZone),
        endsAt:     localDateTimeToUtc(input.endsAt, timeZone),
        reason:     input.reason ?? null,
      },
    });
    return toBlockDto(block);
  }

  async removeBlock(db: PrismaClient, actor: User, id: string, blockId: string): Promise<{ id: string }> {
    await this.findManageable(db, actor, id);
    const { count } = await db.scheduleBlock.deleteMany({ where: { id: blockId, providerId: id } });
    if (count === 0) throw new NotFoundException('Schedule block not found');
    return { id: blockId };
  }

  async availability(
    db: PrismaClient, timeZone: string, id: string, query: AvailabilityQuery, now = new Date(),
  ): Promise<AvailabilityDto> {
    const provider = await this.findOrFail(db, id);
    const dayStart = zonedToUtc(query.date, '00:00', timeZone);
    const dayEnd   = zonedToUtc(nextDate(query.date), '00:00', timeZone);
    const overlapsDay = { startsAt: { lt: dayEnd }, endsAt: { gt: dayStart } };

    const [windows, blocks, appointments] = await Promise.all([
      db.schedule.findMany({
        where:   { providerId: id, dayOfWeek: dayOfWeekOf(query.date), isActive: true },
        orderBy: { startTime: 'asc' },
        select:  { startTime: true, endTime: true },
      }),
      db.scheduleBlock.findMany({ where: { providerId: id, ...overlapsDay }, orderBy: { startsAt: 'asc' } }),
      db.appointment.findMany({
        where:  { providerId: id, status: { notIn: [...FREEING_STATUSES] }, ...overlapsDay },
        select: { startsAt: true, endsAt: true },
      }),
    ]);

    const durationMinutes = query.duration ?? provider.defaultDuration;
    const slots = computeSlots({
      date: query.date, timeZone, windows, durationMinutes, now,
      busy: [...blocks, ...appointments],
    });

    return {
      providerId: id,
      date:       query.date,
      timeZone,
      durationMinutes,
      schedule:   windows,
      blocks:     blocks.map(toBlockDto),
      slots:      slots.map(({ startsAt, endsAt }) => ({ startsAt: startsAt.toISOString(), endsAt: endsAt.toISOString() })),
    };
  }

  private async findOrFail(db: PrismaClient, id: string) {
    const provider = await db.provider.findUnique({ where: { id } });
    if (!provider) throw new NotFoundException('Provider not found');
    return provider;
  }

  /** Administración y recepción gestionan cualquier agenda; un médico, solo la suya. */
  private async findManageable(db: PrismaClient, actor: User, id: string) {
    const provider = await this.findOrFail(db, id);
    if (!canManageSchedule(actor.role, provider.userId === actor.id)) {
      throw new ForbiddenException('Cannot manage this provider schedule');
    }
    return provider;
  }
}

async function withConflictCheck<T>(operation: () => Promise<T>): Promise<T> {
  try {
    return await operation();
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      const target = String((error.meta?.target as string[] | string | undefined) ?? '');
      throw new ConflictException(
        target.includes('license') ? 'A provider with this license number already exists' : 'User is already a provider',
      );
    }
    throw error;
  }
}

function toDto(provider: ProviderWithUser): ProviderDto {
  return {
    id:              provider.id,
    userId:          provider.userId,
    firstName:       provider.user.firstName,
    lastName:        provider.user.lastName,
    specialty:       provider.specialty,
    licenseNumber:   provider.licenseNumber,
    defaultDuration: provider.defaultDuration,
  };
}

function toBlockDto(block: ScheduleBlock): ScheduleBlockDto {
  return {
    id:       block.id,
    startsAt: block.startsAt.toISOString(),
    endsAt:   block.endsAt.toISOString(),
    reason:   block.reason,
  };
}
