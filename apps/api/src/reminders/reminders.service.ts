import { Inject, Injectable, Logger, type OnApplicationBootstrap, type OnModuleDestroy } from '@nestjs/common';
import { Prisma, publicPrisma, type PrismaClient, type Tenant } from '@medicalos/db';
import { EDITABLE_APPOINTMENT_STATUSES, isReadOnly } from '@medicalos/types';
import { utcToZoned } from '../agenda/zoned-time';
import { toPrivacyNotice } from '../clinic/clinic.service';
import { tenantPortalUrl } from '../common/portal-url';
import { API_CONFIG, type ApiConfig } from '../config/api-config';
import { TenantPrismaService } from '../tenancy/tenant-prisma.service';
import { EmailService } from './email.service';
import { reminderEmail } from './reminder-email';

const HOUR_MS = 3_600_000;
const SWEEP_INTERVAL_MS = 5 * 60_000;
/** Un recordatorio a última hora ya no sirve para avisar que no se puede ir */
const MIN_NOTICE_MS = 2 * HOUR_MS;
/** Horario en que se envían, en la zona de la clínica: de 8:00 a 20:59 */
const FIRST_HOUR = 8;
const LAST_HOUR  = 20;
const MAX_ATTEMPTS = 5;
/** Un envío que lleva más que esto se quedó a medias (la API se reinició) */
const STALE_MS = 10 * 60_000;
/** Resend limita los envíos por segundo */
const PAUSE_MS = 600;

const PRIVACY_PATH = '/aviso-de-privacidad';

const SELECT = {
  id: true, startsAt: true, createdAt: true,
  patient:   { select: { firstName: true, email: true } },
  provider:  { select: { user: { select: { firstName: true, lastName: true } } } },
  branch:    { select: { name: true, address: true, phone: true } },
  reminders: { select: { id: true, startsAt: true, status: true, attempts: true, updatedAt: true } },
} satisfies Prisma.AppointmentSelect;
type Candidate = Prisma.AppointmentGetPayload<{ select: typeof SELECT }>;

/**
 * Envía los recordatorios de citas. Cada API revisa las clínicas cada cinco minutos; con varias instancias, la llave
 * única de `appointment_reminders` decide cuál envía cada uno.
 */
@Injectable()
export class RemindersService implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger(RemindersService.name);
  private timer?: NodeJS.Timeout;
  private running: Promise<void> | null = null;
  private stopping = false;

  constructor(
    private readonly tenants: TenantPrismaService,
    private readonly email:   EmailService,
    @Inject(API_CONFIG) private readonly config: ApiConfig,
  ) {}

  onApplicationBootstrap(): void {
    if (!this.email.enabled) {
      this.logger.warn('RESEND_API_KEY y EMAIL_FROM sin configurar: no se envían recordatorios de citas');
      return;
    }
    this.timer = setInterval(() => this.tick(), SWEEP_INTERVAL_MS);
    this.tick();
  }

  async onModuleDestroy(): Promise<void> {
    this.stopping = true;
    clearInterval(this.timer);
    await this.running;
  }

  private tick(): void {
    // Si la vuelta anterior no ha terminado, se espera a la siguiente
    this.running ??= this.sweep()
      .catch((error: unknown) => this.logger.error(`No se pudieron revisar los recordatorios: ${errorName(error)}`))
      .finally(() => { this.running = null; });
  }

  /** Una vuelta por todas las clínicas que los tienen activados. */
  async sweep(now = new Date()): Promise<void> {
    const tenants = await publicPrisma.tenant.findMany({
      where: { remindersEnabled: true, status: { notIn: ['SUSPENDED', 'CANCELLED'] } }, orderBy: { slug: 'asc' },
    });
    for (const tenant of tenants) {
      if (this.stopping) return;
      const hour = Number(utcToZoned(now, tenant.timezone).time.slice(0, 2));
      if (isReadOnly(tenant, now) || hour < FIRST_HOUR || hour > LAST_HOUR) continue;
      try {
        if (!await this.sendDue(this.tenants.forBackground(tenant.schemaName), tenant, now)) return;
      } catch (error) {
        // Que el problema de una clínica no deje sin recordatorios a las demás. Sin el mensaje: puede traer datos
        this.logger.error(`Recordatorios de ${tenant.slug}: ${errorName(error)}`);
      }
    }
  }

  /** Envía los pendientes de una clínica; `false` si el servicio de correo falló y conviene dejar la vuelta. */
  async sendDue(db: PrismaClient, tenant: Tenant, now: Date): Promise<boolean> {
    const lead = tenant.reminderHoursBefore * HOUR_MS;
    const due  = {
      status:   { in: [...EDITABLE_APPOINTMENT_STATUSES] },
      startsAt: { gte: new Date(now.getTime() + MIN_NOTICE_MS), lte: new Date(now.getTime() + lead) },
      // Se respeta la oposición del paciente (LFPDPPP)
      patient:  { deletedAt: null, remindersOptOutAt: null, email: { not: null } },
    } satisfies Prisma.AppointmentWhereInput;
    const candidates = await db.appointment.findMany({ where: due, select: SELECT, orderBy: { startsAt: 'asc' } });

    for (const { id, startsAt, createdAt, reminders } of candidates) {
      if (this.stopping) return false;
      // Quien agendó con menos anticipación acaba de elegir el horario
      if (createdAt.getTime() > startsAt.getTime() - lead) continue;
      const reminderId = await this.claim(db, id, startsAt, reminders, now);
      if (!reminderId) continue;

      // Se vuelve a leer: pudo cancelarse, moverse o cambiar el correo mientras se enviaban los anteriores
      const current = await db.appointment.findFirst({ where: { ...due, id, startsAt }, select: SELECT });
      if (!current?.patient.email) {
        await db.appointmentReminder.delete({ where: { id: reminderId } });
        continue;
      }

      const result = await this.email.send({
        key: reminderId, fromName: tenant.name, to: current.patient.email, ...this.compose(tenant, current),
      });
      await db.appointmentReminder.update({
        where: { id: reminderId },
        data:  result === 'sent'     ? { status: 'SENT', sentAt: new Date() }
             : result === 'rejected' ? { status: 'FAILED' }
             // Un bloqueo del servicio no gasta los intentos de este correo
             : { status: 'RETRY', ...(result === 'blocked' ? { attempts: { decrement: 1 } } : {}) },
      });
      if (result === 'rejected') this.logger.warn(`Recordatorio ${reminderId} de ${tenant.slug} rechazado por el servicio de correo`);
      if (result === 'unavailable' || result === 'blocked') {
        this.logger.error(result === 'blocked'
          ? 'El servicio de correo rechazó la llave o llegó a su límite; se reintenta en la siguiente vuelta'
          : 'El servicio de correo no respondió; se reintenta en la siguiente vuelta');
        return false;
      }
      await new Promise((resolve) => setTimeout(resolve, PAUSE_MS));
    }
    return true;
  }

  /** Reserva el recordatorio de este horario; `null` si ya se envió, falló o lo tiene otra instancia. */
  private async claim(
    db: PrismaClient, appointmentId: string, startsAt: Date, reminders: Candidate['reminders'], now: Date,
  ): Promise<string | null> {
    const existing = reminders.find((reminder) => reminder.startsAt.getTime() === startsAt.getTime());
    if (!existing) {
      try {
        return (await db.appointmentReminder.create({ data: { appointmentId, startsAt }, select: { id: true } })).id;
      } catch (error) {
        if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') return null;
        throw error;
      }
    }

    const stale = existing.status === 'SENDING' && existing.updatedAt.getTime() < now.getTime() - STALE_MS;
    if ((existing.status !== 'RETRY' && !stale) || existing.attempts >= MAX_ATTEMPTS) return null;
    const { count } = await db.appointmentReminder.updateMany({
      where: { id: existing.id, status: existing.status, updatedAt: existing.updatedAt },
      data:  { status: 'SENDING', attempts: { increment: 1 } },
    });
    return count === 1 ? existing.id : null;
  }

  private compose(tenant: Tenant, { patient, provider, branch, startsAt }: Candidate) {
    return reminderEmail({
      clinicName: tenant.name, patientName: patient.firstName, startsAt, timeZone: tenant.timezone, branch,
      doctorName: `${provider.user.firstName} ${provider.user.lastName}`,
      privacyUrl: toPrivacyNotice(tenant).complete ? tenantPortalUrl(this.config.appUrl, tenant.slug, PRIVACY_PATH) : null,
    });
  }
}

const errorName = (error: unknown) => (error instanceof Error ? error.name : 'error desconocido');
