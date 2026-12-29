import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, type PrismaClient, type Tenant, type User } from '@medicalos/db';
import {
  BILLING_READ_ROLES, groupPlanned, hasRole, isDentalSpecialty, plannedText, QUOTE_DISCOUNT_ROLES, QUOTE_MAX_VALID_DAYS, QUOTE_WRITE_ROLES,
  type ChargeStatus, type DentalCondition, type QuoteStatus,
} from '@medicalos/types';
import type { CancelQuoteInput, CreateQuoteInput } from '@medicalos/validations';
import { utcToZoned } from '../agenda/zoned-time';
import { lockQuote, statusOf } from '../billing/charges.service';
import { cents, decimal, pesos } from '../billing/money';
import { resolveBranch } from '../branches/resolve-branch';
import { buildLetterhead, readLetterhead, type LetterheadDto } from '../common/letterhead';
import { StorageService } from '../storage/storage.service';

const NAME = { select: { firstName: true, lastName: true } } as const;
const SUMMARY = {
  provider: { select: { userId: true, user: NAME } },
  items:    { orderBy: { position: 'asc' } },
  // A lo más uno (índice parcial)
  charges:  { where: { cancelledAt: null }, select: { id: true, total: true, paid: true, cancelledAt: true } },
} satisfies Prisma.QuoteInclude;
const DETAIL = { ...SUMMARY, createdBy: NAME, respondedBy: NAME, cancelledBy: NAME } satisfies Prisma.QuoteInclude;
type SummaryRow = Prisma.QuoteGetPayload<{ include: typeof SUMMARY }>;
type PersonName = { firstName: string; lastName: string };
type Actor = Pick<User, 'id' | 'role'>;
type Clinic = Pick<Tenant, 'name' | 'logoKey' | 'timezone'>;

/** Montos en pesos, como texto (`"600.00"`). */
export interface QuoteSummaryDto {
  id:         string;
  folio:      number;
  patientId:  string;
  createdAt:  string;
  /** Último día para aceptarlo, `AAAA-MM-DD` */
  validUntil: string;
  provider:   PersonName;
  /** Conceptos, en una línea */
  concept:    string;
  total:      string;
  status:     QuoteStatus;
  /** Su cuenta vigente. Solo para quien ve cobros */
  charge:     { id: string; status: ChargeStatus; paid: string; balance: string } | null;
}

export interface QuoteToChargeDto extends QuoteSummaryDto { patient: PersonName & { id: string } }

export interface QuoteDto extends QuoteSummaryDto {
  letterhead:     LetterheadDto;
  items:          { description: string; detail: string | null; quantity: number; unitPrice: string; amount: string }[];
  subtotal:       string;
  discount:       string;
  discountReason: string | null;
  notes:          string | null;
  createdBy:      PersonName;
  respondedAt:    string | null;
  respondedBy:    PersonName | null;
  cancelledAt:    string | null;
  cancelledBy:    PersonName | null;
  cancelReason:   string | null;
  /** Ya tiene cobro: no cambia la respuesta ni se cancela hasta cancelar el cobro */
  charged:        boolean;
  /** Vigente, sin cancelar ni cobrar: se puede registrar o corregir la respuesta */
  canRespond:     boolean;
  canCancel:      boolean;
}

/** Lo que hace falta para armar un presupuesto. */
export interface QuoteOptionsDto {
  /** Dentistas que lo pueden firmar; un médico, solo él */
  providers: (PersonName & { id: string })[];
  /** Tratamientos por hacer, uno por concepto */
  planned:   {
    entryIds:  string[];
    condition: DentalCondition;
    text:      string;
    /** Folio del último presupuesto sin cancelar ni rechazar que ya lo incluye */
    quotedIn:  number | null;
  }[];
}

/**
 * - NOT_DENTAL: el médico no es dentista, o no hay dentistas
 * - PROVIDER_REQUIRED: hay varios dentistas y no se eligió
 * - DISCOUNT_FORBIDDEN / DISCOUNT_TOO_HIGH: solo el administrador da descuento / supera el subtotal
 * - ENTRY_NOT_PLANNED: un tratamiento ya no está por hacer
 * - INVALID_VALIDITY: la vigencia ya pasó o es muy lejana
 * - QUOTE_EXPIRED / QUOTE_CANCELLED: ya no admite respuesta
 * - QUOTE_CHARGED: ya tiene un cobro vigente
 */
type QuoteErrorCode =
  | 'NOT_DENTAL' | 'PROVIDER_REQUIRED' | 'DISCOUNT_FORBIDDEN' | 'DISCOUNT_TOO_HIGH' | 'AMOUNT_TOO_HIGH' | 'SERVICE_UNAVAILABLE'
  | 'ENTRY_NOT_PLANNED' | 'INVALID_VALIDITY' | 'QUOTE_EXPIRED' | 'QUOTE_CANCELLED' | 'QUOTE_CHARGED' | 'NOT_YOUR_QUOTE';
const conflict  = (code: QuoteErrorCode) => new ConflictException({ code, message: code });
const forbidden = (code: QuoteErrorCode) => new ForbiddenException({ code, message: code });

const LIST_LIMIT = 100;
/** Tope de las columnas DECIMAL(10,2) */
const MAX_CENTS = 9_999_999_999;
const PLANNED = { status: 'PLANNED', closedAt: null } satisfies Prisma.DentalChartEntryWhereInput;

/** Presupuestos dentales. Se entregan al crearlos: no se editan, solo se responden o se cancelan. */
@Injectable()
export class QuotesService {
  constructor(private readonly storage: StorageService) {}

  /** Los más recientes primero. */
  async listByPatient(db: PrismaClient, timeZone: string, user: Actor, patientId: string, now = new Date()): Promise<QuoteSummaryDto[]> {
    await findPatient(db, patientId);
    const rows = await db.quote.findMany({ where: { patientId }, include: SUMMARY, orderBy: { createdAt: 'desc' }, take: LIST_LIMIT });
    return rows.map((row) => toSummary(row, user, todayIn(timeZone, now)));
  }

  /** Aceptados que aún no se cobran, los más antiguos primero. */
  async listToCharge(db: PrismaClient, timeZone: string, user: Actor, now = new Date()): Promise<QuoteToChargeDto[]> {
    const rows = await db.quote.findMany({
      where:   { response: 'ACCEPTED', cancelledAt: null, charges: { none: { cancelledAt: null } }, patient: { deletedAt: null } },
      include: { ...SUMMARY, patient: { select: { id: true, firstName: true, lastName: true } } },
      orderBy: { respondedAt: 'asc' }, take: LIST_LIMIT,
    });
    return rows.map((row) => ({ ...toSummary(row, user, todayIn(timeZone, now)), patient: row.patient }));
  }

  async options(db: PrismaClient, user: Actor, patientId: string): Promise<QuoteOptionsDto> {
    await findPatient(db, patientId);
    const [providers, entries] = await Promise.all([
      findDentists(db, user),
      db.dentalChartEntry.findMany({
        where:   { patientId, ...PLANNED },
        include: { quoteItems: { where: { quoteItem: { quote: ACTIVE } }, select: { quoteItem: { select: { quote: { select: { folio: true } } } } } } },
        orderBy: { recordedAt: 'asc' },
      }),
    ]);
    if (providers.length === 0) throw forbidden('NOT_DENTAL');
    return {
      providers: providers.map(({ id, user: person }) => ({ id, firstName: person.firstName, lastName: person.lastName })),
      planned: groupPlanned(entries).map((group) => {
        const folios = group.flatMap(({ quoteItems }) => quoteItems.map(({ quoteItem }) => quoteItem.quote.folio));
        return { entryIds: group.map(({ id }) => id), condition: group[0].condition, text: plannedText(group), quotedIn: folios.length > 0 ? Math.max(...folios) : null };
      }),
    };
  }

  async get(db: PrismaClient, timeZone: string, user: Actor, id: string, now = new Date()): Promise<QuoteDto> {
    const row = await db.quote.findFirst({ where: { id, patient: { deletedAt: null } }, include: DETAIL });
    if (!row) throw new NotFoundException('Quote not found');
    const summary = toSummary(row, user, todayIn(timeZone, now));
    const charged = row.charges.length > 0;
    return {
      ...summary,
      letterhead: await readLetterhead(this.storage, row.letterhead),
      items: row.items.map(({ description, detail, quantity, unitPrice }) => ({
        description, detail, quantity, unitPrice: pesos(cents(unitPrice)), amount: pesos(cents(unitPrice) * quantity),
      })),
      subtotal: pesos(cents(row.subtotal)), discount: pesos(cents(row.discount)), discountReason: row.discountReason, notes: row.notes,
      createdBy: row.createdBy, respondedAt: row.respondedAt?.toISOString() ?? null, respondedBy: row.respondedBy,
      cancelledAt: row.cancelledAt?.toISOString() ?? null, cancelledBy: row.cancelledBy, cancelReason: row.cancelReason,
      charged,
      canRespond: !charged && !row.cancelledAt && !isExpired(row, todayIn(timeZone, now)),
      canCancel:  !charged && !row.cancelledAt && canCancel(user, row),
    };
  }

  async create(db: PrismaClient, tenant: Clinic, user: Actor, patientId: string, input: CreateQuoteInput, now = new Date()): Promise<QuoteDto> {
    const discount = cents(input.discount);
    if (discount > 0 && !hasRole(user.role, QUOTE_DISCOUNT_ROLES)) throw forbidden('DISCOUNT_FORBIDDEN');
    const today = todayIn(tenant.timezone, now);
    if (input.validUntil < today || Date.parse(input.validUntil) - Date.parse(today) > QUOTE_MAX_VALID_DAYS * 864e5) throw conflict('INVALID_VALIDITY');

    const [patient, provider, branch] = await Promise.all([findPatient(db, patientId), pickDentist(db, user, input.providerId), resolveBranch(db, input.branchId)]);
    const items    = await describeItems(db, patientId, input.items);
    const subtotal = items.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0);
    if (subtotal > MAX_CENTS) throw conflict('AMOUNT_TOO_HIGH');
    if (discount > subtotal) throw conflict('DISCOUNT_TOO_HIGH');

    const { id } = await db.quote.create({
      data: {
        patientId, providerId: provider.id, branchId: branch.id, createdById: user.id,
        letterhead: buildLetterhead({ tenant, branch, provider, patient }),
        subtotal: decimal(subtotal), discount: decimal(discount), total: decimal(subtotal - discount),
        discountReason: discount > 0 ? input.discountReason : null,
        notes: input.notes ?? null, validUntil: new Date(`${input.validUntil}T00:00:00Z`), createdAt: now,
        items: {
          create: items.map(({ entryIds, unitPrice, ...item }, position) => ({
            ...item, position, unitPrice: decimal(unitPrice), entries: { create: entryIds.map((dentalEntryId) => ({ dentalEntryId })) },
          })),
        },
      },
      select: { id: true },
    });
    return this.get(db, tenant.timezone, user, id, now);
  }

  /** Lo que dijo el paciente. Se puede corregir mientras siga vigente. */
  async respond(db: PrismaClient, timeZone: string, user: Actor, id: string, response: 'ACCEPTED' | 'REJECTED', now = new Date()): Promise<QuoteDto> {
    const quote = await this.get(db, timeZone, user, id, now);
    if (quote.cancelledAt) throw conflict('QUOTE_CANCELLED');
    if (quote.charged) throw conflict('QUOTE_CHARGED');
    if (!quote.canRespond) throw conflict('QUOTE_EXPIRED');
    await this.change(db, id, { response, respondedAt: now, respondedById: user.id });
    return this.get(db, timeZone, user, id, now);
  }

  /** Uno hecho por error; queda en el historial. */
  async cancel(db: PrismaClient, timeZone: string, user: Actor, id: string, { reason }: CancelQuoteInput, now = new Date()): Promise<QuoteDto> {
    const quote = await this.get(db, timeZone, user, id, now);
    if (quote.cancelledAt) throw conflict('QUOTE_CANCELLED');
    if (quote.charged) throw conflict('QUOTE_CHARGED');
    if (!quote.canCancel) throw forbidden('NOT_YOUR_QUOTE');
    await this.change(db, id, { cancelledAt: now, cancelledById: user.id, cancelReason: reason });
    return this.get(db, timeZone, user, id, now);
  }

  /** Revisa otra vez con el presupuesto bloqueado: alguien pudo cobrarlo o cancelarlo mientras tanto. */
  private change(db: PrismaClient, id: string, data: Prisma.QuoteUncheckedUpdateManyInput): Promise<void> {
    return db.$transaction(async (tx) => {
      await lockQuote(tx, id);
      if (await tx.charge.count({ where: { quoteId: id, cancelledAt: null } }) > 0) throw conflict('QUOTE_CHARGED');
      const { count } = await tx.quote.updateMany({ where: { id, cancelledAt: null }, data });
      if (count === 0) throw conflict('QUOTE_CANCELLED');
    });
  }
}

/** Presupuestos que cuentan: ni cancelados ni rechazados. */
const ACTIVE = { cancelledAt: null, OR: [{ response: null }, { response: 'ACCEPTED' }] } satisfies Prisma.QuoteWhereInput;

const todayIn   = (timeZone: string, now: Date) => utcToZoned(now, timeZone).date;
const dateOf    = (date: Date) => date.toISOString().slice(0, 10);
const isExpired = ({ validUntil }: { validUntil: Date }, today: string) => dateOf(validUntil) < today;
const canCancel = (user: Actor, { provider }: { provider: { userId: string } }) =>
  user.role === 'CLINIC_ADMIN' || (hasRole(user.role, QUOTE_WRITE_ROLES) && provider.userId === user.id);

async function findPatient(db: PrismaClient, id: string) {
  const patient = await db.patient.findFirst({
    where: { id, deletedAt: null }, select: { firstName: true, lastName: true, dateOfBirth: true, sex: true, recordNumber: true },
  });
  if (!patient) throw new NotFoundException('Patient not found');
  return patient;
}

/** Dentistas con acceso a la clínica, por apellido; un médico, solo él. */
async function findDentists(db: PrismaClient, user: Actor) {
  const providers = await db.provider.findMany({
    where:   { user: { isActive: true }, ...(user.role === 'CLINIC_ADMIN' ? {} : { userId: user.id }) },
    include: { user: NAME },
    orderBy: { user: { lastName: 'asc' } },
  });
  return providers.filter(({ specialty }) => isDentalSpecialty(specialty));
}

/** El elegido; sin elegir, quien lo hace si es dentista, o el único que hay. */
async function pickDentist(db: PrismaClient, user: Actor, providerId: string | undefined) {
  const dentists = await findDentists(db, user);
  if (dentists.length === 0) throw forbidden('NOT_DENTAL');
  const provider = providerId
    ? dentists.find(({ id }) => id === providerId)
    : dentists.find(({ userId }) => userId === user.id) ?? (dentists.length === 1 ? dentists[0] : undefined);
  if (!provider) throw providerId ? forbidden('NOT_DENTAL') : conflict('PROVIDER_REQUIRED');
  return provider;
}

/** El nombre sale del catálogo y del odontograma; el precio, de quien lo hace. */
async function describeItems(db: PrismaClient, patientId: string, items: CreateQuoteInput['items']) {
  const serviceIds = items.flatMap(({ serviceId }) => serviceId ?? []);
  const entryIds   = items.flatMap((item) => item.entryIds);
  const [services, entries] = await Promise.all([
    serviceIds.length > 0 ? db.service.findMany({ where: { id: { in: serviceIds }, isActive: true }, select: { id: true, name: true } }) : [],
    entryIds.length > 0 ? db.dentalChartEntry.findMany({ where: { id: { in: entryIds }, patientId, ...PLANNED } }) : [],
  ]);
  if (entries.length < entryIds.length) throw conflict('ENTRY_NOT_PLANNED');
  return items.map(({ serviceId, description, entryIds: ids, unitPrice, quantity }) => {
    const service = services.find(({ id }) => id === serviceId);
    if (serviceId && !service) throw conflict('SERVICE_UNAVAILABLE');
    const covered = entries.filter(({ id }) => ids.includes(id));
    if (groupPlanned(covered).length > 1) throw new BadRequestException('An item covers a single treatment');
    const treatment = covered.length > 0 ? plannedText(covered) : null;
    const name      = service?.name ?? description;
    return {
      serviceId: service?.id ?? null, description: name ?? treatment ?? '', detail: name ? treatment : null,
      entryIds: ids, unitPrice: cents(unitPrice), quantity,
    };
  });
}

export function quoteStatus(row: Pick<SummaryRow, 'cancelledAt' | 'response' | 'validUntil'>, today: string): QuoteStatus {
  if (row.cancelledAt) return 'CANCELLED';
  return row.response ?? (isExpired(row, today) ? 'EXPIRED' : 'PENDING');
}

/** Sin repetir: tres resinas son una sola mención */
const conceptOf = ({ items }: Pick<SummaryRow, 'items'>) => [...new Set(items.map(({ description }) => description))].join(', ');

function toSummary(row: SummaryRow, user: Actor, today: string): QuoteSummaryDto {
  const [charge] = hasRole(user.role, BILLING_READ_ROLES) ? row.charges : [];
  return {
    id: row.id, folio: row.folio, patientId: row.patientId, createdAt: row.createdAt.toISOString(), validUntil: dateOf(row.validUntil),
    provider: row.provider.user, concept: conceptOf(row), total: pesos(cents(row.total)), status: quoteStatus(row, today),
    charge: charge ? { id: charge.id, status: statusOf(charge), paid: pesos(cents(charge.paid)), balance: pesos(cents(charge.total) - cents(charge.paid)) } : null,
  };
}

export interface QuoteExportDto { folio: number; createdAt: string; concept: string; total: string; validUntil: string; status: Exclude<QuoteStatus, 'EXPIRED'> }

/** Presupuestos del paciente para el derecho de acceso (ARCO), los más recientes primero. */
export async function exportQuotes(db: PrismaClient, patientId: string): Promise<QuoteExportDto[]> {
  const rows = await db.quote.findMany({ where: { patientId }, include: { items: { orderBy: { position: 'asc' } } }, orderBy: { createdAt: 'desc' } });
  return rows.map((row) => ({
    folio: row.folio, createdAt: row.createdAt.toISOString(), concept: row.items.map(({ description, detail }) => (detail ? `${description} (${detail})` : description)).join(', '),
    total: pesos(cents(row.total)), validUntil: dateOf(row.validUntil), status: row.cancelledAt ? 'CANCELLED' : row.response ?? 'PENDING',
  }));
}
