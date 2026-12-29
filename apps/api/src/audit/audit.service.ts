import { Injectable, Logger } from '@nestjs/common';
import type { PrismaClient } from '@medicalos/db';
import type { AuditAction } from '@medicalos/types';

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface AuditEntry {
  userId:      string | null;
  action:      AuditAction;
  entityType:  string;
  entityId:    string;
  /**
   * Solo NOMBRES de los campos modificados, nunca sus valores: la bitácora no debe
   * duplicar datos clínicos en claro.
   */
  changedFields?: string[];
  ipAddress?:  string | null;
}

/** Escribe en la bitácora append-only del schema del tenant. */
@Injectable()
export class AuditService {
  private readonly logger = new Logger(AuditService.name);

  async record(db: PrismaClient, entry: AuditEntry): Promise<void> {
    if (!UUID_PATTERN.test(entry.entityId)) {
      this.logger.error(`Auditoría omitida: entityId no es UUID (${entry.action})`);
      return;
    }
    await db.auditLog.create({
      data: {
        userId:     entry.userId,
        action:     entry.action,
        entityType: entry.entityType,
        entityId:   entry.entityId,
        changes:    entry.changedFields?.length ? { fields: [...new Set(entry.changedFields)].sort() } : undefined,
        ipAddress:  entry.ipAddress?.slice(0, 45) ?? null,
      },
    });
  }
}
