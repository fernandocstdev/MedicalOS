# Clínicas y migraciones

## Dar de alta una clínica

Lo normal es que la clínica se registre sola desde el portal raíz
([registro de clínicas](../arquitectura/registro-de-clinicas.md)). El script de abajo queda para
altas manuales (por ejemplo, migrar una clínica con datos o recuperar un alta que falló).

Cada clínica es una organización de Clerk. Primero, en el dashboard de Clerk:

1. Crea la organización (anota su id, `org_…`).
2. Crea o invita al usuario administrador y agrégalo a la organización (anota su id, `user_…`).

Luego:

```sh
pnpm db:tenant:provision --slug clinicaabc --name "Clínica ABC" --org org_xxx \
  --admin-clerk-id user_xxx --admin-email admin@clinicaabc.mx \
  --admin-first-name Ana --admin-last-name Pérez
```

El script ([`provision-tenant.ts`](../../packages/@medicalos/db/scripts/provision-tenant.ts)):

1. Valida el slug (formato y que no sea reservado, como `api` o `www`) y deriva el schema
   (`tenant_clinicaabc`).
2. `CREATE SCHEMA IF NOT EXISTS`.
3. Aplica las migraciones del dominio a ese schema.
4. Crea o actualiza la fila en `public.tenants` (estado inicial `TRIALING`, plan `STARTER`).
5. Crea o actualiza el usuario con rol `CLINIC_ADMIN`.

Es idempotente: correrlo otra vez con el mismo slug actualiza nombre, organización y reactiva al
admin sin duplicar nada.

## Extender la prueba o activar una clínica

```sh
pnpm db:tenant:plan                                  # todas, con su plan y hasta cuándo pueden trabajar
pnpm db:tenant:plan --slug clinicaabc --extend 14    # suma 14 días de prueba (desde hoy si ya venció)
pnpm db:tenant:plan --slug clinicaabc --paid month   # registra un pago: activa y suma un mes (year: un año)
pnpm db:tenant:plan --slug clinicaabc --until 2027-03-31   # corrige a mano hasta qué día está pagada
pnpm db:tenant:plan --slug clinicaabc --activate     # la activa sin fecha de vencimiento
pnpm db:tenant:plan --slug clinicaabc --plan CLINICA # cambia el plan; se combina con los anteriores
```

Es para clínicas que no pagan en línea: el comando rechaza a las que pagan con Stripe, cuyo estado llega de allá.
Activarla o registrar un pago también reactiva una clínica suspendida o cancelada.

`--paid` suma cada vez que se corre: si se repite por error, se corrige con `--until`. No guarda el monto ni el
comprobante. Qué pasa al vencer: [pagos por fuera](../arquitectura/suscripcion-y-cobro.md#pagos-por-fuera) y
[prueba gratis](../arquitectura/registro-de-clinicas.md#prueba-gratis).

Para suspender una clínica hay que editar `public.tenants` directamente. No hay
panel de administración de plataforma. `pnpm db:studio` abre el schema de tenant; para `public`:

```sh
cd packages/@medicalos/db && pnpm exec dotenv -e ../../../.env -- prisma studio --schema prisma/public/schema.prisma
```

La API guarda en caché cada clínica 30 s, así que una suspensión tarda hasta eso en aplicarse.

## Migraciones

| Comando | Alcance | Cuándo |
|---|---|---|
| `pnpm db:migrate` | `public` y `tenant_template` (`prisma migrate dev`) | En desarrollo, al cambiar un `schema.prisma` |
| `pnpm db:migrate:tenants` | Cada schema de `public.tenants` (`prisma migrate deploy`) | En local tras `db:migrate`, y en cada deploy |
| `pnpm db:migrate:tenants --dry-run` | — | Para ver qué schemas se migrarían |

[`migrate-tenants.ts`](../../packages/@medicalos/db/scripts/migrate-tenants.ts):

- Migra las clínicas **una por una**, en orden de alta. `prisma migrate deploy` toma un advisory
  lock único para toda la base, así que en paralelo no ganaría tiempo.
- **Se detiene al primer error** y sale con código 1, indicando cuántas quedaron sin intentar.
- Omite clínicas cuyo schema ya no existe, para no recrearlo vacío.

### En un deploy

Orden: migrar `public` → migrar todas las clínicas → poner en tráfico el código nuevo. Como el
código viejo sigue atendiendo mientras se migra, cada migración debe ser compatible con la versión
anterior (agregar antes de quitar; nada de renombrar columnas en un solo paso).

Si `migrate-tenants` falla a media corrida, hay clínicas en versiones distintas. Corrige la
migración o los datos de la clínica que falló y vuelve a correr el comando: las ya migradas no
tienen nada pendiente y se saltan rápido.

El orden completo de un release está en [Deploy](deploy.md).

## Variables de entorno

| Variable | Usada por | Notas |
|---|---|---|
| `DATABASE_URL` | db, api | Schema `public` |
| `DIRECT_URL` | db | Conexión directa para migraciones (sin pooler) |
| `TENANT_DATABASE_URL` | db, api | Base para las URLs de cada clínica; en local apunta a `tenant_template` |
| `TENANT_DB_MAX_CLIENTS` | api | Clientes de clínicas abiertos a la vez. Default 12 |
| `TENANT_DB_CONNECTION_LIMIT` | api | Conexiones del pool de cada clínica. Default 3 |
| `CLERK_SECRET_KEY` | api, web | Obligatoria: la API no arranca sin ella |
| `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` | web | |
| `CLERK_AUTHORIZED_PARTIES` | api | Orígenes exactos aceptados en el claim `azp`, separados por coma, además del subdominio de la clínica del request. Default: `APP_URL` |
| `TENANT_BASE_DOMAIN` | api, web | Dominio raíz para el subdominio de la clínica (`localhost`, `medicalos.mx`) |
| `APP_URL` | api, web | Origen permitido por CORS y portal raíz; los enlaces a cada clínica se arman con su subdominio |
| `SIGNUP_ACCESS_CODE` | api | Si se define, registrar una clínica pide este código (piloto). Vacía = registro abierto |
| `INTERNAL_API_KEY` | api, web | Clave compartida, la misma en ambos (texto largo al azar). Con ella la bitácora guarda la IP de la persona; sin ella, la del servidor web (la API avisa en el log). En producción es obligatoria |
| `CLIENT_IP_SOURCE_HEADER` | web | Encabezado con la IP real que pone el proxy del proveedor, p. ej. `cf-connecting-ip`. Vacía = último valor de `x-forwarded-for` |
| `SUPPORT_EMAIL` | web | Correo de soporte. Se muestra en Soporte y, mientras no esté configurado Stripe, en Configuración → Plan para contratar. Vacía = no se muestra el enlace |
| `API_URL` | web | URL de la API para las llamadas server-side |
| `PORT` | api | Default 3001 |
| `REDIS_URL` | api | Redis para los límites de uso. Sin ella la API arranca sin límites (avisa en el log); en producción es obligatoria |
| `RATE_LIMIT_READ_PER_MINUTE` | api | Consultas por usuario por minuto. Default 600 |
| `RATE_LIMIT_WRITE_PER_MINUTE` | api | Cambios por usuario por minuto. Default 60 |
| `RATE_LIMIT_PUBLIC_PER_MINUTE` | api | Peticiones sin sesión por clínica por minuto. Default 120 |
| `S3_ENDPOINT`, `S3_REGION`, `S3_BUCKET`, `S3_ACCESS_KEY`, `S3_SECRET_KEY` | api | Almacenamiento de [archivos](../arquitectura/archivos.md). El navegador usa `S3_ENDPOINT` directo: debe ser público. Van todas o ninguna; sin ellas la API arranca con los archivos desactivados (avisa en el log). `S3_REGION` es opcional, default `auto` |
| `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` | api | [Cobro de la suscripción](../arquitectura/suscripcion-y-cobro.md). Van las dos o ninguna; sin ellas los planes se activan a mano |
| `RESEND_API_KEY`, `EMAIL_FROM` | api | [Recordatorios de citas](../arquitectura/recordatorios.md) por correo. `EMAIL_FROM` es solo la dirección, de un dominio verificado en Resend. Van las dos o ninguna; sin ellas no se envían (avisa en el log) |
| `TWILIO_*` | — | Reservadas para WhatsApp y SMS |

Las variables que afectan el build están en `globalEnv` de [`turbo.json`](../../turbo.json); si
agregas una que cambie la salida del build, agrégala ahí para que la caché de Turbo la considere.
