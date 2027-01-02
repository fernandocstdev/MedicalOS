import {
  ACTIVITY_REPORT_ROLES, AGENDA_ROLES, ARCO_ROLES, BILLING_ADMIN_ROLES, BILLING_READ_ROLES, BILLING_WRITE_ROLES, CLINIC_SETTINGS_ROLES,
  ENCOUNTER_WRITE_ROLES, hasRole, INCOME_REPORT_ROLES, MEDICAL_INFO_ROLES, PATIENT_DELETE_ROLES, PATIENT_RECORD_ROLES, QUOTE_ROLES, QUOTE_WRITE_ROLES, SCHEDULE_MANAGE_ROLES,
  USER_ADMIN_ROLES, type UserRoleName,
} from '@medicalos/types';
import { searchText } from './utils';

export interface FaqItem {
  question: string;
  /** Un texto es un párrafo; una lista, pasos en orden */
  answer:   (string | string[])[];
  /** Pantalla donde se hace */
  link?:    { href: string; label: string };
  /** Otras palabras con que se busca y que no salen en el texto */
  keywords?: string;
}

/** `roles`: a quién le sirve; sin ellos, a todos. */
type FaqEntry = FaqItem & { roles?: readonly UserRoleName[] };

export interface FaqTopic<T extends FaqItem = FaqItem> { title: string; items: T[] }

/**
 * Preguntas frecuentes de Soporte. Al cambiar una pantalla hay que revisar aquí su respuesta: los nombres
 * entre comillas son los de los botones. Lo que el sistema aún no hace se dice tal cual, sin prometer fechas.
 */
const FAQ: FaqTopic<FaqEntry>[] = [
  {
    title: 'Primeros pasos y tu cuenta',
    items: [
      {
        question: '¿Qué necesito configurar antes de atender?',
        roles: CLINIC_SETTINGS_ROLES,
        answer: [[
          'Completa el domicilio y el teléfono de tu sucursal en Configuración → Sucursales.',
          'Agrega a cada médico y su horario en Agenda → Médicos.',
          'Registra tus servicios, con precio y duración, en Configuración → Servicios.',
          'Publica tu aviso de privacidad en Configuración → Aviso de privacidad.',
          'Invita a tu equipo en Configuración → Usuarios.',
        ]],
        keywords: 'empezar comenzar inicio instalar',
      },
      {
        question: '¿Por qué no veo algunas secciones o botones?',
        answer: [
          'Cada persona ve solo lo que corresponde a su rol. Por ejemplo, Recepción no ve las notas de consulta y el Contador no abre las fichas de los pacientes.',
          'Si necesitas otro acceso, pídeselo a un administrador de tu clínica.',
        ],
        keywords: 'permisos acceso falta desapareció rol',
      },
      {
        question: '¿Cómo cambio mi contraseña o mis datos de acceso?',
        answer: ['Elige tu nombre, al pie del menú, y después “Administrar cuenta”.'],
        keywords: 'password clave correo perfil sesión',
      },
      {
        question: '¿Puedo usar MedicalOS en el celular o la tablet?',
        answer: ['Sí, desde el navegador y con la misma cuenta. En el celular, el menú se abre con el botón de arriba a la izquierda. No hay una aplicación para descargar.'],
        keywords: 'móvil teléfono app iphone android ipad',
      },
      {
        question: '¿Cómo activo el modo oscuro?',
        answer: ['En Configuración → Apariencia elige claro, oscuro o el de tu sistema. Solo cambia en ese navegador, no para el resto del equipo.'],
        link: { href: '/configuracion/apariencia', label: 'Ir a Apariencia' },
        keywords: 'tema color noche',
      },
    ],
  },
  {
    title: 'Agenda y citas',
    items: [
      {
        question: '¿Cómo agendo una cita?',
        roles: AGENDA_ROLES,
        answer: [
          [
            'En la agenda, usa el botón “Agendar cita” o elige un espacio libre en la vista Semana.',
            'Busca al paciente y selecciona servicio, si aplica, y médico. La cita dura lo que dura el servicio.',
            'Elige el día en el calendario y después uno de los horarios libres. Los días en que el médico no da consulta salen apagados.',
            'Agrega el motivo, si lo quieres registrar, revisa el resumen y elige “Agendar cita”.',
          ],
          'También puedes agendar desde la ficha del paciente.',
        ],
        link: { href: '/agenda/citas/nueva', label: 'Agendar cita' },
        keywords: 'crear programar reservar',
      },
      {
        question: '¿Por qué no aparecen horarios libres?',
        roles: AGENDA_ROLES,
        answer: [
          'Revisa que el médico tenga horario ese día y que no haya un bloqueo. Lo ves en Agenda → Médicos, al elegirlo.',
          'Si tiene horario, puede que ya no quede un espacio tan largo como el servicio elegido, o que otro médico ocupe el mismo consultorio a esa hora.',
        ],
        link: { href: '/agenda/medicos', label: 'Ver médicos' },
        keywords: 'disponibilidad espacios lleno vacío',
      },
      {
        question: '¿Cómo cambio una cita de día, hora o médico?',
        roles: AGENDA_ROLES,
        answer: [
          'Elige la cita en la agenda y después “Cambiar horario”, o “Cambiar cita” en la cita completa. La cita vuelve a quedar como Programada, así que confirma el nuevo horario con el paciente.',
          'Solo se puede reprogramar antes de registrar la llegada. Las citas no se mueven arrastrándolas.',
        ],
        keywords: 'mover reagendar editar modificar',
      },
      {
        question: '¿Cómo cancelo una cita?',
        roles: AGENDA_ROLES,
        answer: ['Elige la cita y después “Cancelar cita”. Puedes anotar el motivo. El horario queda libre y la cancelación no se puede deshacer: si el paciente cambia de opinión, agenda otra cita.'],
        keywords: 'borrar eliminar',
      },
      {
        question: '¿Qué hago cuando llega el paciente? ¿Y si no llega?',
        roles: AGENDA_ROLES,
        answer: [
          'El día de la cita, elígela y usa “Registrar llegada”: pasa a En espera y el médico lo ve en su inicio.',
          'Si no se presentó, usa “No asistió”. Aparece después de la hora de la cita.',
        ],
        keywords: 'sala de espera recepción faltó inasistencia estados',
      },
      {
        question: '¿Cómo cambio el horario de un médico o registro vacaciones?',
        roles: [...SCHEDULE_MANAGE_ROLES, 'DOCTOR'],
        answer: [
          'Entra a Agenda → Médicos y elige al médico. Con “Editar horario” defines los turnos de cada día. Con “Bloquear periodo” registras vacaciones, congresos o juntas: en esos periodos no se agendan citas.',
          'Cada médico puede cambiar solo su propio horario. Recepción y los administradores, el de cualquiera.',
        ],
        link: { href: '/agenda/medicos', label: 'Ver médicos' },
        keywords: 'ausencia descanso turno día libre',
      },
      {
        question: '¿El paciente recibe un recordatorio de su cita?',
        roles: AGENDA_ROLES,
        answer: [
          'Sí, por correo, si tu clínica tiene activados los recordatorios. El paciente debe tener correo registrado y no haberse opuesto a recibirlos. Se envían de 8:00 a 21:00.',
          'Una cita agendada con menos anticipación que la configurada no lleva recordatorio. Para saber si ya salió, abre la cita y elige “Cita completa”: la fecha está en “Seguimiento”.',
          'Por ahora no se envían por WhatsApp ni SMS.',
        ],
        keywords: 'aviso notificación email mensaje',
      },
    ],
  },
  {
    title: 'Pacientes',
    items: [
      {
        question: '¿Cómo registro a un paciente?',
        roles: PATIENT_RECORD_ROLES,
        answer: [
          'En Pacientes, elige el botón “+”, captura sus datos, marca que aceptó el aviso de privacidad y elige “Guardar paciente”.',
          'Si ya hay alguien parecido, verás un aviso para que no abras dos expedientes de la misma persona.',
        ],
        link: { href: '/pacientes/nuevo', label: 'Registrar paciente' },
        keywords: 'alta nuevo agregar duplicado repetido',
      },
      {
        question: '¿Cómo encuentro a un paciente?',
        answer: ['Búscalo por nombre, teléfono, correo, CURP o número de expediente, con “Buscar” o en la lista de Pacientes. En el ícono de filtros de la lista también puedes filtrar por sexo y fecha de registro y, si abres fichas, por etiqueta. Cada etiqueta lleva el color que elige un administrador en Configuración > Etiquetas.'],
        link: { href: '/pacientes', label: 'Ir a Pacientes' },
        keywords: 'buscar filtrar lista',
      },
      {
        question: '¿Qué significan Activo, Nuevo e Inactivo?',
        roles: PATIENT_RECORD_ROLES,
        answer: [
          'Se calculan solos con las visitas y citas del paciente:',
          'Activo: se le atendió en los últimos 12 meses, o ya se le atendió antes y tiene una cita por venir.',
          'Nuevo: aún no se le atiende, y se registró en los últimos 12 meses o tiene una cita por venir.',
          'Inactivo: los demás.',
        ],
        keywords: 'estatus estado',
      },
      {
        question: '¿Qué archivos puedo adjuntar y quién los ve?',
        roles: PATIENT_RECORD_ROLES,
        answer: [
          'PDF, JPG, PNG o WebP de hasta 20 MB, en “Archivos adjuntos” de la ficha o en “Archivos” de una consulta. Las fotos HEIC del iPhone hay que convertirlas antes a JPG.',
          'Los estudios, radiografías, fotografías clínicas, documentos clínicos y consentimientos firmados solo los ven Administrador, Médico y Enfermería. Las identificaciones, pólizas y demás documentos administrativos los ve quien abre fichas.',
          'Los de una consulta confidencial, como psicología, solo los ven los profesionales de esa especialidad. Súbelos desde la consulta: los que se suben en la ficha no son confidenciales.',
        ],
        keywords: 'subir documentos imágenes radiografía laboratorio foto',
      },
      {
        question: '¿Dónde registro alergias, medicamentos y antecedentes?',
        roles: MEDICAL_INFO_ROLES,
        answer: ['Alergias y medicamentos: en la ficha del paciente, en “Información médica”, elige “Editar”. Quedan a la vista al atender una consulta.', 'Antecedentes y enfermedades: en “Datos”, en “Antecedentes”.', 'Cada cambio se guarda en “Historial de cambios”, al final de “Datos”, con quién lo hizo.'],
        keywords: 'historia clínica enfermedades expediente tipo de sangre',
      },
      {
        question: '¿Cómo doy de baja a un paciente? ¿Se borra su expediente?',
        roles: PATIENT_DELETE_ROLES,
        answer: [
          'En su ficha, al final de “Datos”, elige “Dar de baja”. Deja de aparecer en la lista, pero su expediente se conserva, como pide la norma del expediente clínico.',
          'Por ahora no se puede reactivar desde el sistema, así que confirma que sea la persona correcta.',
        ],
        keywords: 'eliminar borrar quitar reactivar',
      },
    ],
  },
  {
    title: 'Consultas',
    items: [
      {
        question: '¿Cómo inicio una consulta?',
        roles: ENCOUNTER_WRITE_ROLES,
        answer: [
          'Elige la cita en la agenda y después “Iniciar consulta”. Si el paciente llegó sin cita, usa el mismo botón en su ficha.',
          'Solo puede iniciarla quien tiene perfil de médico y, si hay cita, el médico de esa cita. Los perfiles los agrega un administrador en Agenda → Médicos.',
        ],
        keywords: 'atender abrir nota sin cita',
      },
      {
        question: '¿La nota se guarda sola?',
        roles: ENCOUNTER_WRITE_ROLES,
        answer: ['No. En cuanto escribes aparece “Guardar” arriba, junto a “Cambios sin guardar”; al guardar se lee la hora. Puedes cerrar la consulta y continuarla después, y tus consultas por firmar aparecen en el inicio.'],
        keywords: 'autoguardado perder borrador',
      },
      {
        question: '¿Cómo completo una consulta?',
        roles: ENCOUNTER_WRITE_ROLES,
        answer: ['Con “Completar consulta”, arriba o al final de la nota, donde también se lee qué falta. Se firma con tu nombre, la cita queda como Completada y ya no se pueden cambiar la nota, el formulario, los diagnósticos ni los signos vitales. Sí puedes seguir emitiendo documentos.'],
        keywords: 'terminar finalizar cerrar firma firmar',
      },
      {
        question: '¿Cómo cancelo una consulta que abrí por error?',
        roles: ENCOUNTER_WRITE_ROLES,
        answer: [
          'Mientras sea borrador, elige “Cancelar consulta”, al final de la nota o en el ícono de arriba. Sale del expediente y la cita se puede volver a atender. Solo puede hacerlo quien la atiende.',
          'Si ya emitiste documentos, cancélalos primero. Una consulta ya completada no se cancela: se corrige con una adenda.',
        ],
        keywords: 'eliminar borrar quitar descartar borrador equivocación',
      },
      {
        question: '¿Cómo agendo la siguiente cita al terminar?',
        roles: ENCOUNTER_WRITE_ROLES,
        answer: ['Después de completarla, elige “Agendar siguiente cita” en la misma consulta. Ya lleva al paciente, a ti como médico y el servicio de la cita: solo elige fecha y horario. Si ya tiene otra cita contigo, ahí aparece cuándo es.'],
        keywords: 'seguimiento próxima control revisión programar',
      },
      {
        question: '¿Cómo uso la nota de la consulta anterior?',
        roles: ENCOUNTER_WRITE_ROLES,
        answer: ['En “Última consulta”, a un lado de la nota, elige “Usar en la nota”: marca qué quieres traer (diagnósticos, plan…) y “Agregar a la nota”. Se suma a lo que ya escribiste, sin borrarlo. Aparece si el paciente tiene otra consulta firmada en la misma especialidad.'],
        keywords: 'copiar repetir seguimiento reutilizar',
      },
      {
        question: '¿Cómo guardo un texto que uso seguido?',
        roles: ENCOUNTER_WRITE_ROLES,
        answer: [
          'Escribe la nota, abre “Plantillas” (arriba de la nota), elige qué textos incluir y ponle un nombre. Para usarla en otra consulta, ábrela ahí mismo y elige “Usar”.',
          'Solo tú ves tus plantillas. Antes de guardar, revisa que no tengan datos del paciente. Para cambiar una, guárdala otra vez con el mismo nombre.',
        ],
        keywords: 'plantilla formato predeterminado exploración normal',
      },
      {
        question: '¿De dónde salen los diagnósticos sugeridos?',
        roles: ENCOUNTER_WRITE_ROLES,
        answer: ['De las consultas que tú has firmado, los más usados primero. Al elegir uno se llena también su código, si lo tenía. Nadie más ve los tuyos, y siempre puedes escribir otro.'],
        keywords: 'frecuentes cie-10 código autocompletar sugerencias',
      },
      {
        question: 'Me equivoqué en una nota ya firmada, ¿cómo la corrijo?',
        roles: ENCOUNTER_WRITE_ROLES,
        answer: ['Abre la consulta y usa “Agregar adenda”: escribe el motivo y la corrección. La nota original se conserva y la adenda queda con tu nombre y la fecha.'],
        keywords: 'editar modificar error adenda',
      },
      {
        question: '¿Quién puede leer las consultas?',
        roles: MEDICAL_INFO_ROLES,
        answer: [
          'Los médicos y los administradores. Enfermería registra signos vitales, pero no ve la nota. Recepción, Asistente y Contador no tienen acceso.',
          'Psicología es confidencial: la nota solo la leen los profesionales de esa especialidad. Los demás ven únicamente que la consulta existe.',
        ],
        keywords: 'privacidad confidencial psicología acceso',
      },
      {
        question: '¿Cómo registro los signos vitales?',
        roles: MEDICAL_INFO_ROLES,
        answer: ['Dentro de la consulta, en “Signos vitales”, a un lado de la nota, elige “Agregar toma”. Enfermería puede hacerlo desde la cita, con el botón “Signos vitales”, antes de que el médico firme.'],
        keywords: 'presión peso talla temperatura enfermería',
      },
      {
        question: '¿Dónde veo cómo ha cambiado un paciente?',
        roles: MEDICAL_INFO_ROLES,
        answer: [
          'En su ficha, en “Resumen”: toca el título de la gráfica para elegir qué ver, como peso, presión o dolor. Aparece lo que se midió al menos dos veces.',
          'Enfermería ve los signos vitales. Lo de una consulta confidencial, como psicología, solo lo ven los profesionales de esa especialidad.',
        ],
        keywords: 'gráfica evolución progreso peso imc presión dolor',
      },
      {
        question: '¿Cómo cambio los campos que se llenan en la consulta?',
        roles: CLINIC_SETTINGS_ROLES,
        answer: ['En Configuración → Formularios, abre la especialidad y elige “Editar campos” o “Crear formulario”. El cambio aplica a las consultas nuevas; las anteriores conservan los campos con que se llenaron.'],
        link: { href: '/configuracion/formularios', label: 'Ir a Formularios' },
        keywords: 'personalizar especialidad plantilla nutrición',
      },
    ],
  },
  {
    title: 'Recetas y documentos',
    items: [
      {
        question: '¿Cómo hago una receta, una orden de estudios o una constancia?',
        roles: ENCOUNTER_WRITE_ROLES,
        answer: ['Dentro de la consulta, usa “Emitir documento” y elige el tipo. A un lado ves cómo se va a imprimir. Solo los emite el profesional que atiende esa consulta. Todos quedan con folio en la consulta y en la ficha del paciente.'],
        keywords: 'certificado reposo incapacidad asistencia indicaciones laboratorio',
      },
      {
        question: '¿Cómo hago un consentimiento informado?',
        roles: ENCOUNTER_WRITE_ROLES,
        answer: [
          'Dentro de la consulta, usa “Emitir documento” y elige “Consentimiento informado”. Parte de un texto de la clínica, ajústalo para el paciente, indica quién firma y emítelo.',
          'Imprímelo y recaba las firmas, también las de los dos testigos. Después abre el documento y sube el archivo en “Documento firmado”; mientras falte, verás “Falta la firma”. Si recepción ya lo escaneó como “Consentimiento firmado” en la ficha, elígelo ahí mismo.',
        ],
        keywords: 'carta firma testigos riesgos cirugía extracción menor tutor',
      },
      {
        question: '¿Dónde preparo los textos de consentimiento?',
        roles: CLINIC_SETTINGS_ROLES,
        answer: ['En Configuración → Consentimientos. Revísalos con tu asesor legal. Si cambias uno, los ya emitidos quedan como estaban.'],
        link: { href: '/configuracion/consentimientos', label: 'Ir a Consentimientos' },
        keywords: 'plantilla formato carta',
      },
      {
        question: '¿Cómo guardo un documento en PDF?',
        roles: ENCOUNTER_WRITE_ROLES,
        answer: ['Abre el documento y elige “Imprimir o guardar PDF”. En la ventana de impresión, selecciona “Guardar como PDF” en lugar de una impresora.'],
        keywords: 'imprimir descargar enviar',
      },
      {
        question: '¿Puedo corregir una receta ya emitida?',
        roles: ENCOUNTER_WRITE_ROLES,
        answer: ['No se edita. Ábrela, usa “Cancelar documento” y emite otra desde la consulta. La anterior queda en el historial marcada como cancelada.'],
        keywords: 'editar modificar error cancelar',
      },
      {
        question: '¿Cómo pongo el logotipo de mi clínica en las recetas?',
        roles: CLINIC_SETTINGS_ROLES,
        answer: ['Súbelo en Configuración → Documentos, donde también ves cómo quedará. Los documentos ya emitidos conservan el logotipo que tenían.'],
        link: { href: '/configuracion/documentos', label: 'Ir a Documentos' },
        keywords: 'logo imagen membrete',
      },
    ],
  },
  {
    title: 'Presupuestos dentales',
    items: [
      {
        question: '¿Cómo hago un presupuesto?',
        roles: QUOTE_WRITE_ROLES,
        answer: [
          [
            'En la consulta, marca en el odontograma los tratamientos como “Por hacer”.',
            'En la ficha del paciente, en “Datos”, busca “Presupuestos dentales” y elige “Nuevo presupuesto”.',
            'Elige el servicio de cada tratamiento, ajusta el precio y agrega otros conceptos si hacen falta.',
            'Revisa la vigencia, elige “Crear presupuesto” y después “Imprimir o guardar PDF”.',
          ],
          'Lo hace un dentista o el administrador. El descuento solo lo pone el administrador.',
        ],
        keywords: 'cotización odontograma precio dentista plan tratamiento',
      },
      {
        question: '¿Cómo registro si el paciente lo aceptó?',
        roles: QUOTE_ROLES,
        answer: ['Abre el presupuesto desde la ficha del paciente y elige “Lo aceptó” o “Lo rechazó”. Mientras siga vigente, puedes corregir la respuesta. Si venció, hay que hacer uno nuevo.'],
        keywords: 'respuesta aceptado rechazado vencido vigencia',
      },
      {
        question: '¿Puedo cambiar un presupuesto ya hecho?',
        roles: QUOTE_WRITE_ROLES,
        answer: ['No se edita, para que coincida con la hoja que tiene el paciente. Haz otro y, si el anterior tenía un error, usa “Cancelar presupuesto”: queda en el historial marcado como cancelado.'],
        keywords: 'editar modificar corregir cancelar',
      },
    ],
  },
  {
    title: 'Cobros y caja',
    items: [
      {
        question: '¿Cómo cobro un presupuesto aceptado?',
        roles: BILLING_WRITE_ROLES,
        answer: [
          'Elige “Cobrar” en el presupuesto, o en Cobros → Por cobrar, donde aparecen arriba los aceptados sin cobrar. Se abre una cuenta con sus conceptos y su descuento, y ahí registras el pago completo o en partes.',
          'Lo que falta se ve en el presupuesto, en la ficha del paciente y en Cobros. Mientras tenga cobro, el presupuesto no se puede cancelar ni cambiar a rechazado.',
        ],
        link: { href: '/cobros', label: 'Ir a Cobros' },
        keywords: 'dental anticipo parcialidades abono saldo tratamiento',
      },
      {
        question: '¿Cómo cobro una consulta?',
        roles: BILLING_WRITE_ROLES,
        answer: [
          [
            'Abre la cita completa, o la ficha del paciente en “Datos”, y elige “Cobrar”. También puedes usar “Nuevo cobro” en Cobros.',
            'Revisa los conceptos, agrega un descuento si aplica y elige “Continuar al pago”.',
            'Elige la forma de pago, revisa el monto y elige “Registrar pago”.',
          ],
          'Para entregar el comprobante, usa “Ver recibo”.',
        ],
        link: { href: '/cobros/nuevo', label: 'Nuevo cobro' },
        keywords: 'pagar pago tarjeta efectivo transferencia recibo descuento',
      },
      {
        question: '¿Puedo recibir un pago en partes?',
        roles: BILLING_WRITE_ROLES,
        answer: ['Sí. Registra el monto que recibes y el cobro queda como Pago parcial. Lo que falta aparece en Cobros → Por cobrar, donde puedes registrar los siguientes pagos.'],
        keywords: 'abono anticipo parcial adeudo saldo mensualidades',
      },
      {
        question: '¿Por qué no me deja cobrar en efectivo?',
        roles: BILLING_WRITE_ROLES,
        answer: ['La caja de esa sucursal está cerrada. Ábrela en Cobros → Caja con el efectivo con el que empiezas. Para tarjeta y transferencia no hace falta.'],
        link: { href: '/cobros/caja', label: 'Ir a Caja' },
        keywords: 'abrir caja error',
      },
      {
        question: '¿Cómo hago el corte de caja?',
        roles: BILLING_WRITE_ROLES,
        answer: [
          [
            'En Cobros → Caja, registra con “Entrada o salida” el efectivo que no fue de cobros, como compras o retiros.',
            'Cuenta el dinero y escríbelo en “Efectivo contado”. Ahí mismo ves si falta o sobra.',
            'Elige “Cerrar caja”.',
          ],
          'Una caja cerrada ya no se puede cambiar. Para ver qué la compone, usa “Ver movimientos”.',
        ],
        link: { href: '/cobros/caja', label: 'Ir a Caja' },
        keywords: 'cerrar arqueo turno diferencia',
      },
      {
        question: '¿Cómo corrijo un cobro o devuelvo dinero?',
        roles: BILLING_ADMIN_ROLES,
        answer: [
          'En Cobros → Todos, abre el cobro. En “Correcciones” puedes reembolsar un pago, cambiar el descuento o cancelar el cobro. Los pagos no se editan ni se borran: se reembolsan y todo queda en el historial.',
          'Para cancelar un cobro que ya tiene pagos, primero reembólsalos.',
        ],
        link: { href: '/cobros?ver=todos', label: 'Ver todos los cobros' },
        keywords: 'reembolso devolución eliminar error',
      },
      {
        question: '¿Quién puede corregir o reembolsar un cobro?',
        roles: ['RECEPTIONIST', 'ACCOUNTANT'],
        answer: ['Solo un administrador. Los reembolsos, las cancelaciones y los cambios de descuento se hacen al abrir el cobro.'],
        keywords: 'reembolso devolución cancelar error',
      },
      {
        question: '¿Puedo emitir facturas (CFDI)?',
        roles: BILLING_READ_ROLES,
        answer: ['Por ahora no. MedicalOS genera recibos, que no son comprobantes fiscales. La factura se emite por fuera.'],
        keywords: 'factura sat rfc fiscal',
      },
    ],
  },
  {
    title: 'Reportes',
    items: [
      {
        question: '¿Dónde veo cuánto ingresó y cómo lo descargo?',
        roles: INCOME_REPORT_ROLES,
        answer: ['En Reportes → Ingresos. Elige el periodo y verás el total por forma de pago, servicio, concepto y profesional. En “Descargar” puedes bajar el reporte en Excel o los pagos uno por uno, imprimirlo o guardarlo en PDF.'],
        link: { href: '/reportes', label: 'Ir a Ingresos' },
        keywords: 'ventas dinero exportar excel csv contador',
      },
      {
        question: '¿Dónde veo cuántas citas y pacientes tuvimos?',
        roles: ACTIVITY_REPORT_ROLES,
        answer: ['En Reportes → Actividad: citas, consultas y pacientes del periodo que elijas, con las horas de más demanda, lo de cada profesional y los diagnósticos más frecuentes. Las gráficas van por día, semana o mes, y en “Descargar” lo bajas en Excel.'],
        link: { href: '/reportes/actividad', label: 'Ir a Actividad' },
        keywords: 'estadísticas inasistencias productividad diagnósticos semana exportar excel',
      },
    ],
  },
  {
    title: 'Equipo y configuración',
    items: [
      {
        question: '¿Cómo agrego a alguien de mi equipo?',
        roles: USER_ADMIN_ROLES,
        answer: [
          'En Configuración → Usuarios elige “Invitar” y captura su nombre, correo y rol. Le llega un correo para crear su cuenta o entrar con la que ya tenga; debe usar ese mismo correo.',
          'Si no le llega, pídele que revise el correo no deseado. Desde su registro puedes reenviar la invitación.',
        ],
        link: { href: '/configuracion/usuarios/nuevo', label: 'Invitar' },
        keywords: 'usuario empleado recepcionista asistente alta',
      },
      {
        question: 'Invité a un médico, ¿por qué no aparece en la agenda?',
        roles: USER_ADMIN_ROLES,
        answer: ['La invitación le da acceso, pero para tener citas necesita un perfil de médico. Agrégalo en Agenda → Médicos con “Agregar médico” (especialidad, cédula y duración de consulta) y después define su horario. Un administrador que da consulta también lo necesita.'],
        link: { href: '/agenda/medicos/nuevo', label: 'Agregar médico' },
        keywords: 'doctor especialidad cédula perfil',
      },
      {
        question: '¿Cómo quito el acceso a alguien que ya no trabaja aquí?',
        roles: USER_ADMIN_ROLES,
        answer: ['Abre a la persona en Configuración → Usuarios y elige “Desactivar”. Pierde el acceso de inmediato y se conserva todo lo que registró. Puedes reactivarla cuando quieras.'],
        link: { href: '/configuracion/usuarios', label: 'Ir a Usuarios' },
        keywords: 'eliminar borrar baja despedir empleado',
      },
      {
        question: '¿Cómo cambio mis precios y servicios?',
        roles: CLINIC_SETTINGS_ROLES,
        answer: ['En Configuración → Servicios, abre el servicio y cambia su precio, duración o los médicos que lo ofrecen. Los cobros ya hechos conservan el precio anterior.'],
        link: { href: '/configuracion/servicios', label: 'Ir a Servicios' },
        keywords: 'tarifa costo catálogo tratamiento',
      },
      {
        question: '¿Cómo agrego una sucursal o un consultorio?',
        roles: CLINIC_SETTINGS_ROLES,
        answer: ['En Configuración → Sucursales, elige “Agregar sucursal”, o abre una para agregarle consultorios. Después asigna cada turno del horario de los médicos a su sucursal y consultorio. Cuántas sucursales activas puedes tener depende de tu plan; los consultorios no tienen límite.'],
        link: { href: '/configuracion/sucursales', label: 'Ir a Sucursales' },
        keywords: 'sede clínica domicilio',
      },
      {
        question: '¿Cómo activo los recordatorios por correo?',
        roles: CLINIC_SETTINGS_ROLES,
        answer: ['En Configuración → Recordatorios, enciende “Enviar recordatorios por correo” y elige si salen 24 o 48 horas antes. El correo lleva la fecha, la hora, el médico y el lugar; nunca el motivo ni la especialidad.'],
        link: { href: '/configuracion/recordatorios', label: 'Ir a Recordatorios' },
        keywords: 'aviso notificación email encender',
      },
    ],
  },
  {
    title: 'Privacidad de los pacientes',
    items: [
      {
        question: 'Un paciente ya no quiere recibir recordatorios, ¿qué hago?',
        roles: PATIENT_RECORD_ROLES,
        answer: ['En su ficha, en “Datos”, elige “Editar” y marca “No desea recibir recordatorios ni avisos”. Sus citas se siguen agendando igual.'],
        keywords: 'oposición correo desactivar cancelar suscripción',
      },
      {
        question: 'Un paciente pide una copia de sus datos o que se corrijan o eliminen, ¿qué hago?',
        roles: ARCO_ROLES,
        answer: [
          'Es una solicitud ARCO (acceso, rectificación, cancelación u oposición). Regístrala en Solicitudes ARCO: el sistema calcula la fecha límite, de 20 días hábiles, y guarda la respuesta que le diste.',
          'Para entregarle una copia, usa “Datos del paciente”, al final de “Datos” en su ficha, e imprímela o guárdala en PDF.',
        ],
        link: { href: '/solicitudes-arco', label: 'Ir a Solicitudes ARCO' },
        keywords: 'derechos ley protección expediente copia',
      },
      {
        question: 'Un paciente pide una copia de sus datos, ¿qué hago?',
        roles: PATIENT_RECORD_ROLES.filter((role) => !hasRole(role, ARCO_ROLES)),
        answer: ['Avisa cuanto antes a un administrador, que es quien registra la solicitud y entrega la copia. La ley da un plazo para responder.'],
        keywords: 'arco derechos expediente corregir eliminar',
      },
    ],
  },
  {
    title: 'Tu plan',
    items: [
      {
        question: '¿Qué pasa cuando termina la prueba gratis o la suscripción?',
        roles: CLINIC_SETTINGS_ROLES,
        answer: ['La clínica queda en solo lectura: puedes consultar y descargar todo, pero no registrar pacientes, citas ni cobros nuevos. No se borra nada. Al contratar un plan vuelves a trabajar normal.'],
        link: { href: '/configuracion/plan', label: 'Ver mi plan' },
        keywords: 'vencer expirar bloqueado datos perder',
      },
      {
        question: '¿Cómo cambio de plan, forma de pago o cancelo?',
        roles: CLINIC_SETTINGS_ROLES,
        answer: ['Todo está en Configuración → Plan. Para bajar a un plan menor, primero desactiva los médicos o sucursales que excedan su límite. Si cancelas, sigues trabajando hasta el final del periodo pagado.'],
        link: { href: '/configuracion/plan', label: 'Ver mi plan' },
        keywords: 'suscripción tarjeta precio mejorar recibos',
      },
    ],
  },
];

/** Preguntas que le sirven a un rol, sin los temas que quedan vacíos. */
export function faqFor(role: UserRoleName): FaqTopic[] {
  return FAQ.flatMap(({ title, items }) => {
    const visible = items.filter(({ roles }) => !roles || hasRole(role, roles)).map(({ roles: _, ...item }) => item);
    return visible.length > 0 ? [{ title, items: visible }] : [];
  });
}

/** Preguntas que contienen todas las palabras buscadas, en cualquier parte. */
export function searchFaq(topics: FaqTopic[], query: string): FaqTopic[] {
  const words = searchText(query).split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  if (words.length === 0) return topics;
  return topics.flatMap(({ title, items }) => {
    const found = items.filter(({ question, answer, keywords }) => {
      const text = searchText([title, question, ...answer.flat(), keywords].join(' '));
      return words.every((word) => text.includes(word));
    });
    return found.length > 0 ? [{ title, items: found }] : [];
  });
}
