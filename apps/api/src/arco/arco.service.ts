import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import type { ArcoRequest, Prisma, PrismaClient } from '@medicalos/db';
import { arcoDueDate } from '@medicalos/types';
import type { CreateArcoRequestInput, ListArcoRequestsQuery, ResolveArcoRequestInput } from '@medicalos/validations';
import { utcToZoned } from '../agenda/zoned-time';

interface PersonDto { id: string; firstName: string; lastName: string }

export interface ArcoRequestDto {
  id:          string;
  type:        ArcoRequest['type'];
  status:      ArcoRequest['status'];
  /** `AAAA-MM-DD` */
  receivedOn:  string;
  /** `AAAA-MM-DD`: fecha límite para responder */
  dueOn:       string;
  description: string;
  response:    string | null;
  resolvedAt:  string | null;
  createdAt:   string;
  /** `deleted`: el paciente está dado de baja (sus datos siguen bloqueados por retención) */
  patient:     PersonDto & { deleted: boolean };
  createdBy:   PersonDto;
  resolvedBy:  PersonDto | null;
}

const PERSON = { select: { id: true, firstName: true, lastName: true } } as const;
const INCLUDE = {
  patient:    { select: { id: true, firstName: true, lastName: true, deletedAt: true } },
  createdBy:  PERSON,
  resolvedBy: PERSON,
} satisfies Prisma.ArcoRequestInclude;
type ArcoRequestWithRelations = Prisma.ArcoRequestGetPayload<{ include: typeof INCLUDE }>;

const LIST_LIMIT = 200;

/** Solicitudes de derechos ARCO y de revocación del consentimiento (LFPDPPP). */
@Injectable()
export class ArcoService {
  /** Pendientes primero, la que vence antes arriba; después las resueltas, las más recientes primero. */
  async list(db: PrismaClient, query: ListArcoRequestsQuery): Promise<ArcoRequestDto[]> {
    const rows = await db.arcoRequest.findMany({
      where: {
        ...(query.status ? { status: query.status } : {}),
        ...(query.patientId ? { patientId: query.patientId } : {}),
      },
      // El enum se ordena como se declaró: PENDING primero
      orderBy: [{ status: 'asc' }, { dueOn: 'asc' }, { createdAt: 'desc' }],
      take:    LIST_LIMIT,
      include: INCLUDE,
    });
    return rows.map(toDto);
  }

  async get(db: PrismaClient, id: string): Promise<ArcoRequestDto> {
    const row = await db.arcoRequest.findUnique({ where: { id }, include: INCLUDE });
    if (!row) throw new NotFoundException('ARCO request not found');
    return toDto(row);
  }

  /** Registra una solicitud recibida; también para pacientes dados de baja. */
  async create(
    db: PrismaClient, timeZone: string, userId: string, input: CreateArcoRequestInput, now = new Date(),
  ): Promise<ArcoRequestDto> {
    if (input.receivedOn > utcToZoned(now, timeZone).date) {
      throw new BadRequestException('receivedOn cannot be in the future');
    }
    const patient = await db.patient.findUnique({ where: { id: input.patientId }, select: { id: true } });
    if (!patient) throw new NotFoundException('Patient not found');

    const row = await db.arcoRequest.create({
      data: {
        patientId:   input.patientId,
        type:        input.type,
        receivedOn:  toDate(input.receivedOn),
        dueOn:       toDate(arcoDueDate(input.receivedOn)),
        description: input.description,
        createdById: userId,
      },
      include: INCLUDE,
    });
    return toDto(row);
  }

  /** Resolver es definitivo: una solicitud atendida o improcedente ya no cambia. */
  async resolve(
    db: PrismaClient, id: string, userId: string, input: ResolveArcoRequestInput, now = new Date(),
  ): Promise<ArcoRequestDto> {
    const { count } = await db.arcoRequest.updateMany({
      where: { id, status: 'PENDING' },
      data:  { status: input.status, response: input.response, resolvedAt: now, resolvedById: userId },
    });
    if (count === 0) {
      await this.get(db, id); // 404 si no existe
      throw new ConflictException({ code: 'ALREADY_RESOLVED', message: 'ARCO request is already resolved' });
    }
    return this.get(db, id);
  }
}

const toDate       = (value: string) => new Date(`${value}T00:00:00Z`);
const toDateString = (value: Date) => value.toISOString().slice(0, 10);

function toDto(row: ArcoRequestWithRelations): ArcoRequestDto {
  const { deletedAt, ...patient } = row.patient;
  return {
    id:          row.id,
    type:        row.type,
    status:      row.status,
    receivedOn:  toDateString(row.receivedOn),
    dueOn:       toDateString(row.dueOn),
    description: row.description,
    response:    row.response,
    resolvedAt:  row.resolvedAt?.toISOString() ?? null,
    createdAt:   row.createdAt.toISOString(),
    patient:     { ...patient, deleted: deletedAt !== null },
    createdBy:   row.createdBy,
    resolvedBy:  row.resolvedBy,
  };
}
