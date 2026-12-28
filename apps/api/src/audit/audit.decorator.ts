import { SetMetadata } from '@nestjs/common';

export const AUDIT_KEY = 'audit';

export interface AuditOptions {
  /** Verbo en formato `entidad.accion`, p. ej. `patient.read`, `appointment.cancel` */
  action:     string;
  entityType: string;
  /**
   * De dónde sale el id de la entidad: un parámetro de ruta (`params.id`) o el `id` de la respuesta
   * (útil en `create`). Por defecto `params.id`.
   */
  entityId?:  'params.id' | 'response.id';
  /** Campos del cuerpo que son un objeto y se registran por clave: `form` → `form.waist_cm` */
  nested?:    string[];
}

/**
 * Marca un endpoint para registrar en `audit_logs` cada vez que responde con éxito.
 * Requisito de NOM-024: rastrear quién consultó o modificó información de pacientes.
 */
export const Audit = (options: AuditOptions) => SetMetadata(AUDIT_KEY, options);
