# 0008. Archivos en almacenamiento compatible con S3, con subida directa

- Estado: Aceptada
- Fecha: 2026-12-16

## Contexto

La ficha necesita fotografía y documentos adjuntos: estudios, consentimientos firmados, identificaciones. Son datos
personales sensibles, pesan hasta varios MB y deben conservarse al menos 5 años (NOM-004). La
[infraestructura](0005-infraestructura-de-despliegue.md) todavía no está elegida, y una de sus opciones (Vercel)
limita el cuerpo de una petición a 4.5 MB.

## Decisión

Los archivos van a un bucket **privado** por la API de S3, sin atarse a un proveedor. El navegador sube y descarga
directo, con enlaces firmados de corta duración que da la API después de revisar permisos. La API revisa el contenido
antes de registrarlo y lo copia a una ubicación que el enlace de subida no puede tocar.

En local lo da Versity S3 Gateway en Docker. En producción será Cloudflare R2, S3 u otro equivalente: cambia la
configuración, no el código.

Detalle en [archivos](../arquitectura/archivos.md).

## Alternativas consideradas

- **Guardarlos en Postgres.** Un solo respaldo y una sola transacción, pero la base crece con contenido que casi no se
  consulta y encarece cada respaldo y restauración.
- **Subirlos a través de la API o del web.** Más simple, pero choca con el límite de Vercel y ocupa memoria y conexión
  de la API en cada subida.
- **Formulario firmado (`presigned POST`).** Permite limitar el tamaño en el almacenamiento, pero R2 no lo admite. Se
  firma el tamaño exacto en el `PUT`.
- **MinIO en local.** Dejó de publicar imágenes en Docker Hub.
- **Un bucket por clínica.** Aísla más, pero obliga a crear y configurar infraestructura en cada alta. La clave lleva la
  clínica y el paciente, y solo la API la construye.

## Consecuencias

- La API no carga con el contenido y el proveedor se puede cambiar.
- Base y almacenamiento no comparten transacción. Primero se copia y luego se registra: un fallo deja, como mucho, un
  archivo que nadie puede abrir, nunca un registro sin archivo.
- Hay que respaldar el bucket aparte y configurarle CORS, ciclo de vida y cifrado.
- Un enlace firmado funciona sin sesión hasta que vence.
