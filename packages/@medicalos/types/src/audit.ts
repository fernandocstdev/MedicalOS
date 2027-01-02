import type { UserRoleName } from './roles';

/** Quién consulta la bitácora. */
export const AUDIT_ROLES = ['CLINIC_ADMIN'] as const satisfies readonly UserRoleName[];

/**
 * Todo lo que se registra en la bitácora y cómo se lee en pantalla, después del nombre de quien lo hizo.
 * `@Audit()` solo acepta estas acciones: una nueva no compila sin su texto. No quitar las que dejen de usarse:
 * sus registros se conservan.
 */
export const AUDIT_ACTION_LABELS = {
  'patient.read':              'Vio la ficha',
  'patient.create':            'Registró al paciente',
  'patient.update':            'Cambió datos de la ficha',
  'patient.delete':            'Dio de baja al paciente',
  'patient.export':            'Descargó los datos del paciente',
  'patient.changes.read':      'Vio el historial de cambios',
  'patient.medical.read':      'Vio la información médica',
  'patient.medical.update':    'Cambió los antecedentes',
  'patient.allergy.add':       'Agregó una alergia',
  'patient.allergy.remove':    'Quitó una alergia',
  'patient.medication.add':    'Agregó un medicamento',
  'patient.medication.remove': 'Quitó un medicamento',
  'patient.encounters.read':   'Vio la lista de consultas',
  'patient.documents.read':    'Vio la lista de documentos',
  'patient.evolution.read':    'Vio las gráficas de evolución',
  'patient.dental.read':       'Vio el odontograma',
  'patient.payments.read':     'Vio el historial de pagos',
  'patient.quotes.read':       'Vio la lista de presupuestos',
  'patient.files.read':        'Vio la lista de archivos',
  'patient.file.add':          'Agregó un archivo',
  'patient.file.place':        'Ligó o sacó un archivo de una consulta',
  'patient.file.remove':       'Quitó un archivo',
  'patient-file.read':         'Abrió un archivo',
  'patient.photo.set':         'Guardó la fotografía',
  'patient.photo.remove':      'Quitó la fotografía',

  'appointment.read':          'Vio una cita',
  'appointment.create':        'Agendó una cita',
  'appointment.update':        'Cambió una cita',
  'appointment.status.update': 'Cambió el estado de una cita',

  'encounter.read':            'Vio una consulta',
  'encounter.sheet.read':      'Abrió la hoja para imprimir de una consulta',
  'encounter.summary.read':    'Reunió las consultas para un resumen clínico',
  'encounter.open':            'Inició una consulta',
  'encounter.update':          'Cambió la nota de una consulta',
  'encounter.sign':            'Firmó una consulta',
  'encounter.cancel':          'Canceló una consulta en borrador',
  'encounter.addendum.add':    'Agregó una adenda',
  'encounter.vitals.add':      'Registró signos vitales',
  'encounter.vitals.remove':   'Quitó signos vitales',
  'encounter.dental.add':      'Agregó al odontograma',
  'encounter.dental.close':    'Cerró un registro del odontograma',
  'encounter.dental.reopen':   'Reabrió un registro del odontograma',
  'encounter.dental.remove':   'Quitó un registro del odontograma',
  'encounter.documents.read':  'Vio los documentos de una consulta',

  'document.read':             'Vio un documento',
  'document.issue':            'Emitió un documento',
  'document.cancel':           'Canceló un documento',
  'document.signed-file.set':  'Ligó un consentimiento firmado',
  'document.result.add':       'Ligó un resultado a su orden de estudios',
  'document.result.remove':    'Desligó un resultado de su orden de estudios',
  'document.studies.close':    'Dejó de esperar los resultados de una orden',
  'document.studies.reopen':   'Volvió a esperar los resultados de una orden',

  'charge.read':               'Vio un cobro',
  'charge.create':             'Registró un cobro',
  'charge.discount':           'Aplicó un descuento',
  'charge.pay':                'Registró un pago',
  'charge.refund':             'Registró un reembolso',
  'charge.cancel':             'Canceló un cobro',
  'quote.read':                'Vio un presupuesto',
  'quote.create':              'Creó un presupuesto',
  'quote.accept':              'Marcó un presupuesto como aceptado',
  'quote.reject':              'Marcó un presupuesto como rechazado',
  'quote.cancel':              'Canceló un presupuesto',
  'cash.read':                 'Vio un turno de caja',
  'cash.open':                 'Abrió la caja',
  'cash.movement':             'Registró un movimiento de caja',
  'cash.close':                'Cerró la caja',
  'report.payments.export':    'Descargó el reporte de pagos',

  'arco_request.read':         'Vio una solicitud ARCO',
  'arco_request.create':       'Registró una solicitud ARCO',
  'arco_request.resolve':      'Resolvió una solicitud ARCO',
  'audit.read':                'Consultó la bitácora',

  'user.invite':               'Invitó a una persona',
  'user.invitation.resend':    'Reenvió una invitación',
  'user.invitation.cancel':    'Canceló una invitación',
  'user.update':               'Cambió los datos o el acceso de una persona',
  'provider.create':           'Creó un perfil de médico',
  'provider.update':           'Cambió un perfil de médico',
  'provider.schedule.update':  'Cambió el horario de un médico',
  'schedule_block.create':     'Bloqueó un horario',
  'schedule_block.delete':     'Quitó un bloqueo de horario',

  'clinic.create':                'Registró la clínica',
  'clinic.settings.update':       'Cambió los datos de la clínica',
  'clinic.privacy_notice.update': 'Cambió el aviso de privacidad',
  'clinic.reminders.update':      'Cambió los recordatorios',
  'clinic.logo.set':              'Cambió el logotipo',
  'clinic.logo.remove':           'Quitó el logotipo',
  'branch.create':             'Creó una sucursal',
  'branch.update':             'Cambió una sucursal',
  'room.create':               'Creó un consultorio',
  'room.update':               'Cambió un consultorio',
  'service.create':            'Creó un servicio',
  'service.update':            'Cambió un servicio',
  'patient-tag.create':        'Creó una etiqueta',
  'patient-tag.update':        'Cambió una etiqueta',
  'patient-tag.delete':        'Eliminó una etiqueta',
  'form.publish':              'Publicó un formulario',
  'form.restore':              'Restauró un formulario',
  'form.status':               'Activó o desactivó un formulario',
  'consent-template.create':   'Creó un texto de consentimiento',
  'consent-template.update':   'Cambió un texto de consentimiento',
  'consent-template.delete':   'Eliminó un texto de consentimiento',
  'note-template.create':      'Creó una plantilla de nota',
  'note-template.update':      'Cambió una plantilla de nota',
  'note-template.delete':      'Eliminó una plantilla de nota',
  'subscription.checkout':     'Empezó el pago de la suscripción',
  'subscription.portal':       'Abrió la administración del pago',
} as const satisfies Record<string, string>;

export type AuditAction = keyof typeof AUDIT_ACTION_LABELS;

export const AUDIT_KINDS = ['READ', 'CHANGE', 'EXPORT'] as const;
export type AuditKind = (typeof AUDIT_KINDS)[number];
export const AUDIT_KIND_LABELS: Record<AuditKind, string> = { READ: 'Lecturas', CHANGE: 'Cambios', EXPORT: 'Descargas' };

/** Sale de cómo termina la acción; el filtro de la API usa la misma regla. */
export const auditKindOf = (action: string): AuditKind =>
  (action.endsWith('.read') ? 'READ' : action.endsWith('.export') ? 'EXPORT' : 'CHANGE');
