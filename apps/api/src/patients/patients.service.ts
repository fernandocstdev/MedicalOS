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
      data: {
        ...fields,
        dateOfBirth:    toDate(dateOfBirth),
        consentGivenAt: new Date(),
        searchName:     searchNameOf(fields.firstName, fields.lastName),
      },
    }));
    return toDto(patient);
  }

  async update(db: PrismaClient, id: string, input: UpdatePatientInput): Promise<PatientDto> {
    const current = await this.get(db, id);
    const { dateOfBirth, ...fields } = input;
    const nameChanged = fields.firstName !== undefined || fields.lastName !== undefined;
    const patient = await withConflictCheck(() => db.patient.update({
      where: { id },
      data:  {
        ...fields,
        ...(dateOfBirth ? { dateOfBirth: toDate(dateOfBirth) } : {}),
        ...(nameChanged
          ? { searchName: searchNameOf(fields.firstName ?? current.firstName, fields.lastName ?? current.lastName) }
          : {}),
      },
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

/** Minúsculas y sin acentos: misma normalización que la migración `patients_search_name`. */
export function normalizeSearch(value: string): string {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
}

const searchNameOf = (firstName: string, lastName: string) => normalizeSearch(`${firstName} ${lastName}`).slice(0, 201);

/**
 * - Si la búsqueda parece teléfono ("55 1234", "+52 55-1234"), busca esos dígitos en el teléfono.
 * - Si no, cada palabra debe aparecer en el nombre completo sin acentos ("gomez" → "Gómez"),
 *   o ser la CURP completa.
 */
function searchFilters(q: string | undefined): Prisma.PatientWhereInput[] {
  if (!q) return [];
  if (/^[\d\s\-+().]+$/.test(q)) {
    const digits = q.replace(/\D/g, '').replace(/^52(?=\d{10}$)/, '');
    return digits.length >= 3 ? [{ phone: { contains: digits } }] : [];
  }
  return normalizeSearch(q).split(' ').filter(Boolean).slice(0, 5).map((token) => {
    const or: Prisma.PatientWhereInput[] = [{ searchName: { contains: token } }];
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
