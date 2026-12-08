import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, type AppointmentStatus, type PrismaClient } from '@medicalos/db';
import { canTransition, FREEING_APPOINTMENT_STATUSES } from '@medicalos/types';
import type {
  CreateAppointmentInput,
  ListAppointmentsQuery,
  UpdateAppointmentStatusInput,
} from '@medicalos/validations';
import { dayOfWeekOf, nextDate, utcToZoned, zonedToUtc } from '../agenda/zoned-time';

export interface AppointmentDto {
  id:                 string;
  startsAt:           string;
  endsAt:             string;
  status:             AppointmentStatus;
  reason:             string | null;
  cancelledAt:        string | null;
  cancellationReason: string | null;
  createdAt:          string;
  provider:           { id: string; firstName: string; lastName: string; specialty: string };
  patient:            { id: string; firstName: string; lastName: string; phone: string };
}

/**
 * Motivos de conflicto al agendar, para que el web muestre un mensaje claro.
 * - OUTSIDE_SCHEDULE: fuera del horario del médico ese día
 * - BLOCKED: choca con un bloqueo (vacaciones, junta…)
 * - SLOT_TAKEN: choca con otra cita activa del médico
 * - IN_PAST: el horario ya pasó
 * - INVALID_TRANSITION / TOO_EARLY: cambio de estado no permitido o antes de tiempo
 */
export type AppointmentConflictCode =
  | 'OUTSIDE_SCHEDULE' | 'BLOCKED' | 'SLOT_TAKEN' | 'IN_PAST' | 'INVALID_TRANSITION' | 'TOO_EARLY';

const conflict = (code: AppointmentConflictCode, message: string) => new ConflictException({ code, message });

const INCLUDE = {
  provider: { select: { id: true, specialty: true, user: { select: { firstName: true, lastName: true } } } },
  patient:  { select: { id: true, firstName: true, lastName: true, phone: true } },
} satisfies Prisma.AppointmentInclude;
type AppointmentWithRelations = Prisma.AppointmentGetPayload<{ include: typeof INCLUDE }>;

const ACTIVE = { status: { notIn: [...FREEING_APPOINTMENT_STATUSES] } } satisfies Prisma.AppointmentWhereInput;

/** Historial de un paciente: las más recientes primero, con tope. */
const PATIENT_HISTORY_LIMIT = 100;

@Injectable()
export class AppointmentsService {
  async list(db: PrismaClient, timeZone: string, query: ListAppointmentsQuery): Promise<AppointmentDto[]> {
    const where: Prisma.AppointmentWhereInput = {
      ...(query.providerId ? { providerId: query.providerId } : {}),
      ...(query.patientId ? { patientId: query.patientId } : {}),
    };
    if (query.from && query.to) {
      where.startsAt = { gte: zonedToUtc(query.from, '00:00', timeZone), lt: zonedToUtc(nextDate(query.to), '00:00', timeZone) };
    }
    const byRange = Boolean(query.from);
    const rows = await db.appointment.findMany({
      where,
      include: INCLUDE,
      orderBy: [{ startsAt: byRange ? 'asc' : 'desc' }, { id: 'asc' }],
      ...(byRange ? {} : { take: PATIENT_HISTORY_LIMIT }),
    });
    return rows.map(toDto);
  }

  async get(db: PrismaClient, id: string): Promise<AppointmentDto> {
    const appointment = await db.appointment.findUnique({ where: { id }, include: INCLUDE });
    if (!appointment) throw new NotFoundException('Appointment not found');
    return toDto(appointment);
  }

  /**
   * Agenda una cita dentro del horario del médico, sin bloqueos ni otra cita activa encima.
   * La restricción `appointments_no_overlap` cubre la carrera de dos personas agendando a la vez.
   */
  async create(db: PrismaClient, timeZone: string, input: CreateAppointmentInput, now = new Date()): Promise<AppointmentDto> {
    const [provider, patient] = await Promise.all([
      db.provider.findUnique({ where: { id: input.providerId } }),
      db.patient.findFirst({ where: { id: input.patientId, deletedAt: null }, select: { id: true } }),
    ]);
    if (!provider) throw new NotFoundException('Provider not found');
    if (!patient) throw new NotFoundException('Patient not found');

    const startsAt = new Date(input.startsAt);
    const endsAt   = new Date(startsAt.getTime() + (input.durationMinutes ?? provider.defaultDuration) * 60_000);
    if (startsAt < now) throw conflict('IN_PAST', 'Appointment must start in the future');

    const { date } = utcToZoned(startsAt, timeZone);
    const windows = await db.schedule.findMany({
      where:  { providerId: provider.id, dayOfWeek: dayOfWeekOf(date), isActive: true },
      select: { startTime: true, endTime: true },
    });
    const fits = windows.some((window) =>
      zonedToUtc(date, window.startTime, timeZone) <= startsAt && endsAt <= zonedToUtc(date, window.endTime, timeZone));
    if (!fits) throw conflict('OUTSIDE_SCHEDULE', 'Outside provider schedule');

    const overlap = { providerId: provider.id, startsAt: { lt: endsAt }, endsAt: { gt: startsAt } };
    const [block, taken] = await Promise.all([
      db.scheduleBlock.findFirst({ where: overlap, select: { id: true } }),
      db.appointment.findFirst({ where: { ...overlap, ...ACTIVE }, select: { id: true } }),
    ]);
    if (block) throw conflict('BLOCKED', 'Provider schedule is blocked');
    if (taken) throw conflict('SLOT_TAKEN', 'Slot already taken');

    try {
      const created = await db.appointment.create({
        data:    { providerId: provider.id, patientId: patient.id, startsAt, endsAt, reason: input.reason ?? null },
        include: INCLUDE,
      });
      return toDto(created);
    } catch (error) {
      if (isOverlapViolation(error)) throw conflict('SLOT_TAKEN', 'Slot already taken');
      throw error;
    }
  }

  /** Mueve la cita por su ciclo: confirmar, iniciar, completar, cancelar o marcar "no asistió". */
  async updateStatus(
    db: PrismaClient, id: string, input: UpdateAppointmentStatusInput, now = new Date(),
  ): Promise<AppointmentDto> {
    const current = await db.appointment.findUnique({ where: { id } });
    if (!current) throw new NotFoundException('Appointment not found');
    if (!canTransition(current.status, input.status)) {
      throw conflict('INVALID_TRANSITION', `Cannot change appointment from ${current.status} to ${input.status}`);
    }
    if (input.status === 'NO_SHOW' && now < current.startsAt) {
      throw conflict('TOO_EARLY', 'Cannot mark as no-show before the appointment starts');
    }
    if (input.cancellationReason && input.status !== 'CANCELLED') {
      throw new BadRequestException('Cancellation reason only applies when cancelling');
    }

    // Condición sobre el estado leído: si otra persona lo cambió entretanto, no se pisa su cambio
    const { count } = await db.appointment.updateMany({
      where: { id, status: current.status },
      data:  {
        status: input.status,
        ...(input.status === 'CANCELLED' ? { cancelledAt: now, cancellationReason: input.cancellationReason ?? null } : {}),
      },
    });
    if (count === 0) throw conflict('INVALID_TRANSITION', 'Appointment changed meanwhile; reload and try again');
    return this.get(db, id);
  }
}

/** Violación de `appointments_no_overlap` (SQLSTATE 23P01), que Prisma no traduce a un código propio. */
function isOverlapViolation(error: unknown): boolean {
  const message = error instanceof Error ? error.message : '';
  return message.includes('appointments_no_overlap') || message.includes('23P01');
}

function toDto(appointment: AppointmentWithRelations): AppointmentDto {
  return {
    id:                 appointment.id,
    startsAt:           appointment.startsAt.toISOString(),
    endsAt:             appointment.endsAt.toISOString(),
    status:             appointment.status,
    reason:             appointment.reason,
    cancelledAt:        appointment.cancelledAt?.toISOString() ?? null,
    cancellationReason: appointment.cancellationReason,
    createdAt:          appointment.createdAt.toISOString(),
    provider: {
      id:        appointment.provider.id,
      firstName: appointment.provider.user.firstName,
      lastName:  appointment.provider.user.lastName,
      specialty: appointment.provider.specialty,
    },
    patient: appointment.patient,
  };
}
