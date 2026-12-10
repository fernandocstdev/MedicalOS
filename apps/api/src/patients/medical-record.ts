import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import type { PatientAllergy, PatientMedicalHistory, PatientMedication, PrismaClient } from '@medicalos/db';
import type { CreateAllergyInput, CreateMedicationInput, UpdateMedicalHistoryInput } from '@medicalos/validations';

type PersonName = { firstName: string; lastName: string } | null;

export type MedicalHistoryDto = Omit<PatientMedicalHistory, 'patientId' | 'updatedById' | 'updatedAt'> & {
  updatedAt: string;
  updatedBy: PersonName;
};

export interface AllergyDto {
  id:        string;
  substance: string;
  category:  PatientAllergy['category'];
  reaction:  string | null;
  severity:  PatientAllergy['severity'];
  createdAt: string;
  createdBy: PersonName;
  /** Solo en la exportación ARCO, que incluye las quitadas */
  removedAt?: string | null;
}

export interface MedicationDto {
  id:        string;
  name:      string;
  dosage:    string | null;
  createdAt: string;
  createdBy: PersonName;
  removedAt?: string | null;
}

/** `HAS`: hay registros vigentes; `NONE`: el paciente lo niega; `UNKNOWN`: no se ha preguntado. */
export type RecordStatus = 'HAS' | 'NONE' | 'UNKNOWN';

/** Información médica de la ficha: solo para `MEDICAL_INFO_ROLES`. */
export interface MedicalRecordDto {
  history:          MedicalHistoryDto | null;
  allergyStatus:    RecordStatus;
  medicationStatus: RecordStatus;
  allergies:        AllergyDto[];
  medications:      MedicationDto[];
}

const NAME = { select: { firstName: true, lastName: true } } as const;

const statusOf = (active: number, denied: boolean): RecordStatus => (active > 0 ? 'HAS' : denied ? 'NONE' : 'UNKNOWN');

/** Lee la información médica del paciente. `includeRemoved` (ARCO) agrega lo quitado, con su fecha. */
export async function readMedicalRecord(
  db: PrismaClient,
  patientId: string,
  options: { includeRemoved?: boolean } = {},
): Promise<MedicalRecordDto> {
  const removed = options.includeRemoved ? {} : { removedAt: null };
  const [history, allergies, medications] = await Promise.all([
    db.patientMedicalHistory.findUnique({ where: { patientId }, include: { updatedBy: NAME } }),
    db.patientAllergy.findMany({ where: { patientId, ...removed }, include: { createdBy: NAME }, orderBy: { createdAt: 'asc' } }),
    db.patientMedication.findMany({ where: { patientId, ...removed }, include: { createdBy: NAME }, orderBy: { createdAt: 'asc' } }),
  ]);
  const extra = <T extends { removedAt: Date | null }>(row: T) =>
    options.includeRemoved ? { removedAt: row.removedAt?.toISOString() ?? null } : {};

  let historyDto: MedicalHistoryDto | null = null;
  if (history) {
    const { patientId: _p, updatedById: _u, updatedBy, updatedAt, ...fields } = history;
    historyDto = { ...fields, updatedAt: updatedAt.toISOString(), updatedBy };
  }
  return {
    history:          historyDto,
    allergyStatus:    statusOf(allergies.filter((row) => !row.removedAt).length, history?.noKnownAllergies ?? false),
    medicationStatus: statusOf(medications.filter((row) => !row.removedAt).length, history?.noCurrentMedications ?? false),
    allergies: allergies.map((row: PatientAllergy & { createdBy: PersonName }) => ({
      id: row.id, substance: row.substance, category: row.category, reaction: row.reaction, severity: row.severity,
      createdAt: row.createdAt.toISOString(), createdBy: row.createdBy, ...extra(row),
    })),
    medications: medications.map((row: PatientMedication & { createdBy: PersonName }) => ({
      id: row.id, name: row.name, dosage: row.dosage,
      createdAt: row.createdAt.toISOString(), createdBy: row.createdBy, ...extra(row),
    })),
  };
}

const conflict = (code: string, message: string) => new ConflictException({ code, message });

/**
 * Antecedentes, alergias y medicamentos de la ficha (NOM-004). Las alergias y los medicamentos no
 * se borran: quitarlos deja `removed_at` y quién lo hizo, para conservar el historial del expediente.
 */
@Injectable()
export class MedicalRecordService {
  async get(db: PrismaClient, patientId: string): Promise<MedicalRecordDto> {
    await this.ensurePatient(db, patientId);
    return readMedicalRecord(db, patientId);
  }

  async updateHistory(db: PrismaClient, patientId: string, userId: string, input: UpdateMedicalHistoryInput): Promise<MedicalRecordDto> {
    await this.ensurePatient(db, patientId);
    if (input.noKnownAllergies && await db.patientAllergy.count({ where: { patientId, removedAt: null } })) {
      throw conflict('HAS_ALLERGIES', 'Remove the registered allergies before marking "no known allergies"');
    }
    if (input.noCurrentMedications && await db.patientMedication.count({ where: { patientId, removedAt: null } })) {
      throw conflict('HAS_MEDICATIONS', 'Remove the registered medications before marking "no current medications"');
    }
    await db.patientMedicalHistory.upsert({
      where:  { patientId },
      create: { patientId, ...input, updatedById: userId },
      update: { ...input, updatedById: userId },
    });
    return readMedicalRecord(db, patientId);
  }

  /** Registrar una alergia apaga "niega alergias". */
  async addAllergy(db: PrismaClient, patientId: string, userId: string, input: CreateAllergyInput): Promise<MedicalRecordDto> {
    await this.ensurePatient(db, patientId);
    await db.$transaction([
      db.patientAllergy.create({ data: { patientId, ...input, createdById: userId } }),
      db.patientMedicalHistory.updateMany({ where: { patientId, noKnownAllergies: true }, data: { noKnownAllergies: false, updatedById: userId } }),
    ]);
    return readMedicalRecord(db, patientId);
  }

  async removeAllergy(db: PrismaClient, patientId: string, allergyId: string, userId: string): Promise<MedicalRecordDto> {
    await this.ensurePatient(db, patientId);
    const { count } = await db.patientAllergy.updateMany({
      where: { id: allergyId, patientId, removedAt: null },
      data:  { removedAt: new Date(), removedById: userId },
    });
    if (count === 0) throw new NotFoundException('Allergy not found');
    return readMedicalRecord(db, patientId);
  }

  /** Registrar un medicamento apaga "no toma medicamentos". */
  async addMedication(db: PrismaClient, patientId: string, userId: string, input: CreateMedicationInput): Promise<MedicalRecordDto> {
    await this.ensurePatient(db, patientId);
    await db.$transaction([
      db.patientMedication.create({ data: { patientId, ...input, createdById: userId } }),
      db.patientMedicalHistory.updateMany({ where: { patientId, noCurrentMedications: true }, data: { noCurrentMedications: false, updatedById: userId } }),
    ]);
    return readMedicalRecord(db, patientId);
  }

  async removeMedication(db: PrismaClient, patientId: string, medicationId: string, userId: string): Promise<MedicalRecordDto> {
    await this.ensurePatient(db, patientId);
    const { count } = await db.patientMedication.updateMany({
      where: { id: medicationId, patientId, removedAt: null },
      data:  { removedAt: new Date(), removedById: userId },
    });
    if (count === 0) throw new NotFoundException('Medication not found');
    return readMedicalRecord(db, patientId);
  }

  private async ensurePatient(db: PrismaClient, patientId: string): Promise<void> {
    const patient = await db.patient.findFirst({ where: { id: patientId, deletedAt: null }, select: { id: true } });
    if (!patient) throw new NotFoundException('Patient not found');
  }
}
