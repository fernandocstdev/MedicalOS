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
  FREEING_APPOINTMENT_STATUSES,
  hasRole,
  PROVIDER_ELIGIBLE_ROLES,
  providerStatusOf,
  type PlanType,
  type ProviderStatusName,
} from '@medicalos/types';
import type {
  AvailabilityQuery,
  AvailabilityRangeQuery,
  CreateProviderInput,
  CreateScheduleBlockInput,
  UpdateProviderInput,
  WeeklyScheduleInput,
} from '@medicalos/validations';
import { assertRoomForDoctor } from '../common/plan-limits';
import { serviceForProvider } from '../services/services.service';
import { resolveSpecialtyId } from './specialties';
import { computeSlots } from './availability';
import { dayOfWeekOf, localDateTimeToUtc, nextDate, zonedToUtc } from './zoned-time';

export interface ProviderDto {
  id:              string;
  userId:          string;
  firstName:       string;
  lastName:        string;
  specialty:       string;
  licenseNumber:   string;
  degreeInstitution: string | null;
  defaultDuration: number;
}

/** Renglón de la lista. */
export type ProviderListItemDto = ProviderDto & { status: ProviderStatusName };

export interface ScheduleIntervalDto {
  dayOfWeek: number;
  startTime: string;
  endTime:   string;
  branchId:  string;
  roomId:    string | null;
}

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
  /** Horario del médico ese día (vacío si no consulta), con la sucursal y el consultorio de cada turno */
  schedule:        Omit<ScheduleIntervalDto, 'dayOfWeek'>[];
  /** Bloqueos que tocan ese día */
  blocks:          ScheduleBlockDto[];
  /** Espacios libres; heredan la sucursal y el consultorio de su turno */
  slots:           { startsAt: string; endsAt: string; branchId: string; roomId: string | null }[];
}

/** Un turno usa un consultorio que otro médico tiene a la misma hora ese día. */
export interface RoomConflictDto { index: number; providerId: string; startTime: string; endTime: string }

const WITH_USER = { user: { select: { firstName: true, lastName: true } } } satisfies Prisma.ProviderInclude;
const PROVIDER_ORDER = [{ user: { lastName: 'asc' } }, { user: { firstName: 'asc' } }] satisfies Prisma.ProviderOrderByWithRelationInput[];
type ProviderWithUser = Prisma.ProviderGetPayload<{ include: typeof WITH_USER }>;

@Injectable()
export class ProvidersService {
  async list(db: PrismaClient, now = new Date()): Promise<ProviderListItemDto[]> {
    const providers = await db.provider.findMany({
      where:   { user: { isActive: true } },
      include: {
        ...WITH_USER,
        // Basta uno de cada uno para saber si tiene horario y si está bloqueado en este momento
        schedules:      { where: { isActive: true }, select: { id: true }, take: 1 },
        scheduleBlocks: { where: { startsAt: { lte: now }, endsAt: { gt: now } }, select: { id: true }, take: 1 },
      },
      orderBy: PROVIDER_ORDER,
    });
    return providers.map((provider) => ({
      ...toDto(provider),
      status: providerStatusOf({ hasSchedule: provider.schedules.length > 0, isBlocked: provider.scheduleBlocks.length > 0 }),
    }));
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
      schedule: provider.schedules.map(({ dayOfWeek, startTime, endTime, branchId, roomId }) => ({ dayOfWeek, startTime, endTime, branchId, roomId })),
      blocks:   provider.scheduleBlocks.map(toBlockDto),
    };
  }

  async create(db: PrismaClient, plan: PlanType, input: CreateProviderInput): Promise<ProviderDto> {
    const user = await db.user.findUnique({ where: { id: input.userId }, include: { provider: true } });
    if (!user || !user.isActive) throw new NotFoundException('User not found');
    if (!hasRole(user.role, PROVIDER_ELIGIBLE_ROLES)) throw new BadRequestException('User role cannot be a provider');
    if (user.provider) throw new ConflictException('User is already a provider');

    await assertRoomForDoctor(db, plan);

    const specialtyId = await resolveSpecialtyId(db, input.specialty);
    const provider = await withConflictCheck(() => db.provider.create({ data: { ...input, specialtyId }, include: WITH_USER }));
    return toDto(provider);
  }

  async update(db: PrismaClient, id: string, input: UpdateProviderInput): Promise<ProviderDto> {
    await this.findOrFail(db, id);
    const data = input.specialty === undefined ? input : { ...input, specialtyId: await resolveSpecialtyId(db, input.specialty) };
    const provider = await withConflictCheck(() => db.provider.update({ where: { id }, data, include: WITH_USER }));
    return toDto(provider);
  }

  /**
   * Reemplaza el horario semanal completo (lo que el editor muestra es lo que queda).
   * Cada turno va en una sucursal activa y, si se indica, en un consultorio activo de esa sucursal
   * que ningún otro médico ocupe a la misma hora (`schedules_room_no_overlap` lo garantiza en la base).
   */
  async replaceSchedule(db: PrismaClient, actor: User, id: string, input: WeeklyScheduleInput): Promise<ScheduleIntervalDto[]> {
    await this.findManageable(db, actor, id);
    const intervals = input.intervals.map((interval) => ({ ...interval, roomId: interval.roomId ?? null }));
    await this.assertPlaces(db, id, intervals);

    try {
      await db.$transaction([
        db.schedule.deleteMany({ where: { providerId: id } }),
        db.schedule.createMany({ data: intervals.map((interval) => ({ ...interval, providerId: id })) }),
      ]);
    } catch (error) {
      if (violates(error, 'schedules_room_no_overlap')) {
        throw new ConflictException({ code: 'ROOM_TAKEN', message: 'Room already taken by another provider', conflicts: [] });
      }
      throw error;
    }
    return [...intervals].sort((a, b) => a.dayOfWeek - b.dayOfWeek || a.startTime.localeCompare(b.startTime));
  }

  /** Sucursales y consultorios válidos, y consultorios libres de otros médicos en esos horarios. */
  private async assertPlaces(db: PrismaClient, providerId: string, intervals: ScheduleIntervalDto[]) {
    if (intervals.length === 0) return;
    const branchIds = [...new Set(intervals.map((interval) => interval.branchId))];
    const roomIds   = [...new Set(intervals.flatMap((interval) => (interval.roomId ? [interval.roomId] : [])))];
    const [branches, rooms, taken] = await Promise.all([
      db.branch.findMany({ where: { id: { in: branchIds }, isActive: true }, select: { id: true } }),
      roomIds.length > 0
        ? db.room.findMany({ where: { id: { in: roomIds }, isActive: true }, select: { id: true, branchId: true } })
        : Promise.resolve([]),
      roomIds.length > 0
        ? db.schedule.findMany({
            where:  { roomId: { in: roomIds }, isActive: true, providerId: { not: providerId } },
            select: { providerId: true, roomId: true, dayOfWeek: true, startTime: true, endTime: true },
          })
        : Promise.resolve([]),
    ]);

    const errors: { path: string; message: string }[] = [];
    const activeBranches = new Set(branches.map((branch) => branch.id));
    intervals.forEach((interval, index) => {
      if (!activeBranches.has(interval.branchId)) {
        errors.push({ path: `intervals.${index}.branchId`, message: 'La sucursal no existe o está desactivada' });
      } else if (interval.roomId && rooms.find((room) => room.id === interval.roomId)?.branchId !== interval.branchId) {
        errors.push({ path: `intervals.${index}.roomId`, message: 'El consultorio no existe, está desactivado o es de otra sucursal' });
      }
    });
    if (errors.length > 0) throw new BadRequestException({ message: 'Invalid branch or room', errors });

    const conflicts: RoomConflictDto[] = [];
    intervals.forEach((interval, index) => {
      const other = taken.find((row) => row.roomId === interval.roomId && row.dayOfWeek === interval.dayOfWeek
        && row.startTime < interval.endTime && interval.startTime < row.endTime);
      if (other) conflicts.push({ index, providerId: other.providerId, startTime: other.startTime, endTime: other.endTime });
    });
    if (conflicts.length > 0) {
      throw new ConflictException({ code: 'ROOM_TAKEN', message: 'Room already taken by another provider', conflicts });
    }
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

    const windows = await db.schedule.findMany({
      where:   {
        providerId: id, dayOfWeek: dayOfWeekOf(query.date), isActive: true,
        ...(query.branchId ? { branchId: query.branchId } : {}),
      },
      orderBy: { startTime: 'asc' },
      select:  { startTime: true, endTime: true, branchId: true, roomId: true },
    });
    const roomIds = [...new Set(windows.flatMap((window) => (window.roomId ? [window.roomId] : [])))];
    const active  = {
      status: { notIn: [...FREEING_APPOINTMENT_STATUSES] }, ...overlapsDay,
      ...(query.excludeAppointmentId ? { id: { not: query.excludeAppointmentId } } : {}),
    };
    const [blocks, appointments, roomAppointments] = await Promise.all([
      db.scheduleBlock.findMany({ where: { providerId: id, ...overlapsDay }, orderBy: { startsAt: 'asc' } }),
      db.appointment.findMany({ where: { providerId: id, ...active }, select: { startsAt: true, endsAt: true } }),
      // Citas de otros médicos en los consultorios de sus turnos (si un horario cambió después de agendarlas)
      roomIds.length > 0
        ? db.appointment.findMany({
            where:  { roomId: { in: roomIds }, providerId: { not: id }, ...active },
            select: { startsAt: true, endsAt: true, roomId: true },
          })
        : Promise.resolve([]),
    ]);

    const service = query.serviceId ? await serviceForProvider(db, id, query.serviceId) : null;
    const durationMinutes = service?.durationMinutes ?? query.duration ?? provider.defaultDuration;
    return toAvailabilityDto({
      providerId: id, date: query.date, timeZone, durationMinutes, windows, blocks, now,
      appointments: [...appointments.map((a) => ({ ...a, providerId: id, roomId: null })), ...roomAppointments.map((a) => ({ ...a, providerId: null }))],
    });
  }

  /**
   * Disponibilidad de todos los médicos activos (o de uno) para cada día del rango, en el orden de `list`
   * y luego por fecha. Son cuatro consultas en total, sin importar cuántos médicos tenga la clínica.
   */
  async availabilityRange(
    db: PrismaClient, timeZone: string, query: AvailabilityRangeQuery, now = new Date(),
  ): Promise<AvailabilityDto[]> {
    const providers = await db.provider.findMany({
      where:   { user: { isActive: true }, ...(query.providerId ? { id: query.providerId } : {}) },
      orderBy: PROVIDER_ORDER,
      select:  { id: true, defaultDuration: true },
    });
    if (query.providerId && providers.length === 0) throw new NotFoundException('Provider not found');

    const days: string[] = [];
    for (let day = query.from; day <= query.to; day = nextDate(day)) days.push(day);
    const overlapsRange = {
      startsAt: { lt: zonedToUtc(nextDate(query.to), '00:00', timeZone) },
      endsAt:   { gt: zonedToUtc(query.from, '00:00', timeZone) },
    };
    const ofProviders = { providerId: { in: providers.map(({ id }) => id) } };

    const [windows, blocks] = await Promise.all([
      db.schedule.findMany({
        where:   {
          ...ofProviders, isActive: true, dayOfWeek: { in: days.map(dayOfWeekOf) },
          ...(query.branchId ? { branchId: query.branchId } : {}),
        },
        orderBy: { startTime: 'asc' },
        select:  { providerId: true, dayOfWeek: true, startTime: true, endTime: true, branchId: true, roomId: true },
      }),
      db.scheduleBlock.findMany({ where: { ...ofProviders, ...overlapsRange }, orderBy: { startsAt: 'asc' } }),
    ]);
    const roomIds = [...new Set(windows.flatMap((window) => (window.roomId ? [window.roomId] : [])))];
    // También las citas de otros médicos en esos consultorios (si un horario cambió después de agendarlas)
    const appointments = await db.appointment.findMany({
      where:  {
        status: { notIn: [...FREEING_APPOINTMENT_STATUSES] }, ...overlapsRange,
        OR: [ofProviders, ...(roomIds.length > 0 ? [{ roomId: { in: roomIds } }] : [])],
      },
      select: { providerId: true, roomId: true, startsAt: true, endsAt: true },
    });

    return providers.flatMap((provider) => days.map((date) => {
      const dayStart = zonedToUtc(date, '00:00', timeZone);
      const dayEnd   = zonedToUtc(nextDate(date), '00:00', timeZone);
      return toAvailabilityDto({
        providerId: provider.id, date, timeZone, durationMinutes: provider.defaultDuration, appointments, now,
        windows: windows
          .filter((window) => window.providerId === provider.id && window.dayOfWeek === dayOfWeekOf(date))
          .map(({ startTime, endTime, branchId, roomId }) => ({ startTime, endTime, branchId, roomId })),
        blocks: blocks.filter((block) => block.providerId === provider.id && block.startsAt < dayEnd && block.endsAt > dayStart),
      });
    }));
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

interface DayAvailability {
  providerId:      string;
  date:            string;
  timeZone:        string;
  durationMinutes: number;
  /** Turnos del médico ese día */
  windows:         Omit<ScheduleIntervalDto, 'dayOfWeek'>[];
  /** Bloqueos del médico que tocan ese día */
  blocks:          ScheduleBlock[];
  /** Citas activas: ocupan al médico, y a su consultorio aunque sean de otro médico */
  appointments:    { providerId: string | null; roomId: string | null; startsAt: Date; endsAt: Date }[];
  now:             Date;
}

/** Espacios libres de un médico en un día: los de cada turno, sin sus bloqueos, sus citas ni las del consultorio. */
function toAvailabilityDto({ providerId, date, timeZone, durationMinutes, windows, blocks, appointments, now }: DayAvailability): AvailabilityDto {
  const slots = windows.flatMap((window) => computeSlots({
    date, timeZone, windows: [window], durationMinutes, now,
    busy: [...blocks, ...appointments.filter((a) => a.providerId === providerId || (window.roomId !== null && a.roomId === window.roomId))],
  }).map(({ startsAt, endsAt }) => ({
    startsAt: startsAt.toISOString(), endsAt: endsAt.toISOString(), branchId: window.branchId, roomId: window.roomId,
  })));
  return { providerId, date, timeZone, durationMinutes, schedule: windows, blocks: blocks.map(toBlockDto), slots };
}

/** Violación de una restricción `EXCLUDE` (SQLSTATE 23P01) por nombre; Prisma no la traduce. */
export function violates(error: unknown, constraint: string): boolean {
  const message = error instanceof Error ? error.message : '';
  return message.includes(constraint);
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
    degreeInstitution: provider.degreeInstitution,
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
