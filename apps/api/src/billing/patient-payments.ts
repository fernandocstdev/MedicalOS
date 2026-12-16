import { Controller, Get, Injectable, NotFoundException, Param, ParseUUIDPipe } from '@nestjs/common';
import type { PrismaClient } from '@medicalos/db';
import { BILLING_READ_ROLES } from '@medicalos/types';
import { Audit } from '../audit/audit.decorator';
import { CurrentContext, type RequestContext } from '../auth/request-context';
import { Roles } from '../auth/roles.decorator';
import type { PaymentDto } from './charges.service';
import { cents, pesos } from './money';

export interface PatientPaymentsDto {
  /** Suma de sus cobros vigentes (sin los cancelados), lo pagado menos reembolsos y lo que debe */
  totals:   { billed: string; paid: string; balance: string };
  /** Todos sus pagos y reembolsos, los más recientes primero */
  payments: (Omit<PaymentDto, 'refundable'> & { charge: { id: string; folio: number; concept: string } })[];
}

@Injectable()
export class PatientPaymentsService {
  async get(db: PrismaClient, patientId: string): Promise<PatientPaymentsDto> {
    const patient = await db.patient.findFirst({ where: { id: patientId, deletedAt: null }, select: { id: true } });
    if (!patient) throw new NotFoundException('Patient not found');
    const [sums, payments] = await Promise.all([
      db.charge.aggregate({ where: { patientId, cancelledAt: null }, _sum: { total: true, paid: true } }),
      db.payment.findMany({
        where:   { charge: { patientId } },
        include: {
          createdBy: { select: { firstName: true, lastName: true } },
          charge:    { select: { id: true, folio: true, items: { select: { description: true }, orderBy: { position: 'asc' } } } },
        },
        orderBy: [{ createdAt: 'desc' }, { folio: 'desc' }],
      }),
    ]);
    const billed = cents(sums._sum.total);
    const paid   = cents(sums._sum.paid);
    return {
      totals: { billed: pesos(billed), paid: pesos(paid), balance: pesos(billed - paid) },
      payments: payments.map(({ id, folio, refundOfId, amount, method, notes, createdAt, createdBy, charge }) => ({
        id, folio, refundOfId, amount: pesos(cents(amount)), method, notes, createdAt: createdAt.toISOString(), createdBy,
        charge: { id: charge.id, folio: charge.folio, concept: charge.items.map((item) => item.description).join(', ') },
      })),
    };
  }
}

/** Historial de pagos de un paciente: mismos roles que los cobros. */
@Controller('patients/:id/payments')
@Roles(...BILLING_READ_ROLES)
export class PatientPaymentsController {
  constructor(private readonly payments: PatientPaymentsService) {}

  @Get()
  @Audit({ action: 'patient.payments.read', entityType: 'Patient' })
  get(@CurrentContext() { db }: RequestContext, @Param('id', new ParseUUIDPipe({ version: '4' })) id: string) {
    return this.payments.get(db, id);
  }
}
