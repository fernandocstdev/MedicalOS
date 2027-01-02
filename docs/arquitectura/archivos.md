# Archivos de pacientes

Fotografía y documentos adjuntos de la ficha, y el logotipo de la clínica. El contenido vive en un almacenamiento de objetos **privado**,
compatible con S3; Postgres guarda los datos del archivo y quién lo subió. La decisión está en el
[ADR 0008](../adr/0008-almacenamiento-de-archivos.md).

## Subir

El navegador sube directo al almacenamiento: por la API y por el web no pasa el contenido.

```mermaid
sequenceDiagram
  participant N as Navegador
  participant A as API
  participant S as Almacenamiento
  N->>A: POST /patients/:id/uploads (tipo y tamaño)
  A-->>N: uploadId + enlace firmado (15 min)
  N->>S: PUT del archivo a uploads/…
  N->>A: POST /patients/:id/files (uploadId, tipo, nombre)
  A->>S: tamaño y primeros bytes
  A->>S: copia a patients/… y borra el temporal
  A-->>N: registrado
```

- El enlace solo sirve para ese archivo: el tipo y el tamaño exactos van firmados.
- Al registrar, la API reconoce el formato **por el contenido** (PDF, JPG, PNG o WebP); no confía en la extensión ni
  en el tipo declarado. Máximo 20 MB; 2 MB la fotografía.
- La copia exige que el contenido sea el mismo que se revisó, y el enlace de subida nunca apunta a la ubicación
  definitiva: no se puede cambiar un archivo después de registrado.
- Lo que se sube y no se registra queda en `uploads/` sin que nadie pueda abrirlo. Lo borra una
  [regla de ciclo de vida](../operacion/deploy.md#almacenamiento-de-archivos).

| Clave | Contenido |
|---|---|
| `uploads/<tenantId>/<patientId>/<uploadId>` | Temporal |
| `patients/<tenantId>/<patientId>/files/<fileId>` | Adjuntos |
| `patients/<tenantId>/<patientId>/photo/<uuid>` | Fotografía |
| `uploads/<tenantId>/logo/<uploadId>` | Temporal, logotipo |
| `clinics/<tenantId>/logo/<uuid>` | Logotipo |

Las claves no llevan nombres ni datos personales, y la API nunca las devuelve como dato.

## Ver

`GET /patient-files/:id/link` revisa el permiso, lo registra en la bitácora y da un enlace firmado que dura 5 minutos.
En el web se abre por `/pacientes/:id/archivos/:fileId`, que redirige a ese enlace. Se usa `<a>` y no `Link` porque la
precarga de Next quedaría en la bitácora como si alguien lo hubiera abierto.

Mientras dura, quien tenga el enlace puede abrir el archivo sin sesión: por eso es corto y no se guarda en caché.

## Quién ve qué

| Tipo | Quién lo ve |
|---|---|
| Estudio o resultado, radiografía, fotografía clínica, otro documento clínico, consentimiento firmado | Administrador, Médico y Enfermería (`MEDICAL_INFO_ROLES`) |
| Identificación, seguro o póliza, otro documento administrativo | Todos los que abren fichas (`PATIENT_RECORD_ROLES`) |

- Puede **subir** cualquier tipo quien abre fichas: Recepción escanea lo que trae el paciente, aunque después no vea
  los clínicos.
- **Quita** un archivo quien lo subió o el administrador.
- La **fotografía** la ven todos los que abren fichas, en la ficha y en la lista de pacientes. El contador no la recibe.
- Los subidos en la ficha **no** son confidenciales. Los de una consulta heredan su
  [lectura reservada](autenticacion-y-permisos.md#consultas).

## De una consulta

Los clínicos se pueden agregar desde la consulta, o ligar uno que ya estaba en la ficha. En una dental se puede indicar
la pieza, y el archivo aparece en su historia del odontograma.

- **Si la especialidad es confidencial, solo los ven sus profesionales** y quien la atendió. Al administrador, a
  Enfermería y a otros médicos no les aparecen ni en la ficha ni por enlace directo; la copia de datos (ARCO) solo
  dice cuántos son.
- Los agrega, liga o saca quien puede ver al menos una parte de la consulta. Sacarlo de una confidencial lo deja
  visible como los demás de la ficha; el portal lo advierte.
- También después de firmarla: los resultados suelen llegar luego y no cambian la nota. Todo queda en la bitácora.
- Si la consulta se cancela, sus archivos siguen en la ficha con la misma reserva, pero ya no se le agregan más.
- Los que ya estaban en la ficha antes de esta función siguen igual hasta que alguien los ligue.
- La **versión firmada de un consentimiento** se liga desde el documento, subiéndola o eligiendo una que ya estaba en la
  ficha. No se puede sacar de la consulta; si se quita, el consentimiento vuelve a quedar pendiente de firma.
- Un **resultado** se liga igual desde su orden de estudios, diciendo qué estudios trae. Puede estar en otra consulta del
  mismo apartado. Si se quita o se desliga, esos estudios vuelven a quedar pendientes.

## Quitar

- **Adjuntos:** se marca `removed_at` y el archivo se conserva, porque es parte del expediente (NOM-004). Solo el
  administrador puede abrirlo, desde "Datos del paciente".
- **Fotografía:** identifica, no es parte del expediente; al cambiarla o quitarla se borra.
- Al dar de baja a un paciente sus archivos quedan bloqueados como el resto de la ficha.

El portal recorta la fotografía a 512 × 512 px y la convierte a JPG antes de subirla, lo que también elimina los datos
ocultos de la imagen, como la ubicación.

Al registrar a un paciente la fotografía es opcional. Se sube después de crear la ficha, porque el enlace necesita al
paciente; si falla, el registro se conserva y se avisa para agregarla desde la ficha.

## Logotipo de la clínica

Lo sube el administrador en Configuración → Documentos, con los mismos pasos. Sale en recetas, órdenes y constancias.

- El portal le quita los márgenes blancos o transparentes, lo reduce a 900 × 450 px como máximo y lo guarda en PNG.
  Rechaza el que no se distinguiría sobre papel blanco.
- Cada documento guarda la ubicación del logotipo con que se emitió. **Cambiarlo o quitarlo no borra el anterior:** los
  documentos ya emitidos se siguen imprimiendo igual.
- Sin las variables `S3_*` los documentos se imprimen sin logotipo.

## Código

| Pieza | Dónde |
|---|---|
| Enlaces, copia y borrado | [`storage.service.ts`](../../apps/api/src/storage/storage.service.ts) |
| Revisión de lo subido | [`accept-upload.ts`](../../apps/api/src/storage/accept-upload.ts) |
| Formatos | [`file-type.ts`](../../apps/api/src/storage/file-type.ts) |
| Reglas de adjuntos y fotografía | [`patient-files.ts`](../../apps/api/src/patients/patient-files.ts) |
| Tipos, límites y permisos por categoría | [`files.ts`](../../packages/@medicalos/types/src/files.ts) |
| Logotipo | [`clinic.service.ts`](../../apps/api/src/clinic/clinic.service.ts), [`logo-field.tsx`](<../../apps/web/app/(clinica)/configuracion/(clinica-admin)/documentos/logo-field.tsx>) |
| Pantallas | [`patient-files.tsx`](../../apps/web/components/patient-files.tsx), [`encounter-files-card.tsx`](<../../apps/web/app/(clinica)/consultas/[id]/encounter-files-card.tsx>), [`patient-photo.tsx`](<../../apps/web/app/(clinica)/pacientes/[id]/patient-photo.tsx>) |

Sin las variables `S3_*` la API arranca y avisa en el log; subir o abrir archivos responde 503 `STORAGE_DISABLED`.

## Lo que no hace

- No analiza virus. Solo se aceptan PDF e imágenes, y se sirven desde otro dominio que el del portal.
- No acepta Word, Excel ni HEIC (fotos de iPhone sin convertir).
- No muestra radiografías DICOM ni miniaturas de las fotografías.
