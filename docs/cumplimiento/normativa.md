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
| Consulta de la bitácora | Hecho | Por persona, paciente, tipo y fechas; solo administradores. [Auditoría](../arquitectura/auditoria.md#consultarla) |
| Catálogos oficiales (CIE-10, CLUES, etc.) | Pendiente | El diagnóstico acepta un código CIE-10, sin compararlo con el catálogo |
| Firma electrónica de documentos clínicos | Pendiente | Recetas, constancias, resúmenes y notas se firman a mano al imprimirlos |

## NOM-004-SSA3-2012 — Del expediente clínico

| Requisito | Estado | Dónde |
|---|---|---|
| Conservar el expediente al menos 5 años desde el último acto médico | Parcial | Baja lógica de pacientes (`deleted_at`); no hay purga. Ver [retención](#retención-de-5-años-pendiente) |
| Contenido mínimo del expediente (historia clínica, notas de evolución, etc.) | Parcial | Antecedentes en la ficha y nota de evolución por consulta |
| Datos de cada nota: nombre, edad, sexo y número de expediente (5.9); fecha, hora, quien la elabora y su firma (5.10) | Hecho, con firma en papel | Hoja imprimible de la consulta firmada. La edad es la del día de la consulta y deja el espacio para la firma autógrafa |
| Resumen clínico (4.10) | Hecho, con firma en papel | Se emite desde la consulta y exige padecimiento actual, evolución, estudios, diagnósticos, tratamientos y pronóstico. El borrador sale del expediente y el médico lo ajusta. Debe solicitarse por escrito (5.6): el sistema lo recuerda, pero no impide emitirlo sin la solicitud |
| Carta de consentimiento informado (10.1) | Hecho, con firma en papel | Se emite desde la consulta con lo que pide el 10.1.1: establecimiento, lugar y fecha, título, acto autorizado, riesgos y beneficios, autorización para contingencias, y espacios de firma del paciente o quien lo representa, el médico y dos testigos. El sistema no decide cuándo es obligatoria (10.1.2) ni impide seguir sin ella; los textos son de la clínica y debe revisarlos un abogado |
| Documentos del expediente (estudios, consentimientos firmados) | Hecho | [Archivos adjuntos](../arquitectura/archivos.md) en la ficha; quitarlos no los borra |
| Identificación del médico con cédula profesional | Hecho | Cédula del médico en la consulta firmada |
| Notas no modificables una vez firmadas | Hecho | Triggers en `encounters`; correcciones en `encounter_addenda`. Solo se cancela un borrador, y se conserva con su registro en la bitácora |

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
| Consentimiento expreso y por escrito para datos sensibles (art. 8: firma autógrafa, electrónica u otro mecanismo de autenticación) | Parcial | `privacyConsent: true` obligatorio al crear; se guarda `consent_given_at`. Lo marca el personal: no queda la firma del paciente |
| Aviso de privacidad integral | Hecho (plantilla) | Página pública `/aviso-de-privacidad` por clínica; el admin captura los datos del responsable en Configuración |
| Informar de inmediato al titular una vulneración que lo afecte de forma significativa (art. 19) | Pendiente | Falta el procedimiento |
| Validación legal del texto del aviso | Pendiente | La plantilla base debe revisarla un abogado |
| Derechos ARCO (acceso, rectificación, cancelación, oposición) | Hecho | Registro de solicitudes con plazo de 20 días hábiles (`/solicitudes-arco`). Ver [abajo](#derechos-arco) |
| Oposición a recordatorios y avisos | Hecho | Casilla en la ficha; se guarda `reminders_opt_out_at` y los [recordatorios](../arquitectura/recordatorios.md) la respetan |
| Minimizar exposición de datos | Parcial | Listas sin CURP ni correo; la fotografía y el estatus solo llegan a la lista de quien abre fichas (el contador no los recibe) y no a los buscadores; bitácora sin valores; la fotografía se borra al cambiarla o quitarla |
| Aislamiento entre clínicas | Hecho | Schema por clínica + verificación de organización |

### Ubicación de los datos y proveedores de nube

Investigado el 21 de diciembre de 2026 en el texto de la [ley de 2025][ley] (última reforma DOF
14-11-2025) y del [reglamento de 2011][reglamento].

**No encontramos ninguna disposición en esos dos textos que obligue a guardar los datos en México** ni
que prohíba hacerlo fuera. La NOM-024 y la NOM-004 no se han revisado en su texto oficial sobre este
punto (el sitio del DOF no abrió).

Los proveedores que guardan o procesan datos por cuenta de la clínica (servidores, base de datos,
archivos, Clerk, y Resend para los correos) son encargados. El reglamento pide:

| Tema | Regla | Artículo |
|---|---|---|
| Enviar datos a un encargado, dentro o fuera de México | No requiere informar al paciente ni su consentimiento | 53 |
| Relación con el encargado | Contrato u otro instrumento que la acredite | 51 |
| Subcontratación (MedicalOS contrata a sus proveedores) | La autoriza la clínica; puede preverse en el contrato | 54 y 55 |
| Nube con condiciones generales de contratación | El proveedor debe: tener políticas acordes con la ley, transparentar subcontrataciones, no apropiarse de la información, guardar confidencialidad, avisar cambios, permitir limitar el tratamiento, tener medidas de seguridad, suprimir los datos al terminar e impedir accesos sin privilegios | 52 |

**Reserva:** el reglamento es de la ley anterior, abrogada. La nueva ordenó adecuar los reglamentos en
90 días (transitorio Décimo Segundo) y no encontramos uno nuevo; falta confirmar que el de 2011 siga
aplicando.

Pendiente antes de usar datos reales:

- [ ] Aceptar o firmar el acuerdo de tratamiento de datos de cada proveedor y revisarlo contra el art. 52.
- [ ] Términos de servicio con las clínicas: MedicalOS como encargado, lista de proveedores y autorización
      para subcontratarlos.
- [ ] Revisar si el contrato de alguna clínica exige alojar los datos en México.

[ley]: https://www.diputados.gob.mx/LeyesBiblio/pdf/LFPDPPP.pdf
[reglamento]: https://www.diputados.gob.mx/LeyesBiblio/regley/Reg_LFPDPPP.pdf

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

## Preguntas para el abogado

1. ¿Alguna norma de salud (NOM-024, NOM-004, Ley General de Salud) exige alojar los expedientes en México?
2. ¿Sigue aplicando el reglamento de 2011 de la LFPDPPP, en particular los artículos 49 a 55?
3. ¿Hay que certificar MedicalOS en la NOM-024 ante la Secretaría de Salud antes de venderlo? Según fuentes
   secundarias, la tramita el titular del software y dura dos años.
4. ¿Basta con que el personal marque el consentimiento, o hace falta la firma del paciente? ¿Qué mecanismo
   electrónico sería válido?
5. ¿El aviso de privacidad debe mencionar a los proveedores de nube o que los datos se guardan fuera de México?
6. ¿Es correcto el texto del aviso de privacidad y qué deben decir los términos de servicio con las clínicas?

## Al construir un módulo nuevo con datos de pacientes

- [ ] Endpoints de lectura de detalle y de escritura con `@Audit()`.
- [ ] Borrado lógico, no físico.
- [ ] Listas devuelven solo lo necesario para identificar al paciente.
- [ ] Nada de datos clínicos en logs, mensajes de error ni `audit_logs.changes`.
- [ ] `@Roles()` revisado contra la [matriz de permisos](../arquitectura/autenticacion-y-permisos.md#matriz-de-permisos-por-endpoint).
