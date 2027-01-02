import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, type AppointmentStatus, type EncounterStatus, type PrismaClient } from '@medicalos/db';
import { canTransition, EDITABLE_APPOINTMENT_STATUSES, FREEING_APPOINTMENT_STATUSES } from '@medicalos/types';
import type {
  CreateAppointmentInput,
  ListAppointmentsQuery,
  UpdateAppointmentInput,
  UpdateAppointmentStatusInput,
} from '@medicalos/validations';
import { violates } from '../agenda/providers.service';
import { dayOfWeekOf, nextDate, utcToZoned, zonedToUtc } from '../agenda/zoned-time';
import { serviceForProvider } from '../services/services.service';

export interface AppointmentDto {
  id:                 string;
  startsAt:           string;
  endsAt:             string;
  status:             AppointmentStatus;
  reason:             string | null;
  /** Hora en que se registró la llegada del paciente (pasó a "En espera") */
  arrivedAt:          string | null;
  cancelledAt:        string | null;
  cancellationReason: string | null;
  createdAt:          string;
  provider:           { id: string; firstName: string; lastName: string; specialty: string };
  patient:            { id: string; firstName: string; lastName: string; phone: string };
  branch:             { id: string; name: string };
  room:               { id: string; name: string } | null;
  /** Servicio elegido al agendar; `price` es el precio actual del catálogo (`"600.00"`) */
  service:            { id: string; name: string; price: string } | null;
  /** Consulta de la cita, si ya se abrió (sin contenido clínico) */
  encounter:          { id: string; status: EncounterStatus } | null;
}

export interface AppointmentDetailDto extends AppointmentDto {
  /** Cuándo se le recordó al paciente el horario actual; null = no se ha enviado */
  reminderSentAt: string | null;
}

/**
 * Motivos de conflicto al agendar, para que el web muestre un mensaje claro.
 * - OUTSIDE_SCHEDULE: fuera del horario del médico ese día
 * - BLOCKED: choca con un bloqueo (vacaciones, junta…)
 * - SLOT_TAKEN: choca con otra cita activa del médico
 * - ROOM_TAKEN: el consultorio del turno ya tiene otra cita a esa hora (de otro médico)
 * - IN_PAST: el horario ya pasó
 * - INVALID_TRANSITION / TOO_EARLY: cambio de estado o edición no permitidos, o antes de tiempo (la llegada solo
 *   se registra el día de la cita y "no asistió", cuando ya pasó la hora)
 */
export type AppointmentConflictCode =
  | 'OUTSIDE_SCHEDULE' | 'BLOCKED' | 'SLOT_TAKEN' | 'ROOM_TAKEN' | 'IN_PAST' | 'INVALID_TRANSITION' | 'TOO_EARLY';

const conflict = (code: AppointmentConflictCode, message: string) => new ConflictException({ code, message });

const INCLUDE = {
  provider: { select: { id: true, specialty: true, user: { select: { firstName: true, lastName: true } } } },
  patient:  { select: { id: true, firstName: true, lastName: true, phone: true } },
  branch:   { select: { id: true, name: true } },
  room:     { select: { id: true, name: true } },
  service:  { select: { id: true, name: true, price: true } },
  encounter: { select: { id: true, status: true } },
} satisfies Prisma.AppointmentInclude;
type AppointmentWithRelations = Prisma.AppointmentGetPayload<{ include: typeof INCLUDE }>;

const ACTIVE = { status: { notIn: [...FREEING_APPOINTMENT_STATUSES] } } satisfies Prisma.AppointmentWhereInput;

/** Historial de un paciente: las más recientes primero, con tope. */
const PATIENT_HISTORY_LIMIT = 100;

@Injectable()
export class AppointmentsService {
  async list(db: PrismaClient, timeZone: string, query: ListAppointmentsQuery): Promise<AppointmentDto[]> {
    const where = whereOf(timeZone, query);
    const byRange = Boolean(query.from);
    const rows = await db.appointment.findMany({
      where,
      include: INCLUDE,
      orderBy: [{ startsAt: byRange ? 'asc' : 'desc' }, { id: 'asc' }],
      ...(byRange ? {} : { take: PATIENT_HISTORY_LIMIT }),
    });
    return rows.map(toDto);
  }

  /** Cuántas citas hay cada día (hora local), sin las canceladas. Solo los días con citas, en orden. */
  async countByDay(db: PrismaClient, timeZone: string, query: ListAppointmentsQuery): Promise<{ date: string; count: number }[]> {
    const rows = await db.appointment.findMany({
      where: { ...whereOf(timeZone, query), ...ACTIVE },
      select: { startsAt: true },
      orderBy: { startsAt: 'asc' },
    });
    const counts = new Map<string, number>();
    for (const { startsAt } of rows) {
      const { date } = utcToZoned(startsAt, timeZone);
      counts.set(date, (counts.get(date) ?? 0) + 1);
    }
    return [...counts].map(([date, count]) => ({ date, count }));
  }

  async get(db: PrismaClient, id: string): Promise<AppointmentDetailDto> {
    const appointment = await db.appointment.findUnique({
      where: { id }, include: { ...INCLUDE, reminders: { where: { status: 'SENT' }, select: { startsAt: true, sentAt: true } } },
    });
    if (!appointment) throw new NotFoundException('Appointment not found');
    // Si se reprogramó, el recordatorio del horario anterior ya no cuenta
    const reminder = appointment.reminders.find(({ startsAt }) => startsAt.getTime() === appointment.startsAt.getTime());
    return { ...toDto(appointment), reminderSentAt: reminder?.sentAt?.toISOString() ?? null };
  }

  /**
   * Agenda una cita dentro del horario del médico, sin bloqueos ni otra cita activa encima.
   * Hereda la sucursal y el consultorio del turno en que cae.
   * Las restricciones `appointments_no_overlap` y `appointments_room_no_overlap` cubren la carrera
   * de dos personas agendando a la vez.
   */
  async create(db: PrismaClient, timeZone: string, input: CreateAppointmentInput, now = new Date()): Promise<AppointmentDto> {
    const [provider, patient] = await Promise.all([
      db.provider.findUnique({ where: { id: input.providerId } }),
      db.patient.findFirst({ where: { id: input.patientId, deletedAt: null }, select: { id: true } }),
    ]);
    if (!provider) throw new NotFoundException('Provider not found');
    if (!patient) throw new NotFoundException('Patient not found');

    const service  = input.serviceId ? await serviceForProvider(db, provider.id, input.serviceId) : null;
    const duration = service?.durationMinutes ?? input.durationMinutes ?? provider.defaultDuration;
    const startsAt = new Date(input.startsAt);
    const endsAt   = new Date(startsAt.getTime() + duration * 60_000);
    const window   = await this.place(db, timeZone, { providerId: provider.id, startsAt, endsAt }, now);

    try {
      const created = await db.appointment.create({
        data: {
          providerId: provider.id, patientId: patient.id, branchId: window.branchId, roomId: window.roomId,
          serviceId: service?.id ?? null, startsAt, endsAt, reason: input.reason ?? null,
        },
        include: INCLUDE,
      });
      return toDto(created);
    } catch (error) {
      throw overlapConflict(error) ?? error;
    }
  }

  /**
   * Edita o reprograma. Solo antes de que el paciente llegue y sin consulta abierta. Un horario nuevo vuelve la cita a
   * "Programada": el paciente confirmó el anterior. Si no cambia médico ni servicio, conserva su duración.
   */
  async update(db: PrismaClient, timeZone: string, id: string, input: UpdateAppointmentInput, now = new Date()): Promise<AppointmentDto> {
    const current = await db.appointment.findUnique({ where: { id }, include: INCLUDE });
    if (!current) throw new NotFoundException('Appointment not found');
    if (!EDITABLE_APPOINTMENT_STATUSES.includes(current.status) || current.encounter) {
      throw conflict('INVALID_TRANSITION', 'Appointment can no longer be edited');
    }

    const providerId = input.providerId ?? current.providerId;
    const serviceId  = input.serviceId === undefined ? current.serviceId : input.serviceId;
    const startsAt   = input.startsAt ? new Date(input.startsAt) : current.startsAt;
    const moved      = startsAt.getTime() !== current.startsAt.getTime();
    const reassigned = providerId !== current.providerId || serviceId !== current.serviceId;

    const data: Prisma.AppointmentUncheckedUpdateManyInput = input.reason === undefined ? {} : { reason: input.reason };
    if (moved || reassigned) {
      const duration = reassigned
        ? await this.durationOf(db, providerId, serviceId)
        : (current.endsAt.getTime() - current.startsAt.getTime()) / 60_000;
      const endsAt = new Date(startsAt.getTime() + duration * 60_000);
      const { branchId, roomId } = await this.place(db, timeZone, { providerId, startsAt, endsAt, exceptId: id }, now);
      Object.assign(data, { providerId, serviceId, startsAt, endsAt, branchId, roomId, ...(moved ? { status: 'PENDING' } : {}) });
    }

    try {
      // Condición sobre lo leído: si otra persona la cambió o abrió su consulta entretanto, no se pisa
      const { count } = await db.appointment.updateMany({ where: { id, updatedAt: current.updatedAt, encounter: { is: null } }, data });
      if (count === 0) throw conflict('INVALID_TRANSITION', 'Appointment changed meanwhile; reload and try again');
    } catch (error) {
      throw overlapConflict(error) ?? error;
    }
    return this.get(db, id);
  }

  private async durationOf(db: PrismaClient, providerId: string, serviceId: string | null): Promise<number> {
    const provider = await db.provider.findUnique({ where: { id: providerId } });
    if (!provider) throw new NotFoundException('Provider not found');
    return serviceId ? (await serviceForProvider(db, providerId, serviceId)).durationMinutes : provider.defaultDuration;
  }

  /** Turno del médico en que cabe la cita, si el espacio está libre; si no, el conflicto. `exceptId`: la cita que se mueve. */
  private async place(
    db: PrismaClient, timeZone: string,
    { providerId, startsAt, endsAt, exceptId }: { providerId: string; startsAt: Date; endsAt: Date; exceptId?: string }, now: Date,
  ): Promise<{ branchId: string; roomId: string | null }> {
    if (startsAt < now) throw conflict('IN_PAST', 'Appointment must start in the future');

    const { date } = utcToZoned(startsAt, timeZone);
    const windows = await db.schedule.findMany({
      where:  { providerId, dayOfWeek: dayOfWeekOf(date), isActive: true },
      select: { startTime: true, endTime: true, branchId: true, roomId: true },
    });
    const window = windows.find((item) =>
      zonedToUtc(date, item.startTime, timeZone) <= startsAt && endsAt <= zonedToUtc(date, item.endTime, timeZone));
    if (!window) throw conflict('OUTSIDE_SCHEDULE', 'Outside provider schedule');

    const during = { startsAt: { lt: endsAt }, endsAt: { gt: startsAt } };
    const others  = { ...ACTIVE, ...(exceptId ? { id: { not: exceptId } } : {}) };
    const overlap = { providerId, ...during };
    const [block, taken, roomTaken] = await Promise.all([
      db.scheduleBlock.findFirst({ where: overlap, select: { id: true } }),
      db.appointment.findFirst({ where: { ...overlap, ...others }, select: { id: true } }),
      window.roomId
        ? db.appointment.findFirst({ where: { roomId: window.roomId, ...during, ...others }, select: { id: true } })
        : Promise.resolve(null),
    ]);
    if (block) throw conflict('BLOCKED', 'Provider schedule is blocked');
    if (taken) throw conflict('SLOT_TAKEN', 'Slot already taken');
    if (roomTaken) throw conflict('ROOM_TAKEN', 'Room already taken at that time');
    return window;
  }

  /** Mueve la cita por su ciclo: confirmar, iniciar, completar, cancelar o marcar "no asistió". */
  async updateStatus(
    db: PrismaClient, timeZone: string, id: string, input: UpdateAppointmentStatusInput, now = new Date(),
  ): Promise<AppointmentDto> {
    const current = await db.appointment.findUnique({ where: { id } });
    if (!current) throw new NotFoundException('Appointment not found');
    if (!canTransition(current.status, input.status)) {
      throw conflict('INVALID_TRANSITION', `Cannot change appointment from ${current.status} to ${input.status}`);
    }
    if (input.status === 'NO_SHOW' && now < current.startsAt) {
      throw conflict('TOO_EARLY', 'Cannot mark as no-show before the appointment starts');
    }
    if (input.status === 'WAITING' && utcToZoned(now, timeZone).date < utcToZoned(current.startsAt, timeZone).date) {
      throw conflict('TOO_EARLY', 'Arrival can only be registered on the day of the appointment');
    }
    if (input.cancellationReason && input.status !== 'CANCELLED') {
      throw new BadRequestException('Cancellation reason only applies when cancelling');
    }

    // Condición sobre el estado leído: si otra persona lo cambió entretanto, no se pisa su cambio
    const { count } = await db.appointment.updateMany({
      where: { id, status: current.status },
      data:  {
        status: input.status,
        ...(input.status === 'WAITING' ? { arrivedAt: now } : {}),
        ...(input.status === 'CANCELLED' ? { cancelledAt: now, cancellationReason: input.cancellationReason ?? null } : {}),
      },
    });
    if (count === 0) throw conflict('INVALID_TRANSITION', 'Appointment changed meanwhile; reload and try again');
    return this.get(db, id);
  }
}

/** Restricción de la base cuando dos personas ocupan el mismo espacio a la vez. */
function overlapConflict(error: unknown): ConflictException | null {
  if (violates(error, 'appointments_room_no_overlap')) return conflict('ROOM_TAKEN', 'Room already taken at that time');
  if (violates(error, 'appointments_no_overlap')) return conflict('SLOT_TAKEN', 'Slot already taken');
  return null;
}

function whereOf(timeZone: string, query: ListAppointmentsQuery): Prisma.AppointmentWhereInput {
  return {
    ...(query.providerId ? { providerId: query.providerId } : {}),
    ...(query.patientId ? { patientId: query.patientId } : {}),
    ...(query.branchId ? { branchId: query.branchId } : {}),
    ...(query.from && query.to
      ? { startsAt: { gte: zonedToUtc(query.from, '00:00', timeZone), lt: zonedToUtc(nextDate(query.to), '00:00', timeZone) } }
      : {}),
  };
}

function toDto(appointment: AppointmentWithRelations): AppointmentDto {
  return {
    id:                 appointment.id,
    startsAt:           appointment.startsAt.toISOString(),
    endsAt:             appointment.endsAt.toISOString(),
    status:             appointment.status,
    reason:             appointment.reason,
    arrivedAt:          appointment.arrivedAt?.toISOString() ?? null,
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
    branch:  appointment.branch,
    room:    appointment.room,
    service: appointment.service && { ...appointment.service, price: appointment.service.price.toFixed(2) },
    encounter: appointment.encounter ?? null,
  };
}
