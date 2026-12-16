# Normativa mexicana

Qué normas aplican, qué resuelve hoy el código y qué falta. **No es una opinión legal**: antes de
salir a producción hay que validarlo con un especialista.

## NOM-024-SSA3-2012 — Sistemas de información de registro electrónico para la salud

Pide, entre otras cosas, identificar a cada usuario, controlar el acceso por perfil y registrar quién
accede o modifica la información.

| Requisito | Estado | Dónde |
|---|---|---|
| Usuarios identificados individualmente | Hecho | Clerk + `users` por clínica |
| Acceso según perfil | Parcial | `@Roles()`; faltan perfiles finos |
| Bitácora de accesos y cambios | Hecho para pacientes | [Auditoría](../arquitectura/auditoria.md) |
| Bitácora no alterable | Hecho | Trigger append-only en `audit_logs` |
| Consulta de la bitácora | Pendiente | |
| Catálogos oficiales (CIE-10, CLUES, etc.) | Pendiente | El diagnóstico acepta un código CIE-10, sin compararlo con el catálogo |
| Firma electrónica de documentos clínicos | Pendiente | Recetas y constancias se firman a mano al imprimirlas |

## NOM-004-SSA3-2012 — Del expediente clínico

| Requisito | Estado | Dónde |
|---|---|---|
| Conservar el expediente al menos 5 años desde el último acto médico | Parcial | Baja lógica de pacientes (`deleted_at`); no hay purga. Ver [retención](#retención-de-5-años-pendiente) |
| Contenido mínimo del expediente (historia clínica, notas de evolución, etc.) | Parcial | Antecedentes en la ficha y nota de evolución por consulta; falta consentimiento informado |
| Documentos del expediente (estudios, consentimientos firmados) | Hecho | [Archivos adjuntos](../arquitectura/archivos.md) en la ficha; quitarlos no los borra |
| Identificación del médico con cédula profesional | Hecho | Cédula del médico en la consulta firmada |
| Notas no modificables una vez firmadas | Hecho | Triggers en `encounters`; correcciones en `encounter_addenda` |

## Recetas (LGS y Reglamento de Insumos para la Salud)

| Requisito | Estado | Dónde |
|---|---|---|
| Nombre, domicilio y cédula de quien prescribe, institución del título y fecha | Hecho | Membrete de la receta. El domicilio sale de la sucursal y la institución del perfil del médico: hay que capturarlos |
| Dosis, vía, frecuencia y duración de cada medicamento | Hecho | Obligatorios al emitir |
| Firma autógrafa | Manual | El documento deja el espacio: se imprime y se firma a mano |
| Estupefacientes y psicotrópicos | No cubierto | Requieren recetario especial; no emitirlos desde aquí |

## LFPDPPP — Ley Federal de Protección de Datos Personales en Posesión de los Particulares

Los datos de salud son **datos personales sensibles**: requieren consentimiento expreso y medidas
de seguridad reforzadas. La ley se reemplazó en marzo de 2025 por una nueva LFPDPPP; el texto del
aviso evita citar artículos para no depender de la numeración.

**Responsable y encargado.** Cada clínica es la **responsable** del tratamiento de los datos de sus
pacientes; MedicalOS actúa como **encargado** (trata los datos por cuenta de la clínica). Por eso el
aviso se publica con la razón social y el domicilio de cada clínica.

| Requisito | Estado | Dónde |
|---|---|---|
| Consentimiento expreso del aviso de privacidad | Hecho | `privacyConsent: true` obligatorio al crear; se guarda `consent_given_at` |
| Aviso de privacidad integral | Hecho (plantilla) | Página pública `/aviso-de-privacidad` por clínica; el admin captura los datos del responsable en Configuración |
| Validación legal del texto del aviso | Pendiente | La plantilla base debe revisarla un abogado |
| Derechos ARCO (acceso, rectificación, cancelación, oposición) | Hecho | Registro de solicitudes con plazo de 20 días hábiles (`/solicitudes-arco`). Ver [abajo](#derechos-arco) |
| Oposición a recordatorios y avisos | Hecho | Casilla en la ficha; se guarda `reminders_opt_out_at`. Notificaciones debe respetarla |
| Minimizar exposición de datos | Parcial | Listas sin CURP, correo ni fotografía; bitácora sin valores; la fotografía se borra al cambiarla o quitarla |
| Aislamiento entre clínicas | Hecho | Schema por clínica + verificación de organización |

### Derechos ARCO

El titular (el paciente) pide ejercer un derecho por el medio del aviso de privacidad; el
administrador lo registra en **Solicitudes ARCO** con la fecha en que llegó. La ley da **20 días
hábiles** para responder: el sistema calcula la fecha límite sin contar el día de recepción, fines
de semana ni los feriados obligatorios de la LFT (art. 74), avisa en Inicio cuando una solicitud está
vencida o le quedan 5 días hábiles o menos, y guarda la respuesta, quién la dio y cuándo.

| Derecho | Cómo se atiende en MedicalOS |
|---|---|
| Acceso | "Datos del paciente": copia imprimible (o PDF) de sus datos, citas y solicitudes, con sus archivos para abrirlos y entregarlos aparte. Auditado (`patient.export`) |
| Rectificación | Editar la ficha; la bitácora registra qué campos cambiaron |
| Cancelación / revocación del consentimiento | Baja del paciente: los datos quedan bloqueados y solo se conservan por la retención de la NOM-004 |
| Oposición | Casilla "No desea recibir recordatorios ni avisos" en la ficha. Las citas se siguen agendando |

Solo el administrador ve y gestiona las solicitudes (`ARCO_ROLES`). Una solicitud resuelta ya no
cambia: la base exige respuesta, fecha y responsable al cerrarla.

### Retención de 5 años (pendiente)

Política decidida para cuando se construya: pasados 5 años desde el último acto médico de un
paciente dado de baja, el sistema **lista** los expedientes que ya pueden suprimirse y el
administrador **confirma** cada supresión; los datos se **anonimizan** (no se borran filas, para no
romper la bitácora append-only ni las relaciones). No habrá purga automática.

## Medidas técnicas transversales

| Medida | Estado |
|---|---|
| Cifrado en tránsito (TLS) | Depende del despliegue; pendiente de definir |
| Cifrado en reposo | Depende de los proveedores de Postgres y del almacenamiento de archivos; pendiente de definir |
| Respaldos y prueba de restauración | Pendiente |
| Datos fuera de logs | Los logs de la API no imprimen datos de pacientes; mantenerlo así |
| Secretos fuera del repo | `.env` ignorado; `.env.example` solo con valores locales |

## Al construir un módulo nuevo con datos de pacientes

- [ ] Endpoints de lectura de detalle y de escritura con `@Audit()`.
- [ ] Borrado lógico, no físico.
- [ ] Listas devuelven solo lo necesario para identificar al paciente.
- [ ] Nada de datos clínicos en logs, mensajes de error ni `audit_logs.changes`.
- [ ] `@Roles()` revisado contra la [matriz de permisos](../arquitectura/autenticacion-y-permisos.md#matriz-de-permisos-por-endpoint).
