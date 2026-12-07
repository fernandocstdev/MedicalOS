import { ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, type Patient, type PrismaClient } from '@medicalos/db';
import { PLAN_LIMITS, type PlanType } from '@medicalos/types';
import type { CreatePatientInput, ListPatientsQuery, UpdatePatientInput } from '@medicalos/validations';

export interface PatientDto {
  id:             string;
  firstName:      string;
  lastName:       string;
  dateOfBirth:    string;
  sex:            Patient['sex'];
  curp:           string | null;
  phone:          string;
  email:          string | null;
  consentGivenAt: string | null;
  createdAt:      string;
  updatedAt:      string;
}

/** Resumen para listas y búsquedas: sin CURP ni correo. */
export type PatientSummaryDto = Pick<PatientDto, 'id' | 'firstName' | 'lastName' | 'dateOfBirth' | 'sex' | 'phone'>;

export interface PatientPage {
  items:    PatientSummaryDto[];
  total:    number;
  page:     number;
  pageSize: number;
}

const ACTIVE = { deletedAt: null } satisfies Prisma.PatientWhereInput;

@Injectable()
export class PatientsService {
  async list(db: PrismaClient, query: ListPatientsQuery): Promise<PatientPage> {
    const where: Prisma.PatientWhereInput = { ...ACTIVE, AND: searchFilters(query.q) };
    const [rows, total] = await Promise.all([
      db.patient.findMany({
        where,
        orderBy: [{ lastName: 'asc' }, { firstName: 'asc' }, { id: 'asc' }],
        skip:    (query.page - 1) * query.pageSize,
        take:    query.pageSize,
        select:  { id: true, firstName: true, lastName: true, dateOfBirth: true, sex: true, phone: true },
      }),
      db.patient.count({ where }),
    ]);
    return {
      items: rows.map((row) => ({ ...row, dateOfBirth: toDateString(row.dateOfBirth) })),
      total,
      page:     query.page,
      pageSize: query.pageSize,
    };
  }

  async get(db: PrismaClient, id: string): Promise<PatientDto> {
    const patient = await db.patient.findFirst({ where: { id, ...ACTIVE } });
    if (!patient) throw new NotFoundException('Patient not found');
    return toDto(patient);
  }

  async create(db: PrismaClient, plan: PlanType, input: CreatePatientInput): Promise<PatientDto> {
    const { maxPatients } = PLAN_LIMITS[plan];
    if (Number.isFinite(maxPatients) && (await db.patient.count({ where: ACTIVE })) >= maxPatients) {
      throw new ForbiddenException(`Plan limit reached: ${maxPatients} patients`);
    }

    const { privacyConsent: _consent, dateOfBirth, ...fields } = input;
    const patient = await withConflictCheck(() => db.patient.create({
      data: { ...fields, dateOfBirth: toDate(dateOfBirth), consentGivenAt: new Date() },
    }));
    return toDto(patient);
  }

  async update(db: PrismaClient, id: string, input: UpdatePatientInput): Promise<PatientDto> {
    await this.get(db, id);
    const { dateOfBirth, ...fields } = input;
    const patient = await withConflictCheck(() => db.patient.update({
      where: { id },
      data:  { ...fields, ...(dateOfBirth ? { dateOfBirth: toDate(dateOfBirth) } : {}) },
    }));
    return toDto(patient);
  }

  /** Borrado lógico: el expediente se conserva por retención (NOM-004). */
  async remove(db: PrismaClient, id: string): Promise<{ id: string }> {
    await this.get(db, id);
    await db.patient.update({ where: { id }, data: { deletedAt: new Date() } });
    return { id };
  }
}

/** Cada palabra debe coincidir con nombre, apellido, inicio del teléfono o la CURP completa. */
function searchFilters(q: string | undefined): Prisma.PatientWhereInput[] {
  if (!q) return [];
  return q.split(/\s+/).filter(Boolean).slice(0, 5).map((token) => {
    const digits = token.replace(/\D/g, '');
    const or: Prisma.PatientWhereInput[] = [
      { firstName: { contains: token, mode: 'insensitive' } },
      { lastName:  { contains: token, mode: 'insensitive' } },
    ];
    if (digits.length >= 3 && digits.length === token.replace(/[\s\-+()]/g, '').length) {
      or.push({ phone: { startsWith: digits } });
    }
    if (token.length === 18) or.push({ curp: token.toUpperCase() });
    return { OR: or };
  });
}

async function withConflictCheck<T>(operation: () => Promise<T>): Promise<T> {
  try {
    return await operation();
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      throw new ConflictException('A patient with this CURP already exists');
    }
    throw error;
  }
}

const toDate       = (value: string) => new Date(`${value}T00:00:00Z`);
const toDateString = (value: Date) => value.toISOString().slice(0, 10);

function toDto(patient: Patient): PatientDto {
  return {
    id:             patient.id,
    firstName:      patient.firstName,
    lastName:       patient.lastName,
    dateOfBirth:    toDateString(patient.dateOfBirth),
    sex:            patient.sex,
    curp:           patient.curp,
    phone:          patient.phone,
    email:          patient.email,
    consentGivenAt: patient.consentGivenAt?.toISOString() ?? null,
    createdAt:      patient.createdAt.toISOString(),
    updatedAt:      patient.updatedAt.toISOString(),
  };
}
