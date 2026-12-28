# Deploy

Proceso de despliegue a un ambiente real (staging o producción), independiente del proveedor. La
infraestructura todavía no está elegida: las opciones están en
[ADR 0005](../adr/0005-infraestructura-de-despliegue.md). Cuando se decida, agrega aquí los comandos
concretos del proveedor.

## Qué se despliega

| Componente | Origen | Puerto | Notas |
|---|---|---|---|
| Web | `apps/web` (`next build` + `next start`) | 3000 | Debe atender `*.medicalos.mx` |
| API | `apps/api` (`nest build` + `node dist/main.js`) | `PORT` (3001) | Health check en `GET /health` |
| PostgreSQL 16 | Servicio administrado | 5432 | Respaldos automáticos y cifrado en reposo |
| Redis 7 | Servicio administrado | 6379 | Límites de uso de la API. Sin él la API no limita ([límites de uso](../arquitectura/limites-de-uso.md)) |
| Almacenamiento de archivos | Servicio administrado compatible con S3 | 443 | Bucket privado. Ver [abajo](#almacenamiento-de-archivos) |
| Migraciones | `packages/@medicalos/db` | — | Tarea de una sola corrida antes de cada release |

## Dominios

| Host | Apunta a | Para qué |
|---|---|---|
| `*.medicalos.mx` (comodín) | Web | Un subdominio por clínica: `clinicaabc.medicalos.mx` |
| `api.medicalos.mx` | API | Llamadas server-side del web y avisos de Stripe (`/webhooks/stripe`, debe alcanzarse desde internet) |

- Certificado TLS comodín para `*.medicalos.mx` (requiere validación por DNS).
- `TENANT_BASE_DOMAIN=medicalos.mx` en web y API.
- `api`, `www`, `app`, `admin`, `static`, `mail` y otros subdominios técnicos están reservados
  (`RESERVED_TENANT_SLUGS` en
  [`tenant-slug.ts`](../../packages/@medicalos/types/src/tenant-slug.ts)): el script de alta los
  rechaza y nunca se resuelven como clínica. Si agregas un subdominio de infraestructura nuevo,
  agrégalo a esa lista antes de publicarlo.

## Clerk en producción

- Instancia de **producción** de Clerk con dominio `medicalos.mx` (la sesión se comparte entre
  subdominios).
- La API acepta en el claim `azp` el subdominio de la clínica del request
  (`https://<slug>.<TENANT_BASE_DOMAIN>`) sin configurar nada por clínica. `CLERK_AUTHORIZED_PARTIES`
  solo lista orígenes extra fuera de los subdominios de clínica (default `APP_URL`, p. ej.
  `https://medicalos.mx`). Ver [autenticación](../arquitectura/autenticacion-y-permisos.md#authguard).

## Variables por componente

Ver la tabla completa en [Clínicas y migraciones](clinicas-y-migraciones.md#variables-de-entorno).

| Variable | Web | API | Migraciones |
|---|:-:|:-:|:-:|
| `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` | build y runtime | | |
| `CLERK_SECRET_KEY` | ✓ | ✓ | |
| `CLERK_AUTHORIZED_PARTIES` | | ✓ | |
| `TENANT_BASE_DOMAIN` | ✓ | ✓ | |
| `API_URL` | ✓ | | |
| `INTERNAL_API_KEY` | ✓ | ✓ | |
| `CLIENT_IP_SOURCE_HEADER` | ✓ | | |
| `APP_URL` | | ✓ | |
| `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` | | ✓ | |
| `DATABASE_URL` | | ✓ | ✓ |
| `DIRECT_URL` | | | ✓ |
| `TENANT_DATABASE_URL` | | ✓ | ✓ |
| `TENANT_DB_MAX_CLIENTS`, `TENANT_DB_CONNECTION_LIMIT` | | ✓ | |
| `REDIS_URL`, `RATE_LIMIT_*` | | ✓ | |
| `S3_*` | | ✓ | |
| `RESEND_API_KEY`, `EMAIL_FROM` | | ✓ | |

Los secretos van en el gestor del proveedor, nunca en el repo ni en la imagen. `NEXT_PUBLIC_*` se
incrustan en el build del web: cambiarlas requiere reconstruir.

## Almacenamiento de archivos

Un bucket **privado** (Cloudflare R2, S3 o equivalente), con:

- **Acceso público desactivado.** Solo se entra con los enlaces que firma la API.
- **Credenciales propias de la API**, limitadas a ese bucket: leer, escribir y borrar objetos.
- **CORS:** orígenes `https://*.medicalos.mx`, método `PUT`, encabezado `content-type`. Sin esto el navegador no puede
  subir.
- **Ciclo de vida:** borrar a 1 día lo que esté en `uploads/` (subidas que no se registraron). Nunca aplicar una regla a
  `patients/`.
- **Cifrado en reposo** y **respaldo o versiones**: Postgres no incluye los archivos en su respaldo. Si se guardan
  versiones, las fotografías borradas siguen ahí hasta que venzan: ponerles un plazo corto.

## Encabezados de seguridad

El web los envía desde [`next.config.mjs`](../../apps/web/next.config.mjs): impide mostrar el portal dentro de otra
página, adivinar tipos de archivo y enviar direcciones completas a otros sitios; en producción exige HTTPS por un año
(HSTS). Falta una política que limite de dónde se cargan los scripts (`script-src`): con Next y Clerk necesita un nonce.

## Orden de un release

1. **CI en verde** en `main`.
2. **Respaldo** (o confirmar el snapshot automático) de la base antes de migrar.
3. **Migrar `public`:** `prisma migrate deploy --schema prisma/public/schema.prisma`.
4. **Migrar `tenant_template` y todas las clínicas:**
   `prisma migrate deploy --schema prisma/tenant/schema.prisma` y luego `pnpm db:migrate:tenants`.
   Si falla, **detener el release**: ver [qué hacer](clinicas-y-migraciones.md#en-un-deploy).
5. **Desplegar la API** y esperar a que `GET /health` responda `200`.
6. **Desplegar el web.**
7. **Prueba rápida:** entrar a una clínica de prueba, abrir la lista de pacientes y una ficha.

Las migraciones corren con `DIRECT_URL` (conexión directa, sin pooler en modo transacción) porque
`prisma migrate` usa advisory locks.

Mientras se migra, la versión anterior sigue atendiendo: cada migración debe ser compatible con el
código anterior (agregar antes de quitar).

## Rollback

- **Código:** volver a desplegar la imagen o build anterior. Es seguro si la migración fue compatible
  hacia atrás.
- **Base de datos:** Prisma no genera migraciones de reversa. Si una migración dañó datos, se corrige
  con una migración nueva o restaurando el respaldo del paso 2. Restaurar implica perder lo escrito
  después, así que es el último recurso.

## Checklist del primer deploy

- [ ] Infraestructura elegida ([ADR 0005](../adr/0005-infraestructura-de-despliegue.md)).
- [ ] DNS comodín y certificado TLS.
- [ ] Instancia de producción de Clerk.
- [ ] Respaldos automáticos probados con una restauración real.
- [ ] Límite de conexiones de Postgres dimensionado
      (ver [multi-tenancy](../arquitectura/multi-tenancy.md#un-prismaclient-por-schema)).
- [ ] Bucket privado con CORS, ciclo de vida de `uploads/`, cifrado y respaldo.
- [ ] `INTERNAL_API_KEY` en web y API, y comprobar en `audit_logs` que la IP es la de la persona. Elegir en
      `CLIENT_IP_SOURCE_HEADER` un encabezado que el proveedor sobrescriba siempre: si no, se puede falsificar.
- [ ] Dominio de envío verificado en Resend (SPF y DKIM) y acuerdo de tratamiento de datos aceptado, antes de activar
      los recordatorios.
- [ ] Monitoreo del health check y alertas de errores.
- [ ] Aviso de privacidad de cada clínica completo antes de registrar pacientes reales.
