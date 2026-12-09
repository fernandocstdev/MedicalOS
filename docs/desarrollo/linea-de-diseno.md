# Línea de diseño

El estándar visual de todas las pantallas de MedicalOS. Antes de maquetar una vista nueva o de
retocar una existente, revisa esta guía. Si algo no cabe en ella, se decide y se agrega aquí, no en
el componente.

**En una frase:** minimalista, claro y tranquilo. Grises neutros sin tinte: la barra lateral y la barra
superior van directo sobre un fondo gris muy claro, el contenido vive en un panel casi blanco y encima van
tarjetas blancas con bordes finos. Mucho aire, esquinas generosas y color solo donde comunica algo.

## Principios

1. **El contenido manda.** Cada pantalla responde una pregunta (¿quién sigue?, ¿qué falta cobrar?).
   Lo que no ayuda a responderla se quita o se va a un segundo nivel.
2. **Color con intención.** La base es neutra (blancos y grises sin tinte, texto casi negro). El azul de marca
   marca la acción principal, el elemento activo y el foco. Los colores de estado se usan solo para estados.
3. **Una acción principal por vista.** Un solo botón primario (azul sólido). El resto son secundarios,
   de contorno o fantasma.
4. **Jerarquía por tamaño y peso, no por cajas.** Antes de envolver algo en otra tarjeta, prueba con
   espacio, un título o texto atenuado.
5. **Consistencia antes que novedad.** Si un patrón ya existe (chip, tarjeta de métrica, fila de tabla),
   se reutiliza tal cual.

## Base: tokens

Todo color, radio y tipografía sale de los tokens de [`apps/web/app/globals.css`](../../apps/web/app/globals.css).
Nunca escribas un hex en un componente: usa la clase de Tailwind del token (`bg-card`, `text-muted-foreground`,
`bg-success-soft`...). Así el modo oscuro funciona solo.

### Paleta

| Token | Claro | Uso |
| --- | --- | --- |
| `background` | `#F4F4F5` | Fondo de la app: debajo de la barra lateral y la barra superior |
| `panel` | `#FAFAFA` | Panel grande que contiene la página (título, acciones y tarjetas) |
| `card` | `#FFFFFF` | Tarjetas, tablas, inputs, diálogos |
| `sidebar-accent` | `#E9E9EC` | Ítem activo de la barra lateral, pestaña seleccionada sobre gris |
| `foreground` | `#050505` | Texto principal |
| `muted-foreground` | `#5E6169` | Texto secundario, etiquetas, metadatos |
| `subtle-foreground` | `#6B6E76` | Texto de menor jerarquía: niveles previos de la ruta de navegación |
| `muted` | `#F4F4F5` | Fondo de hover, pistas de progreso, zonas hundidas (vista previa, pista de un selector) |
| `border` | `#E8E8EB` | Bordes de tarjetas, divisores, tablas |
| `primary` | `#0040A8` | Botón principal, enlace, elemento activo, foco |
| `secondary` / `accent` | `#D9E8FF` + texto `#072971` | Chips suaves, selección, resaltes |

### Colores de estado

Cada estado tiene un color de texto/ícono (`success`) y un fondo suave (`success-soft`). Siempre van
juntos: **texto de estado sobre su fondo suave**, nunca texto de estado sobre blanco para un chip.

| Estado | Token | Claro (texto / fondo) | Se usa para |
| --- | --- | --- | --- |
| Neutro | `muted-foreground` / `muted` | `#5E6169` / `#F4F4F5` | Borrador, pendiente, sin iniciar |
| Información | `info` / `info-soft` | `#0040A8` / `#D9E8FF` | Programada, en consulta, en revisión |
| Aviso | `warning` / `warning-soft` | `#8A4B00` / `#FDF0DC` | En sala de espera, por vencer, pago parcial |
| Éxito | `success` / `success-soft` | `#17663F` / `#E3F4EA` | Confirmada, completada, pagado |
| Peligro | `destructive` / `destructive-soft` | `#B42318` / `#FDE8E6` | Cancelada, no asistió, vencido, alergias |

Todas las combinaciones cumplen contraste WCAG AA (≥ 4.5:1) en claro y oscuro. El estado **nunca** se
comunica solo con color: siempre lleva ícono y texto.

#### Estados de cita (referencia)

| Estado | Color | Ícono (lucide) |
| --- | --- | --- |
| Programada | Neutro | `CircleDashed` |
| Confirmada | Información | `CircleCheck` |
| En espera | Aviso | `Clock` |
| En consulta | Información | `CircleDot` |
| Completada | Éxito | `CircleCheckBig` |
| Cancelada / No asistió | Peligro | `CircleX` |

### Tipografía

Fuente única: **Manrope**. Pesos: 400 (texto), 500 (énfasis, etiquetas), 600 (títulos, cifras).
No se usa 700+.

| Rol | Clases | Ejemplo |
| --- | --- | --- |
| Saludo / título de página | `text-2xl font-semibold tracking-tight` | "Buenos días, Ana" |
| Título de sección | `text-base font-semibold` | "Citas de hoy" |
| Título de tarjeta | `text-sm font-semibold` | "Pacientes atendidos" |
| Cifra destacada | `text-2xl font-semibold tabular-nums` | "14", "21 / 25" |
| Texto | `text-sm` | Contenido general |
| Etiqueta / metadato | `text-xs text-muted-foreground` | "Días restantes", "10:00 – 10:40" |
| Rótulo de grupo | `text-xs font-medium uppercase tracking-wide text-muted-foreground` | "PACIENTES", "ACTIVIDAD RECIENTE" |

- Las cifras van grandes y su unidad o contexto pequeño y atenuado al lado ("**14** febrero").
- Números en tablas y horas con `tabular-nums` para que se alineen.
- Rótulos de grupo (barra lateral, "ACTIVIDAD RECIENTE") en `text-xs font-medium uppercase tracking-wide
  text-muted-foreground`. Fuera de eso, sin MAYÚSCULAS sostenidas.
- Sin emojis en la interfaz.

### Forma y profundidad

Los radios salen de `--radius` (0.75 rem): `rounded-lg` = 12 px, `rounded-xl` ≈ 17 px.

| Elemento | Radio | Clase |
| --- | --- | --- |
| Panel de contenido | 24 px | `rounded-3xl` |
| Tarjetas, diálogos | ≈ 17 px | `rounded-xl` |
| Inputs, selects, bloques de la agenda | 12 px | `rounded-lg` |
| Botones, chips, filtros, píldoras de navegación | completo | `rounded-full` |
| Avatares, puntos de estado | círculo | `rounded-full` |

- **Tres capas.** 1) Fondo `bg-background` con la barra lateral y la barra superior encima, sin bordes.
  2) Panel `bg-panel rounded-3xl` con `border` y `shadow-xs`. 3) Tarjetas `bg-card rounded-xl border`.
  Las zonas "hundidas" dentro de una tarjeta (vista previa de un documento, pista de un selector) van en `bg-muted`.
- **Bordes antes que sombras.** Las superficies se separan con `border` de 1 px; a lo más `shadow-xs`.
  Sombra (`shadow-sm` o mayor) solo para lo que flota: menús, popovers, toasts y diálogos.
- Barras de progreso: 6 px de alto, `rounded-full`, pista en `muted`.

### Espaciado

Retícula de 4 px. Valores habituales:

- Padding de página: `p-4` en móvil, `p-6` en escritorio.
- Padding interno de tarjeta: `p-5` (`p-4` en tarjetas compactas).
- Separación entre tarjetas y secciones: `gap-4`; entre secciones de página: `gap-8`.
- Separación entre título de sección y su contenido: `mb-3`.

### Íconos

[lucide-react](https://lucide.dev), trazo fino (`strokeWidth={1.75}`), tamaño 16 px en texto y botones,
20 px en la barra lateral. Un ícono acompaña, no decora: si no ayuda a reconocer algo más rápido, no va.

## Estructura de pantalla

```
 Logo           Inicio › Agenda › Hoy                  [ Buscar…      ] (avisos)
                ╭──────────────────────────────────────────────────────────────╮
 CLÍNICA        │ Título de la página                    (Acción)  (Acción)    │
 ▣ Inicio       │ Descripción · metadato · metadato                            │
 ▢ Agenda       │                                                              │
 ▢ Pacientes    │ ┌──────────────────────────────────┐ ┌─────────────────────┐ │
 ───────        │ │ Tarjeta principal                │ │ Tarjeta lateral     │ │
 ATENCIÓN       │ │ (tabla, agenda, vista previa)    │ │ (formulario, acción │ │
 ▢ Consultas    │ │                                  │ │  rápida, actividad) │ │
 ▢ Recetas      │ │                                  │ │                     │ │
 ───────        │ └──────────────────────────────────┘ └─────────────────────┘ │
 AJUSTES        ╰──────────────────────────────────────────────────────────────╯
 ▢ Configuración
```

- **Barra lateral** directo sobre `background`, sin borde. Grupos con rótulo en mayúsculas (CLÍNICA, ATENCIÓN,
  ADMINISTRACIÓN, AJUSTES) separados por un divisor fino. Ítem: ícono + texto `text-sm`. Ítem activo:
  `bg-sidebar-accent rounded-lg font-medium`; hover: `bg-sidebar-accent/60`. Contadores como píldora pequeña
  `bg-primary text-primary-foreground` a la derecha del ítem.
- Junto al logo, un botón (`PanelLeft`) cierra la barra a solo íconos y la vuelve a abrir. La elección se guarda en
  la cookie `sidebar` para que no parpadee al recargar.
- **Escritorio (≥ 1024 px):** barra lateral expandida (≈ 240 px) o cerrada (≈ 76 px), según el usuario. **Tablet (768–1023 px):** solo íconos
  (≈ 72 px) con tooltip. **Móvil:** se oculta y se abre como panel desde un botón de menú.
- **Barra superior** sobre `background`, fuera del panel: ruta de navegación a la izquierda, empezando con el
  ícono de la sección; los niveles previos en `subtle-foreground` (enlazan y se oscurecen al pasar el cursor) y la
  página actual en `text-foreground/80 font-medium`. En móvil solo se ve la página actual.
  A la derecha, cuando existan: buscador en píldora blanca con borde y botón de avisos.
- **Encabezado de página** dentro del panel: título `text-2xl font-semibold`, debajo una línea de metadatos
  separados por " · " en `text-muted-foreground`, y a la derecha las acciones como botones de contorno con ícono.
- **Cuerpo:** casi siempre una tarjeta principal ancha y, si hace falta, una tarjeta lateral de ≈ 360 px para la
  acción relacionada (formulario corto, compartir, actividad). En pantallas angostas la lateral baja.
- El contenido no se estira sin límite: ancho máximo `max-w-7xl`; formularios `max-w-2xl`.

## Componentes

### Botones

| Variante | Aspecto | Cuándo |
| --- | --- | --- |
| Primario | Azul sólido, texto blanco | La acción principal de la vista (una sola) |
| Oscuro | `bg-foreground text-background` | Acción final de una tarjeta lateral o flujo ("Enviar", "Agendar") cuando el azul ya marca otra cosa |
| Secundario | `bg-secondary text-secondary-foreground` | Acciones de apoyo |
| Contorno | Borde, fondo blanco | Acciones neutras ("Cancelar", "Exportar") |
| Fantasma | Sin fondo | Acciones de ícono, acciones en filas de tabla |
| Peligro | Fondo `destructive-soft`, texto `destructive` | Eliminar, cancelar cita |

Todos en píldora (`rounded-full`), alto 36 px (`h-9`) por defecto, 32 px en tablas y barras densas.

### Chips y filtros

- **Chip de estado:** píldora `bg-{estado}-soft text-{estado}`, ícono de 14 px + texto `text-xs font-medium`.
- **Chip de metadato:** píldora con borde, ícono atenuado + texto (`Calendar` + "10–12 marzo", `Clock` + "12:00 – 13:00").
  La hora o el dato clave puede ir en versión `info-soft`.
- **Filtros** (Todos / Medicina general / Pediatría...): píldoras sin borde sobre `muted`;
  la seleccionada en `bg-foreground text-background` con ícono de check.
- **Selector segmentado** (Hoy / Semana, Página 1 / Página 2): pista `bg-muted rounded-full p-1`; la opción
  activa en `bg-card shadow-xs font-medium`, las demás en `text-muted-foreground`.
- **Contador:** píldora `bg-primary text-primary-foreground text-xs` ("12", "1.2k").

### Tarjetas

- **Tarjeta de métrica:** título con ícono pequeño a la izquierda y enlace de acción atenuado a la derecha
  ("Ver todo"); abajo etiqueta + cifra alineadas a los extremos y una barra de progreso opcional.
- **Tarjeta de acceso rápido:** fondo `*-soft` tenue, ícono en círculo blanco, cifra + etiqueta, flecha `ChevronRight`
  a la derecha. Toda la tarjeta es el enlace.
- **Tarjeta de evento** (próxima cita, estudio pendiente): título con punto de color, chip a la derecha, fecha
  grande ("**19** diciembre"), etiqueta + valor y barra de progreso.

### Agenda

- Columnas por día con encabezado corto ("2 · Mar"); el día actual con encabezado `bg-foreground text-background`.
- Bloques de cita `rounded-lg` con fondo suave según tipo o especialidad, título `text-sm font-medium` y hora
  `text-xs text-muted-foreground`; chip de estado dentro si aplica.
- Línea de "ahora" de 1 px en `foreground` con la hora en una píldora oscura.
- Mini-calendario: días como círculos de 36 px; días con citas en `muted`, punto de color debajo; días fuera
  del mes en `muted-foreground/50`.

### Tablas y listas

- Dentro de una tarjeta, sin bordes verticales ni rayado zebra. Divisor horizontal fino entre filas.
- Encabezado `text-xs font-medium text-muted-foreground`. Filas de 48–56 px; hover `bg-muted/50`.
- Primera columna con avatar o ícono + nombre en `font-medium` y dato secundario debajo atenuado.
- Acciones de fila como botones fantasma de ícono, alineadas a la derecha.

### Formularios

- Etiqueta arriba (`text-sm font-medium`), ayuda o error debajo (`text-xs`).
- Inputs de 40 px, `rounded-lg`, fondo `card`, borde `input`; foco con anillo `ring`.
- Agrupar campos en secciones con título, en una tarjeta; dos columnas en escritorio, una en móvil.
- Botones al final, alineados a la derecha: primario a la derecha, "Cancelar" (contorno) a su izquierda.
- **Tarjetas de opción** (elegir entre pocas opciones con descripción, p. ej. tipo de consulta): tarjetas
  `rounded-xl border` con ícono, título y detalle; la elegida con borde `primary`, fondo `info-soft` tenue y radio
  marcado a la derecha.
- **Etiquetas de destinatario / selección múltiple:** píldoras con borde y `X` para quitar, dentro del input.

### Actividad e historial

- Rótulo de grupo en mayúsculas ("ACTIVIDAD RECIENTE").
- Cada entrada: ícono en cuadro suave de 32 px (`rounded-lg bg-{estado}-soft`), texto `text-sm` y fecha
  `text-xs text-muted-foreground` debajo. Sin líneas de tiempo decorativas.

### Estados vacíos, carga y errores

- **Vacío:** ícono en círculo `muted`, una línea que explica qué va aquí y el botón para crear el primero.
- **Carga:** esqueletos (`bg-muted animate-pulse`) con la forma del contenido, no spinners de pantalla completa.
- **Error:** `Alert` con mensaje claro y qué hacer; nunca códigos técnicos.

## Modo oscuro

Cada persona elige en **Configuración > Apariencia**: Sistema (por omisión), Claro u Oscuro. Se guarda
en este navegador con la cookie `theme` ([`lib/theme.ts`](../../apps/web/lib/theme.ts)) y el layout
raíz pone `class="light"` o `"dark"` en `<html>`; sin clase se sigue la preferencia del sistema. El
variante `dark:` y los tokens oscuros (`@variant dark` en `globals.css`) cubren los tres casos.

Ya está resuelto en los tokens: si un componente solo usa tokens, no necesita nada más. Revisa cada
pantalla nueva en ambos modos.

## Lista de verificación para una vista nueva

- [ ] Usa el marco de la app (barra lateral + barra superior) y `PageHeader`.
- [ ] Un solo botón primario.
- [ ] Solo tokens; ningún hex ni `text-gray-*` / `bg-blue-*` de Tailwind.
- [ ] Radios: tarjetas `rounded-xl`, inputs `rounded-lg`, botones y chips `rounded-full`.
- [ ] Estados con ícono + texto + color de estado.
- [ ] Se ve bien en 375 px, 768 px y 1280 px, en claro y oscuro.
- [ ] Tiene estado vacío, de carga y de error.
