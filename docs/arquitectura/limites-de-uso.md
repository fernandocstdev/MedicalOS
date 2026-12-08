# Límites de uso (rate limiting)

La API limita cuántas peticiones se pueden hacer por minuto. El objetivo principal es frenar una
sesión que se usa para descargar datos de pacientes en masa (un script con un token robado, una
pestaña con un error que llama en bucle). También evita que un solo usuario sature la API para los
demás.

Código en [`apps/api/src/rate-limit/`](../../apps/api/src/rate-limit/).

## Qué se cuenta

Ventana fija de un minuto, con contadores en Redis compartidos por todas las instancias de la API.

| Quién | Llave en Redis | Límite por defecto | Variable |
|---|---|---|---|
| Usuario con sesión, consultas (`GET`) | `rl:user:<clínica>:<usuario>:read` | 600 | `RATE_LIMIT_READ_PER_MINUTE` |
| Usuario con sesión, cambios (`POST`, `PATCH`, `PUT`, `DELETE`) | `rl:user:<clínica>:<usuario>:write` | 60 | `RATE_LIMIT_WRITE_PER_MINUTE` |
| Sin sesión (endpoints `@Public()`), por clínica | `rl:public:tenant:<slug>` | 120 | `RATE_LIMIT_PUBLIC_PER_MINUTE` |
| Sin sesión y sin clínica reconocible, por IP | `rl:public:ip:<ip>` | 120 | La misma |

`GET /health` no se cuenta (`@SkipRateLimit()`): lo consulta el balanceador.

Como referencia, abrir la agenda en vista de semana hace unas 20 consultas. 600 por minuto deja
margen de sobra para el uso normal, aun en clínicas con varios médicos.

### Por qué no por IP

El navegador nunca llama a la API: todas las peticiones salen del servidor de Next
([visión general](vision-general.md)). Para la API, todos los usuarios de todas las clínicas
llegan desde la misma IP; limitar por IP bloquearía a todos a la vez. Por eso se cuenta por
usuario y, sin sesión, por clínica.

## Orden en el request

El `RateLimitGuard` es un guard global que corre **después del `AuthGuard`** (necesita saber quién
es el usuario) y **antes del `RolesGuard`**, para que también cuenten los intentos sin permiso.
Ver [autenticación y permisos](autenticacion-y-permisos.md).

## Respuesta

Toda respuesta contada lleva:

| Header | Valor |
|---|---|
| `RateLimit-Limit` | Límite de la ventana |
| `RateLimit-Remaining` | Peticiones que quedan |
| `RateLimit-Reset` | Segundos para que se reinicie la ventana |

Al pasar el límite responde **429** con `Retry-After` (segundos) y
`{ "statusCode": 429, "code": "RATE_LIMITED", "message": "Too many requests" }`.

En el web, las acciones de los formularios muestran "Se hicieron demasiadas solicitudes seguidas.
Espera un minuto e intenta de nuevo." Si falla la carga de una página, se muestra una pantalla de
error con un botón **Reintentar**.

## Si Redis falla

La API **deja pasar** las peticiones sin limitar (_fail open_). En un consultorio es peor que la
agenda deje de funcionar que dejar de limitar unos minutos. El cliente de Redis no encola comandos
y tiene un tiempo de espera de 250 ms, así que una caída de Redis no frena la API. El error se
registra en el log como mucho una vez por minuto.

Sin `REDIS_URL` la API arranca sin límites y lo avisa en el log al iniciar. En producción
`REDIS_URL` debe estar configurada.

## Limitaciones conocidas

- **Ventana fija.** Justo en el cambio de minuto se pueden hacer hasta el doble de peticiones en
  pocos segundos. Es aceptable para el objetivo; si hace falta más precisión, cambiar a ventana
  deslizante.
- **No protege contra ataques de volumen.** Las peticiones con un token inválido se rechazan en el
  `AuthGuard` antes de contarse. La protección contra inundaciones va en el borde (CDN o
  balanceador del proveedor), que se definirá con la
  [infraestructura de despliegue](../adr/0005-infraestructura-de-despliegue.md).
- Los límites son iguales para todos los roles y planes.

## Probar en local

```sh
docker exec medicalos-redis redis-cli --scan --pattern 'rl:*'      # contadores activos
docker exec medicalos-redis redis-cli get <llave>                   # valor de un contador
docker exec medicalos-redis redis-cli set <llave> 600 PX 60000      # agotar un límite a mano
```
