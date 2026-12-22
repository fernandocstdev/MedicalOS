# Suscripción y cobro

Cada clínica paga su plan con Stripe desde Configuración → Plan (solo Administrador). Las tarjetas se escriben en las
páginas de Stripe: nunca pasan por MedicalOS. Código en
[`apps/api/src/subscription`](../../apps/api/src/subscription). Precios y límites:
[planes](../producto/alcance-y-estado.md#planes-de-suscripción).

## Contratar y cambiar

1. La API comprueba que el plan alcance para los médicos y sucursales en uso (409 `PLAN_TOO_SMALL`).
2. **Sin suscripción:** abre la página de pago (Checkout). Los días de prueba que faltan se conservan: el primer cobro es
   al terminar la prueba. El último día, o ya vencida, se cobra al momento. Cierra las páginas de pago que hubieran
   quedado abiertas, para que nadie pague dos veces.
3. **Con suscripción:** abre la página de Stripe que confirma ese cambio y su diferencia. Al subir se cobra la diferencia
   en ese momento; al bajar queda como saldo a favor. Los días de prueba tampoco se pierden.
4. Forma de pago, recibos y cancelación están en el portal de Stripe. Al cancelar se sigue trabajando hasta el final del
   periodo pagado.

El portal general no deja cambiar de plan a propósito: ahí no se podría revisar que el plan alcance.

## Estado de la clínica

Stripe es la fuente de verdad. Ante cualquier aviso de suscripción, la API consulta el estado actual en Stripe y lo copia
a `public.tenants`; no le cree al contenido del aviso, así que no importa si llegan repetidos o en desorden. Abrir
Configuración → Plan hace la misma copia, por si un aviso se perdió.

| En Stripe | `tenants.status` | La clínica |
|---|---|---|
| `trialing`, `active` | `ACTIVE` | Trabaja normal |
| `past_due` | `PAST_DUE` | Trabaja normal; el administrador ve el aviso en todas las pantallas |
| `unpaid`, `paused`, `canceled` | `CANCELLED` | [Solo lectura](registro-de-clinicas.md#prueba-gratis) |
| `incomplete` | Sin cambio | El primer pago no se completó |

`SUSPENDED` se pone a mano y pagar no lo quita. Una clínica activada
[con el comando](../operacion/clinicas-y-migraciones.md#extender-la-prueba-o-activar-una-clínica) no tiene suscripción y
estos avisos no la tocan.

## Pagos por fuera

Una clínica que paga por transferencia o en efectivo se registra
[con un comando](../operacion/clinicas-y-migraciones.md#extender-la-prueba-o-activar-una-clínica), que guarda en
`tenants.paid_until` el último día pagado. Igual que la prueba, el vencimiento se calcula en cada request
([`subscription.ts`](../../packages/@medicalos/types/src/subscription.ts)); no hay ninguna tarea programada.

| Momento | La clínica |
|---|---|
| Hasta el día pagado, a medianoche de la clínica | Trabaja normal. En los últimos 5 días, el administrador ve el aviso para renovar |
| Los 5 días siguientes (`PAYMENT_GRACE_DAYS`) | Trabaja normal; el aviso dice que el pago venció y hasta cuándo puede renovar |
| Después | [Solo lectura](registro-de-clinicas.md#prueba-gratis), con el código `SUBSCRIPTION_ENDED` |

El siguiente pago continúa desde la fecha anterior, también en los días de tolerancia, o desde el final de la prueba si
aún no termina. Si la clínica ya estaba en solo lectura, cuenta desde el día del pago.

Sin fecha (`--activate`), no vence. Si después contrata en línea, los días que ya pagó se respetan como días sin cobro y
la fecha se borra: desde ahí manda Stripe.

## Puesta en marcha

Primero todo en modo de prueba; después se repite con las llaves reales.

1. Crear la cuenta de Stripe (México, MXN) y poner `STRIPE_SECRET_KEY` en `.env`.
2. `pnpm stripe:setup` crea los productos, los precios y las dos configuraciones del portal. Se puede repetir. Con la
   llave real pide `--live`.
3. En Developers → Webhooks, agregar `https://api.<dominio>/webhooks/stripe` con los eventos
   `customer.subscription.created`, `.updated` y `.deleted`, y copiar su firma a `STRIPE_WEBHOOK_SECRET`. En local, con
   la CLI de Stripe: `stripe listen --forward-to localhost:3001/webhooks/stripe`, que imprime la firma.
4. En Billing → Subscriptions and emails, elegir **cancelar la suscripción** cuando se agoten los reintentos de cobro. Con
   "dejarla vencida" una clínica que no paga seguiría trabajando sin límite. Ahí mismo se activan los correos de recibos y
   de pago fallido.
5. En Settings → Branding, poner el nombre y el logo que verán las clínicas al pagar.

Para probar: tarjeta `4242 4242 4242 4242`, y `4000 0000 0000 0341` para un cobro que falla después de contratar.

**Cambiar un precio:** editar `PLAN_PRICES`, correr `pnpm stripe:setup` y publicar. Quien ya paga conserva su precio.

**Descuentos:** crear un cupón y su código en Product catalog → Coupons; la página de pago ya acepta códigos.

## Pendiente

- Factura CFDI: Stripe solo emite recibos. Por ahora se factura por fuera; el portal ya deja capturar el RFC.
- Correos propios de bienvenida y de fin de prueba.
