import { randomUUID } from 'node:crypto';
import { Injectable, NotFoundException } from '@nestjs/common';
import type { Prisma, PrismaClient, User } from '@medicalos/db';
import { canRecord, isDentalSpecialty, supersedes, type ToothMark } from '@medicalos/types';
import type { CreateDentalEntryInput } from '@medicalos/validations';
import { findDentalEntries, toDentalEntry, type DentalEntryDto } from './dental-chart';
import type { EncounterDto } from './encounter-dto';
import { isDuplicate } from './encounter-forms';
import { conflict, EncountersService } from './encounters.service';

type Actor = Pick<User, 'id' | 'role'>;
interface Context { encounterId: string; patientId: string; now: Date }

const REOPEN = { closedAt: null, closedEncounterId: null, closedByEntryId: null };

/**
 * Odontograma (ADR 0007). Se cambia desde una consulta dental sin firmar y solo por quien atiende. Lo registrado no se
 * edita: al registrar algo nuevo se cierra lo que deja de aplicar. Lo hecho en la consulta se puede deshacer antes de firmar.
 */
@Injectable()
export class DentalChartService {
  constructor(private readonly encounters: EncountersService) {}

  /** Historia completa del paciente, para su ficha. */
  async listByPatient(db: PrismaClient, patientId: string): Promise<DentalEntryDto[]> {
    const patient = await db.patient.findFirst({ where: { id: patientId, deletedAt: null }, select: { id: true } });
    if (!patient) throw new NotFoundException('Patient not found');
    return (await findDentalEntries(db, patientId)).map(toDentalEntry);
  }

  add(db: PrismaClient, user: Actor, id: string, { teeth, condition, status, surfaces, note }: CreateDentalEntryInput): Promise<EncounterDto> {
    return this.change(db, user, id, async (tx, { encounterId, patientId, now }) => {
      const open = await tx.dentalChartEntry.findMany({ where: { patientId, tooth: { in: teeth }, closedAt: null } });
      const on = (tooth: number) => open.filter((entry) => entry.tooth === tooth);
      const blocked = teeth.filter((tooth) => !canRecord({ condition, status }, on(tooth)));
      if (blocked.length > 0) throw conflict('TOOTH_STATE', 'It does not apply to the current state of the tooth', { teeth: blocked });

      const places = teeth.flatMap((tooth) => (surfaces.length > 0 ? surfaces : [null]).map((surface) => ({ tooth, surface })));
      const added = places
        .filter(({ tooth, surface }) => !on(tooth).some((entry) => entry.condition === condition && entry.surface === surface
          // Rehacer algo de otra consulta sí es un registro nuevo
          && (status === 'EXISTING' ? entry.status !== 'PLANNED' : entry.status === status && (status === 'PLANNED' || entry.encounterId === encounterId))))
        .map((place) => ({ id: randomUUID(), ...place }));
      if (added.length === 0) throw conflict('ALREADY_RECORDED', 'It is already in the chart');

      const replaced = new Map<string, string[]>();
      const closing  = new Set<string>();
      for (const { id: entryId, tooth, surface } of added) {
        const next: ToothMark = { condition, status, surface };
        const ids = on(tooth).filter((entry) => !closing.has(entry.id) && supersedes(next, entry)).map((entry) => entry.id);
        ids.forEach((item) => closing.add(item));
        if (ids.length > 0) replaced.set(entryId, ids);
      }
      // Se cierra antes de crear, para que lo rehecho no choque con lo vigente, y al final se liga con su reemplazo
      if (closing.size > 0) {
        await tx.dentalChartEntry.updateMany({ where: { id: { in: [...closing] } }, data: { closedAt: now, closedEncounterId: encounterId } });
      }
      await tx.dentalChartEntry.createMany({
        data: added.map((entry) => ({ ...entry, patientId, encounterId, condition, status, note: note ?? null, recordedById: user.id, recordedAt: now })),
      });
      for (const [closedByEntryId, ids] of replaced) await tx.dentalChartEntry.updateMany({ where: { id: { in: ids } }, data: { closedByEntryId } });
    });
  }

  /** Quita algo registrado en esta misma consulta y devuelve lo que había reemplazado. */
  undo(db: PrismaClient, user: Actor, id: string, entryId: string): Promise<EncounterDto> {
    return this.change(db, user, id, async (tx, { encounterId, patientId }) => {
      const entry = await findEntry(tx, patientId, entryId);
      if (entry.encounterId !== encounterId) throw conflict('OTHER_ENCOUNTER', 'It was recorded in another encounter');
      if (entry.closedAt) throw conflict('LATER_CHANGES', 'Something recorded later replaced it');
      const replaced = await tx.dentalChartEntry.findMany({ where: { closedByEntryId: entryId }, select: { id: true } });
      const ids = replaced.map((item) => item.id);
      await tx.dentalChartEntry.updateMany({ where: { id: { in: ids } }, data: { closedByEntryId: null } });
      await tx.dentalChartEntry.delete({ where: { id: entryId } });
      await tx.dentalChartEntry.updateMany({ where: { id: { in: ids } }, data: REOPEN });
    });
  }

  /** Algo que dejó de aplicar sin que nada lo reemplace: una lesión que sanó, un tratamiento que ya no se hará. */
  close(db: PrismaClient, user: Actor, id: string, entryId: string): Promise<EncounterDto> {
    return this.change(db, user, id, async (tx, { encounterId, patientId, now }) => {
      const entry = await findEntry(tx, patientId, entryId);
      const { count } = await tx.dentalChartEntry.updateMany({ where: { id: entry.id, closedAt: null }, data: { closedAt: now, closedEncounterId: encounterId } });
      if (count === 0) throw conflict('LATER_CHANGES', 'It is already closed');
    });
  }

  /** Deshace un cierre a mano de esta consulta. */
  reopen(db: PrismaClient, user: Actor, id: string, entryId: string): Promise<EncounterDto> {
    return this.change(db, user, id, async (tx, { encounterId, patientId }) => {
      const entry = await findEntry(tx, patientId, entryId);
      if (entry.closedEncounterId !== encounterId) throw conflict('OTHER_ENCOUNTER', 'It was not closed in this encounter');
      const open = await tx.dentalChartEntry.findMany({ where: { patientId, tooth: entry.tooth, closedAt: null } });
      if (entry.closedByEntryId || !canRecord(entry, open) || open.some((other) => supersedes(other, entry))) {
        throw conflict('LATER_CHANGES', 'Something recorded later replaced it');
      }
      await tx.dentalChartEntry.updateMany({ where: { id: entryId }, data: REOPEN });
    });
  }

  /** Comprueba que se pueda cambiar y bloquea la consulta mientras tanto, para que no se firme a medias. */
  private async change(db: PrismaClient, user: Actor, id: string, run: (tx: Prisma.TransactionClient, context: Context) => Promise<void>): Promise<EncounterDto> {
    const { row } = await this.encounters.loadEditable(db, user, id);
    const { patientId, specialty } = row.specialtyRecord;
    if (!isDentalSpecialty(specialty.name)) throw conflict('NOT_DENTAL', 'Only dental encounters have a chart');
    const now = new Date();
    try {
      await db.$transaction(async (tx) => {
        const { count } = await tx.encounter.updateMany({ where: { id, status: 'DRAFT' }, data: { startedAt: row.startedAt ?? now } });
        if (count === 0) throw conflict('SIGNED', 'The encounter is already signed');
        await run(tx, { encounterId: id, patientId, now });
      });
    } catch (error) {
      // Lo mismo se registró desde otra consulta a la vez, o ya se volvió a registrar
      if (isDuplicate(error)) throw conflict('LATER_CHANGES', 'The chart changed');
      throw error;
    }
    return this.encounters.get(db, user, id);
  }
}

async function findEntry(tx: Prisma.TransactionClient, patientId: string, id: string) {
  const entry = await tx.dentalChartEntry.findFirst({ where: { id, patientId } });
  if (!entry) throw new NotFoundException('Dental chart entry not found');
  return entry;
}
