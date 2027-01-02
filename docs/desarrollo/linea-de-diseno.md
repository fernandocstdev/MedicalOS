# Sistema de diseño

**Versión 2.11** · La norma visual y de experiencia de todas las pantallas de Medical OS: blanco y negro,
limpia y funcional. Se revisa antes de crear o cambiar cualquier vista.

Si el código y este documento difieren, manda este documento.

## 1. Filosofía

La interfaz es minimalista, elegante y muy intuitiva. Toma principios (no pantallas) de Vercel, Notion y
Apple: simplicidad, jerarquía clara, buen uso del espacio, tipografía limpia y
componentes discretos.

1. **Minimalismo:** sin elementos visuales innecesarios.
2. **Claridad:** cada elemento tiene un propósito.
3. **Neutralidad:** blanco, negro y grises; el azul de la marca, solo en detalles mínimos, y color en los estados.
4. **Consistencia:** todos los módulos comparten el mismo lenguaje visual.
5. **Usabilidad:** las acciones importantes se encuentran rápido.
6. **Elegancia:** espacio, tipografía y proporción.
7. **Funcionalidad:** el diseño facilita el trabajo diario del personal de salud.

> **Regla principal:** no debe sentirse como un software médico tradicional, saturado de colores, bordes y
> tarjetas, sino como un producto SaaS moderno, limpio y profesional.

## 2. Color

Blanco, negro y grises. Lo importante se distingue por contraste, peso y espacio, no por color.

### 2.1 Paleta oficial

Los tokens viven en [`globals.css`](../../apps/web/app/globals.css). En los componentes se usa la clase del
token (`bg-card`, `text-muted-foreground`), nunca un hex.

| Token | Claro | Oscuro | Uso |
| --- | --- | --- | --- |
| `background` / `sidebar` | `#F0F0F2` | `#0B0B0C` | Fondo general y barra lateral |
| `panel` / `card` | `#FFFFFF` | `#161618` | Panel de la página, tarjetas, campos |
| `popover` | `#FFFFFF` | `#1F1F22` | Lo que flota: menús, diálogos, panel lateral |
| `foreground` / `primary` | `#0A0A0A` | `#F2F2F3` | Texto principal; botón principal y lo elegido |
| `muted-foreground` | `#636363` | `#A1A1A6` | Texto secundario, etiquetas, metadatos |
| `subtle-foreground` | `#6B6B6B` | `#98989E` | Niveles anteriores de la ruta de navegación |
| `muted` | `#F4F4F5` | `#212124` | Hover, controles sin borde, zonas hundidas |
| `secondary` / `accent` | `#EEEEF0` | `#2A2A2D` | Filtros activos, pestaña elegida (los dos son el mismo valor) |
| `sidebar-accent` | `#E6E6E9` | `#242427` | Buscador y hover de la barra lateral |
| `border` | `#E8E8EA` | `#28282B` | Tarjetas, divisores, separadores de tablas |
| `input` | `#D4D4D8` | `#38383C` | Borde de campos y de botones secundarios |
| `brand` / `ring` | `#0040A8` | `#7AA7FF` | Lo que pasa ahora y el foco ([regla](#23-uso-del-azul)) |
| `destructive` / `destructive-soft` | `#B42318` / `#FDE8E6` | `#FF8A80` / `#341514` | Errores, borrar y plazos legales vencidos |

**Color del logo:** uno solo, `--logo`: negro total en modo claro y blanco total en modo oscuro, símbolo y nombre. No lleva
el azul de la interfaz ni degradados.

### 2.2 Jerarquía de superficies

1. `background`: fondo de la aplicación y barra lateral.
2. `panel`: superficie de cada página, con la sombra más tenue (`shadow-panel`).
3. `card`: tarjetas; mismo blanco que el panel, separadas por su borde.
4. `muted`: interacción, hover y controles sin borde.

No se inventan otros blancos o grises ni se agregan sombras para separar niveles.

### 2.3 Uso del azul

`brand` dice "esto está pasando ahora". La única excepción es la gráfica del inicio.

| Sí | No |
| --- | --- |
| La consulta en curso | Botones, ni siquiera el principal: van en negro |
| La línea de la hora actual y el día de hoy en el mes pequeño | Enlaces: se reconocen por el subrayado (`link`) |
| La línea, el área y el punto de la gráfica del inicio; en las demás, el último dato | La línea o las barras de las otras gráficas: van en negro |
| El anillo de foco | Pestañas, filtros y opciones elegidas |
| "Tratamiento" en el odontograma | Íconos, títulos, fondos y adornos |

Si en una pantalla hay más de dos detalles azules, sin contar los estados, sobra alguno.

### 2.4 Uso de `secondary` y `accent`

Grises suaves con texto en `foreground`: filtros activos, pestaña elegida. No sustituyen a `primary`.

### 2.5 Estados

Un estado es **ícono y texto sobre el color de su tono**, en forma de cápsula ([`StatusChip`](../../apps/web/components/status-chip.tsx)).
El color permite reconocerlo de un vistazo; el ícono y el texto lo dicen también sin color.

| Tono | Texto y fondo, claro | Texto y fondo, oscuro | Se usa para |
| --- | --- | --- | --- |
| `neutral` | `#5F6168` / `#F4F4F5` | `#B4B4BA` / `#2A2A2D` | Sin nada pendiente o ya no cuenta: programada, inactivo, cancelado |
| `info` | `#183FA2` / `#DCE7FD` | `#A9C3FF` / `#17264D` | Avanza como se espera: confirmada, nuevo, pago parcial |
| `warning` | `#824E19` / `#FBF0DE` | `#F2C078` / `#36260F` | Falta que alguien haga algo: en espera, por cobrar, borrador |
| `success` | `#316442` / `#E6F3EB` | `#8AD3A4` / `#15301F` | Terminó bien: completada, pagado, firmada, activo |
| `danger` | `#A53224` / `#F9E9E7` | `#FF9E94` / `#3B1A18` | No se cumplió: no asistió, vencido, rechazado |
| `now` | `panel` / `brand` | igual | Está pasando en este momento: en consulta |

Son los tokens `status-*`, solo para estados: no se usan en botones, títulos ni adornos.

Estados de cita:

| Estado | Tono | Ícono (lucide) | En el calendario |
| --- | --- | --- | --- |
| Programada | `neutral` | `CircleDashed` | Borde punteado, sin fondo |
| Confirmada | `info` | `CircleCheck` | Color de su tono |
| En espera | `warning` | `Clock` | Color de su tono |
| En consulta | `now` | `CircleDot` | Borde y texto azules |
| Completada | `success` | `CircleCheckBig` | Color de su tono |
| Cancelada | `neutral` | `CircleX` | No se muestra |
| No asistió | `danger` | `CircleX` | Color de su tono |

**Alergias:** etiqueta negra con ícono (`bg-foreground text-background`), igual en la ficha y en la consulta. Es lo más
contrastado de la pantalla a propósito; nada más usa ese recurso, salvo la severidad "Grave".

**`success` y `warning`** (sin `status-`) no son estados: quedan para el odontograma y los avisos de un formulario (guardado, revisar).

### 2.6 Etiquetas de paciente

La clínica elige el color de cada etiqueta entre nueve. Son los tokens `tag-*`, solo para esto:

| Color | Texto y fondo, claro | Texto y fondo, oscuro | Punto |
| --- | --- | --- | --- |
| Gris | `#55575E` / `#EEEEF0` | `#C4C4CA` / `#2E2E31` | `#7A7C85` |
| Azul | `#1D4ED8` / `#E0E9FE` | `#A3BEFF` / `#1A2A52` | `#2F6BFF` |
| Turquesa | `#0B6570` / `#D6F1F3` | `#7FD6DE` / `#0F3338` | `#0E8E9B` |
| Verde | `#2B6A34` / `#DFF2E1` | `#93D69C` / `#18351D` | `#2E9647` |
| Amarillo | `#705400` / `#FAEFB8` | `#E6CC5C` / `#37300D` | `#B38500` |
| Naranja | `#9A4100` / `#FDE5D0` | `#FFB27D` / `#40230D` | `#DB5F14` |
| Rojo | `#B3261E` / `#FCE1DE` | `#FFA59C` / `#431C19` | `#E0392E` |
| Rosa | `#A51C6A` / `#FBE0EE` | `#FF9FCF` / `#411A30` | `#DB3E93` |
| Morado | `#6A35C2` / `#ECE3FB` | `#CBB0FF` / `#2F2050` | `#8A55EA` |

- **No se confunden con un estado:** la etiqueta ([`TagChip`](../../apps/web/components/tag-chip.tsx)) es rectangular y sin ícono; el estado, una cápsula con ícono.
- **El color nunca va solo:** la etiqueta lleva su nombre, y el punto (`TagDot`) va junto a él. Al elegirlo también se lee cuál es.

### 2.7 Modo oscuro

Cada persona elige en **Configuración > Apariencia**: Sistema (por omisión), Claro u Oscuro. Se guarda
en este navegador con la cookie `theme` ([`lib/theme.ts`](../../apps/web/lib/theme.ts)) y el layout
raíz pone `class="light"` o `"dark"` en `<html>`; sin clase se sigue la preferencia del sistema.

Los tokens oscuros (`@variant dark` en `globals.css`) ya lo resuelven: un componente que solo usa tokens no
necesita nada más. El botón principal pasa a blanco con texto negro y el azul se aclara a `#7AA7FF` para
conservar el contraste.

## 3. Tipografía

Una sola familia: **Inter**. La letra es chica y pareja; la escala de Tailwind está redefinida en `globals.css`, un paso
abajo de la original.

| Elemento | Tamaño | Peso | Clase |
| --- | --- | --- | --- |
| Título de página | 20 px | 600 | `text-2xl` (en lo que se imprime lo pone `SheetLayout`; en Configuración, `SettingsHeader`) |
| Cifra principal | 20–28 px | 500–600 | `text-2xl` a `text-4xl` |
| Título de tarjeta o sección | 13–14 px | 600 | `text-sm` / `text-base` |
| Texto, botones, navegación | 13 px (14 px en móvil) | 400 / 500 | `text-sm` |
| Etiquetas, metadatos, estados | 12 px | 400 | `text-xs` |

- La jerarquía sale del peso y del gris, no del tamaño ni del color.
- Títulos de 20 px o más con espaciado cerrado (`tracking-[-0.02em]`); el texto, sin ajuste.
- En móvil los campos usan 16 px: con menos, iOS acerca la pantalla al escribir.
- Los documentos para imprimir (`.paper`) conservan su propia escala, más grande; en pantalla la hoja se ve al 85 %.
- Cifras y horas con `tabular-nums`. Sin emojis en la interfaz.

## 4. Espaciado

Múltiplos de 4 px. El token `space-N` equivale al paso `N` de Tailwind (`gap-4`, `p-6`).

| Token | Valor | | Token | Valor |
| --- | --- | --- | --- | --- |
| `space-1` | 4 px | | `space-6` | 24 px |
| `space-2` | 8 px | | `space-8` | 32 px |
| `space-3` | 12 px | | `space-10` | 40 px |
| `space-4` | 16 px | | `space-12` | 48 px |
| `space-5` | 20 px | | `space-16` | 64 px |

Espacio generoso entre secciones, alineaciones consistentes y sin relleno excesivo en componentes pequeños.

## 5. Bordes, radios y sombras

**Bordes:** 1 px en `border`, nunca oscuros. Si el espacio ya separa, no hace falta borde.

| Elemento | Radio | Clase |
| --- | --- | --- |
| Casillas | 4 px | `rounded-sm` |
| Etiquetas, pestañas dentro de otra pieza | 6 px | `rounded-md` |
| Campos, navegación, bloques de cita | 8 px | `rounded-lg` |
| Tarjetas, menús | 12 px | `rounded-xl` |
| Panel de contenido, diálogos | 14 px | `rounded-2xl` |
| Botones | Cápsula | `rounded-full` |

**Sombras:** `shadow-panel` en el panel de la página, y una más marcada solo en lo que flota: diálogos, menús y
panel lateral. Las tarjetas se separan con su borde.

## 6. Estructura de pantalla

**Barra lateral** (izquierda)

- Mismo gris que el fondo, sin borde ni efectos. 200 px de ancho; contraída, 64 px. Filas de 32 px y 22 px entre secciones.
- **Lleva solo esto**, de arriba abajo: logo, buscador, secciones y cuenta. No se le agregan subsecciones, contadores ni otros controles.
- **Buscar** abre el buscador de pacientes ([`search-palette.tsx`](../../apps/web/app/(clinica)/search-palette.tsx)) desde
  cualquier pantalla, también con ⌘K o Ctrl+K.
- Tres secciones con título en gris: **Consultorio** (Inicio, Agenda, Pacientes), **Administración** (Cobros, Reportes) y
  **Ajustes** (Solicitudes ARCO, Configuración, Soporte). Cada rol ve solo lo suyo; una sección vacía no sale.
- La página actual va en `card` con sombra `shadow-xs` y texto `foreground`; en oscuro, en `sidebar-accent`.
- Las subsecciones van en el encabezado de la vista (Cobros, Reportes) o en su propio menú (Configuración, que incluye la Bitácora y el tema claro u oscuro).
- Al pie, las iniciales y el nombre. Todo el renglón abre el menú de la cuenta.
- El botón para contraerla sale al acercar el cursor; contraída o con pantalla táctil, siempre está a la vista. La elección se guarda en la cookie `sidebar`.
- Escritorio (≥ 1024 px): completa o contraída. Tablet (768–1023 px): solo íconos. Móvil: panel desplegable.

**Obligatorio:** este es el marco de todas las vistas de la clínica. Lo pone `ClinicShell`; ninguna vista define el suyo.

**Encabezado:** en escritorio no hay; el contenido empieza arriba. En móvil es una fila con menú, logo y buscar.

**Ruta de navegación:** primera línea del panel, menos en el inicio, la agenda, las citas, pacientes, la consulta, los cobros, los reportes, las solicitudes ARCO, la configuración, soporte y todo lo que se imprime, donde repetiría el título. Los niveles anteriores van en `subtle-foreground`
y la página actual en `foreground` sobre gris con `rounded-md`. Empieza con el ícono de
la sección y todo se separa con `ChevronRight`.

**Contenido:** fondo `background`, panel `panel`, superficies `card`; padding consistente y ancho flexible.
No todo va en tarjetas: un contenedor se usa solo si ayuda a organizar o separar información.

**Antes de entrar a la clínica** (acceso, registro y configuración inicial): `AuthShell`. Sobre el fondo, el logo arriba y, al
centro, la marca o una vista previa; a la derecha, lo que se hace, directo en el panel y sin tarjeta. En tablet y móvil solo
quedan el logo y el panel. Título, campos y botones son los de la app.

- **Acceso** (entrar, crear cuenta, invitación, tus clínicas): del lado de la marca, el símbolo sobre sus líneas de
  construcción y nada más. El enlace para cambiar entre entrar y crear cuenta va debajo del formulario.
  - Los formularios son los de Clerk; su aspecto sale de `authAppearance`, igual para todos sus pasos.
  - Con la sesión abierta Clerk no dibuja su formulario: toda pantalla que lo use lleva también `SignedInFallback`, que
    regresa a la app o, si no puede, ofrece reintentar y cerrar sesión. Nunca queda un panel vacío.
- **Registro:** la vista previa es el sistema en miniatura, que toma el nombre y la dirección mientras se escriben.
- **Configuración inicial:** un paso a la vez. La vista previa enseña dónde se va a ver lo que se escribe: el encabezado de la
  receta, la semana, los servicios al agendar o el aviso de privacidad. Lo que falta se dibuja con una barra gris.
  - Los pasos van en una línea de avance sobre el título: negro el actual y verde con palomita los listos. Se puede ir a
    cualquiera. En tablet y móvil se lee solo el nombre del actual.
  - Una sola fila de botones al pie (`StepActions`): Atrás a la izquierda; saltar y el botón principal a la derecha.
  - Una pregunta que cambia lo que sigue se responde con tarjetas (`ChoiceCard`): la elegida lleva borde `primary` y su radio marcado.
- **Una vista previa es decorativa:** va oculta para lectores de pantalla y nunca es el único lugar donde está un dato.

## 7. Componentes

### 7.1 Botones

| Tipo | Aspecto | Para | Variante en código |
| --- | --- | --- | --- |
| Primary | Negro con texto blanco (al revés en oscuro) | La acción principal: registrar paciente, agendar cita, guardar | `default` |
| Secondary | Fondo `card`, borde `input`, texto `foreground` | Acciones secundarias | `outline` |
| Ghost | Transparente, texto `muted-foreground` | Acciones discretas | `ghost` |
| Danger | Igual que el secundario, con texto rojo | Acciones destructivas | `destructive` |

En cápsula, peso 500 y 32 px de alto; 40 px donde se toca con el dedo (`pointer-coarse`). Nunca más de un primario en la
misma sección.

> La variante `secondary` de shadcn es gris sin borde. Para un botón secundario se usa `outline`.

### 7.2 Inputs y formularios

- Fondo `card`, borde `input`, 36 px de alto (44 px con el dedo), radio de 8 px, foco azul (`ring`).
- Label siempre visible, de 12 px y en gris; placeholder en tono secundario, errores discretos.
- Campos relacionados agrupados con espacio y títulos pequeños.

### 7.3 Tarjetas

- Fondo `card`, borde `border`, padding de 20 px, radio de 12 px, sin sombra.
- Agrupan información relacionada; no hay una tarjeta por dato.

### 7.4 Tablas

- Encabezado sin fondo, de 12 px y en gris. Texto de 13 px. Dentro de una tarjeta, 16 px a cada lado.
- Separadores horizontales discretos, sin bordes verticales. Filas cómodas, hover en `muted`. Una lista que es toda la
  pantalla va sin tarjeta ([Configuración](#10-módulos-clínicos)).
- Acciones al final de cada fila y paginación minimalista.

### 7.5 Etiquetas y estados

Las etiquetas de paciente van en [su color](#26-etiquetas-de-paciente) y los filtros, en `secondary`; 12 px y radio de 6 px. Los estados van en
cápsula, con los [tonos de estado](#25-estados).

### 7.6 Modales y diálogos

- Fondo `popover`, sombra, radio de 14 px; borde solo en oscuro.
- Título claro, descripción breve y acciones al final. Tamaño contenido.
- Un formulario extenso va en página completa o panel lateral.

## 8. Iconografía

[Lucide](https://lucide.dev) (`lucide-react`) es la única biblioteca. Íconos outline de trazo uniforme
(`strokeWidth={1.75}`), de 14–16 px, en `muted-foreground`; `foreground` solo en lo activo. Nada detallado, multicolor o ilustrativo.

## 9. Dashboard

Prioriza citas del día, próximas consultas, pacientes pendientes, ingresos, pagos pendientes y actividad reciente.

- **Es el día a día.** El análisis completo vive en Reportes. Se actualiza solo mientras está a la vista.
- **Dos zonas.** A la izquierda, saludo de 20 px con la fecha, cuatro cifras, una gráfica y dos listas. A la derecha, una
  columna de 264 px separada por una línea que va de borde a borde del panel: el paciente que sigue y lo que está por resolver.
- **Acciones:** a lo más dos botones junto al saludo; el principal, en negro.
- **Sin tarjetas:** a las secciones las separa el espacio, y a las cifras, una línea vertical (`Figures`): etiqueta, cifra de
  20 px y una nota. Solo llevan recuadro `muted` los datos del paciente.
- **Gráfica** (`DayChart`): línea azul de 2.5 px con un área que se desvanece, directo sobre el panel blanco y sin líneas
  guía. Un solo punto con su línea vertical marca lo de ahora o lo que se señala; arriba, un recuadro `muted` da su cifra y, por día,
  el cambio contra una semana antes. El recuadro tiene su propio espacio y nunca tapa la línea. El total va junto al título. Quien ve reportes tiene los últimos 30 días (cobrado y citas); los demás, las citas de hoy por hora.
- **Lista del día:** elegir una cita la muestra en la columna derecha; en pantallas angostas, abre la cita. La elegida va con fondo gris.
- **Paciente:** hora, estado, motivo, médico y teléfono. Las alergias y los antecedentes **se piden con un botón**: cada lectura
  queda en la bitácora, y el inicio se actualiza solo. Quien da consulta la inicia desde ahí.
- **Por resolver:** solo lo que tiene pendientes, con su cantidad. Uno solo se abre directo; varios se despliegan. En rojo, solo lo vencido.
- **Pantallas angostas:** la columna derecha pasa arriba de las cifras. En el celular el orden es paciente, citas del día,
  por resolver, cifras y gráfica.
- Una cifra comparada dice siempre contra qué (`Delta`): flecha, cambio y periodo, sin verde ni rojo. Sin datos previos, se dice.
- **Las demás gráficas** van en negro y grises (`chart-1` a `chart-5`), con el último dato en azul. Toda
  gráfica tiene sus cifras en texto o en una tabla para lectores de pantalla.
- **Evolución clínica** (`EvolutionChart`): una medición a la vez, sobre un recuadro `muted`, con la separación real entre fechas y
  la cifra junto a cada punto mientras quepa; la última, en azul. La escala no
  parte de cero pero abarca al menos 5 % del valor, para no exagerar cambios mínimos. Las escalas van completas. El
  cambio se dice sin juzgarlo: si es bueno o malo lo decide el profesional.

## 10. Módulos clínicos

La prioridad es la facilidad de uso y la rapidez, aun con mucha información en pantalla.

| Módulo | Reglas |
| --- | --- |
| **Pacientes** | Lista y ficha lado a lado, filtro visible, lo importante a la vista, ficha por apartados |
| **Expediente** | Apartados y pestañas cuando convenga; jerarquía entre antecedentes, diagnósticos, tratamientos y notas; sin mostrar todo a la vez; identificación del paciente siempre visible |
| **Consultas** | La nota al centro y el contexto del paciente a un lado, acciones siempre visibles, estado de guardado claro |
| **Agenda** | Calendario minimalista, divisiones suaves, citas con el color y el ícono de su estado |

**Pacientes en detalle**

- **De borde a borde del panel**, sin ruta: a la izquierda la lista y a la derecha, desde 1280 px, la ficha, separadas por una
  línea. Cada zona se desplaza por dentro. En pantallas angostas se ve una u otra, con un enlace para regresar.
- **La lista no se recarga** al abrir otra ficha, y filtrar o cambiar de apartado **no vuelve a leer la ficha**: cada lectura
  queda en la bitácora. Por lo mismo, al entrar no se abre ninguna sola.
- **Filtro:** un campo `muted` que se aplica al escribir, con los demás filtros en un ícono. Los activos salen debajo, en chips
  que se quitan uno por uno. Uno inválido se avisa y no se aplica.
- **Fila:** fotografía de 32 px o iniciales, nombre, y edad con sexo. La elegida, con fondo gris. El estatus solo sale si es
  Nuevo (`info`, `CirclePlus`) o Inactivo (`neutral`, `CircleX`); se calcula, no se captura ([regla](../api/referencia.md#get-patients)).
- **Etiquetas en la fila:** junto a la edad, hasta dos y cuántas más hay. Si no caben, se recorta la primera.
- **Páginas** de 50, al pie de la lista; solo si hay más de una.
- **Quien no abre fichas** ve solo la lista, con el teléfono, y sus filas no se pueden elegir.

**Ficha del paciente**

- **Encabezado:** fotografía de 48 px, nombre de 20 px, edad, sexo y expediente; Agendar cita e Iniciar consulta. Debajo, sus etiquetas.
- **Tres apartados** en un control segmentado: **Resumen** (información médica, una gráfica y las tres últimas consultas),
  **Consultas** (todas, citas, odontograma, documentos y archivos) y **Datos** (generales, etiquetas, antecedentes, presupuestos,
  cobros, privacidad y acciones del expediente). Quien no ve información médica tiene solo Datos y Citas, y el aviso de que hay alergias.
- **Sin tarjetas:** cada sección es un título de 13 px con su acción a la derecha (`Section`); los datos van en un recuadro
  `muted` (`Facts`) y las listas, separadas por líneas. Un dato vacío se omite, salvo los que la clínica debe tener.
- **Editar** alergias y medicamentos abre un panel; lo demás, su página.
- **Historial de pagos y de cambios:** ocupan el lugar de la ficha, con la lista al lado y un enlace para regresar. Dos pestañas
  cada uno: Pagos y Cobros, con los totales arriba en un recuadro `muted`; Antecedentes y Toda la ficha. Cada cambio pone la
  fecha a la izquierda, quién lo hizo a la derecha, y lo de antes y después en dos columnas.

**Nuevo presupuesto**

- A la izquierda, un renglón por tratamiento del odontograma, con casilla, servicio y precio; los que ya están en otro
  presupuesto salen sin marcar y dicen en cuál. Abajo, las condiciones. A la derecha, el resumen con el total y los botones.

**Registrar o editar un paciente, y sus antecedentes** (modelo para los formularios largos)

- Título y botones en una fila que se queda fija arriba. Abajo, secciones separadas por una línea: a la izquierda su título y
  para qué sirve; a la derecha los campos, en dos columnas. En móvil, una sola.
- Lo opcional se dice en la etiqueta. Al fallar, se va al primer campo con error o al aviso.

**Consulta**

- **De borde a borde del panel**, sin ruta ni tarjetas: a la izquierda la nota y a la derecha, desde 1280 px, una columna de
  340 px con el contexto. Cada zona se desplaza por dentro, para tener las alergias a la vista mientras se escribe.
- **Encabezado fijo:** quién es el paciente, el estado y los botones. En el celular solo se quedan fijos los botones.
- **Guardado:** a mano. "Guardar" aparece solo con cambios, junto a "Cambios sin guardar"; después se lee la hora. La acción
  principal es Completar consulta. Al fallar, se va al primer campo con error o al aviso.
- **Terminar la consulta:** un recuadro `muted` al final de la nota dice qué falta y repite las dos salidas: Completar consulta y
  Cancelar consulta (arriba, un bote de basura). Cada una confirma diciendo qué pasa. Si falta algo, Completar lo marca en la nota.
- **Cancelada:** solo lectura, sin acciones, y dice cuándo se canceló y que no forma parte del expediente.
- **Contexto:** Antes de atender (alergias, medicamentos, enfermedades, estudios sin resultado), Signos vitales y Última consulta.
  De la última consulta salen la fecha y el médico; **su nota se pide con un botón**, porque cada lectura queda en la bitácora.
- **Diagnósticos:** renglones sin caja hasta que se usan. "Principal" se elige solo si hay más de uno.
- **Tomas, adendas y plantillas** se capturan en un panel lateral, sin perder la nota de vista.
- **Firmada:** los mismos campos en recuadros `muted`, con Imprimir, Emitir documento y Agregar adenda, y arriba la siguiente cita.
- **Pantallas angostas:** el contexto va debajo de la nota. Para quien no la lee (Enfermería), justo después del paciente.
  El nombre del paciente es siempre lo primero.

**Agendar o cambiar una cita**

- **De borde a borde del panel**, en dos columnas iguales desde 1280 px: a la izquierda los datos y el resumen; a la derecha,
  el mes y los horarios libres. En pantallas angostas el calendario va en medio: paciente, servicio y médico; día y hora; motivo y resumen.
- **Paciente:** un buscador; ya elegido, un recuadro `muted` con sus iniciales, edad, sexo y expediente, y "Cambiar".
- **Calendario:** el nombre del médico bajo el mes. Los días sin consulta o bloqueados van apagados y no se eligen; el elegido, en negro; hoy, subrayado.
- **Horarios:** botones en cuadrícula, con el conteo a la derecha. **Ninguno se elige solo.** Al cambiar de día se conserva la
  hora si sigue libre. Sin espacio, se ofrece el siguiente día con consulta.
- **Resumen:** Día, Hora, Lugar (si hay más de un consultorio) y Precio (si hay servicio). El botón dice Agendar cita, no
  Confirmar: Confirmada es otro [estado](#25-estados).
- **Cambiar** usa la misma pantalla con el horario actual bajo el título, y avisa si la cita vuelve a Programada.

**Cita completa**

- El marco de la consulta (`ContextLayout`): a la izquierda el paciente, el estado, el motivo y los datos de la cita, con sus
  acciones debajo; a la derecha, Cobro y Seguimiento (agendada, recordatorio, llegada, cancelación).

**Cobros**

- **De borde a borde del panel**, sin ruta ni tarjetas: a la izquierda la lista y a la derecha, desde 1280 px, la cuenta elegida.
  En pantallas angostas se ve una u otra.
- **Encabezado** (`BillingHeader`), el mismo en Cobros y Caja: título, cuánto falta por cobrar, el cambio entre las dos y Nuevo cobro.
- **Lista:** Por cobrar o Todos. Cada fila: paciente con el concepto debajo, fecha, total, lo que debe y su [estado](#25-estados).
  Un cobro que se acaba de pagar sigue en la lista mientras esté abierto. Los presupuestos aceptados sin cobrar van arriba.
- **Ningún cobro se abre solo:** cada lectura queda en la bitácora.
- **Cuenta:** conceptos y total, pagos y un recuadro `muted` con lo que falta, la forma de pago, el monto ya escrito y
  Registrar pago. Ya pagado, el recuadro se cambia por Ver recibo. Las correcciones van al final y solo las ve el administrador.

**Nuevo cobro**

- El marco de la consulta: a la izquierda el paciente, los conceptos y el descuento; a la derecha, el resumen con el total y
  Continuar al pago.

**Caja**

- Dos columnas por sucursal: lo que debe haber en efectivo y el corte. La diferencia se ve **antes de cerrar**: Sin diferencia,
  Faltan o Sobran. Cerrada, solo pide el efectivo con el que abre.
- Las entradas y salidas se capturan en un panel lateral. Debajo, los cortes anteriores; cada uno abre sus movimientos.

**Reportes** (Ingresos y Actividad)

- **Encabezado:** título con el periodo debajo; a la derecha, el control de Ingresos y Actividad y un solo botón, Descargar, con lo
  que se puede llevar. Quien solo ve Ingresos no tiene control.
- **Periodo** en un control segmentado: Hoy, Este mes, Mes pasado, Este año y Fechas, que muestra los dos campos. Va en la URL y
  se conserva al cambiar de reporte. A la derecha, cómo se agrupan las gráficas: por día (hasta 31), por semana (desde 14 días) o
  por mes (más de 31). Solo salen las opciones que sirven para el periodo y, si es una, ninguna.
- **Cuatro cifras** (`Figures`). Lo cobrado dice cuánto cambió y contra qué: los mismos días del mes anterior o el mismo tramo del
  año anterior. Hoy no se compara, porque el día sigue abierto.
- **Gráfica** (`BarChart`): barras negras de hasta 16 px sobre un recuadro `muted`, el día, la semana o el mes en curso en azul. Arriba, el total; al
  señalar una barra, su cifra, y las demás se aclaran. Debajo, "Ver en tabla". Sin nada que graficar, no sale.
- **Desgloses** (`RankBars`): nombre, cifra y una barra de 4 px contra la mayor. Se ven ocho y el resto se despliega. Las horas van en
  su orden y completas; de conceptos y diagnósticos, los 20 mayores, y todos en el Excel. Los estados de cita llevan su [color](#25-estados).
- **Al imprimir** se ocultan los controles y salen todos los renglones.

**Solicitudes ARCO**

- **De borde a borde del panel**, sin ruta ni tarjetas: a la izquierda la lista y a la derecha, desde 1280 px, la solicitud elegida.
  En pantallas angostas se ve una u otra. Ninguna se abre sola: cada lectura queda en la bitácora.
- **Lista:** Pendientes, Resueltas o Todas. Cada fila: paciente con el derecho debajo y su [estado](#25-estados); si se pasó el plazo,
  Vencida. Una solicitud que se acaba de responder sigue en la lista mientras esté abierta.
- **Solicitud:** el derecho como título y el paciente debajo. Si está por vencer, un aviso en negro con los días hábiles que quedan;
  vencida, en rojo. Después, las fechas en un recuadro `muted` y lo que pidió.
- **Responder:** qué hacer según el derecho, el resultado en un control segmentado, la respuesta y el acceso a donde se hace.
  Se avisa antes que ya no se puede cambiar.
- **Registrar** es una sola columna centrada de hasta 680 px, con los campos sueltos y los botones al pie.

**Estudios pendientes**

- **De borde a borde del panel**, sin ruta ni tarjetas: a la izquierda la lista y a la derecha, desde 1280 px, la orden elegida.
  En pantallas angostas se ve una u otra. Ninguna se abre sola: cada lectura queda en la bitácora.
- **Lista:** la más antigua primero, con un filtro por paciente o estudio. Cada fila: paciente, días de espera y lo que falta. Una orden
  que se acaba de completar sigue en la lista mientras esté abierta.
- **Orden** (`StudyResults`, la misma pieza en la hoja de la orden): un renglón por estudio con su [estado](#25-estados) y los archivos
  que lo traen. Agregar resultado y dejar de esperar se abren ahí mismo, en un recuadro `muted`.

**Emitir un documento**

- Dos columnas iguales: a la izquierda el tipo, los campos y los botones; a la derecha **la hoja como se imprime**, que cambia al
  escribir. En pantallas angostas, la hoja va debajo.
- La hoja es el mismo componente del documento emitido (`DocumentPaper`). Lo que se agrega al emitir se avisa.
- En la receta, las alergias van arriba de los campos. Cambiar de tipo con algo escrito pide confirmar.
- El borrador no se imprime: sin folio, parecería un documento válido.

**Documento emitido y demás hojas** (`SheetLayout`: documentos, presupuesto, recibo, nota de consulta y datos del paciente)

- **Las mismas dos columnas que al emitir:** a la izquierda qué es, su folio y su estado; Imprimir y Cancelar; lo que sigue según el
  tipo, y los datos en un recuadro. A la derecha, la hoja sobre gris. En pantallas angostas, la hoja va debajo.
- **Lo que sigue:** en un consentimiento, subir el documento firmado; en una orden, sus resultados (`StudyResults`); en un
  presupuesto, la respuesta del paciente y su cobro; en los datos del paciente, los archivos que se entregan aparte.
- **Cancelado:** pide el motivo. Queda el estado, el motivo en rojo a la izquierda y el aviso en la hoja.
- **Al imprimir** sale solo la hoja, a su tamaño y siempre clara.

**Médicos**

- **De borde a borde del panel**, sin ruta ni tarjetas: a la izquierda la lista, con un enlace a la Agenda, y a la derecha, desde
  1280 px, el médico en una columna de hasta 680 px. En pantallas angostas se ve una u otro. `/agenda/medicos` abre el primero.
- Sin buscador ni filtros: los planes admiten hasta diez médicos. Cada renglón lleva iniciales, especialidad y estatus; todavía no
  se guarda la fotografía del médico.
- **Estatus:** Activo (`success`, `CircleCheck`), Ausente (`neutral`, `CircleMinus`) y Sin horario (`warning`, `CircleAlert`). Se
  calcula, no se captura ([regla](../api/referencia.md#get-providers)).
- **Se lee primero y se edita en el mismo lugar** (`useEditing`): horario, bloqueos y datos profesionales tienen cada uno su botón.
  Al abrir, el foco va al formulario; al guardar o cancelar, regresa al botón. Sin permiso, se ve lo mismo sin los botones.
- **Horario:** un recuadro con cada día, sus turnos y su lugar. Al editar, sucursal y consultorio se eligen en un solo campo. Quien
  no tiene horario ve un aviso con "Definir horario", que propone lunes a viernes, mañana y tarde.
- **Agregar médico** se abre en la zona derecha, junto a la lista.

**Configuración**

- **De borde a borde del panel**, sin ruta ni tarjetas: a la izquierda el menú de secciones, con cuántos elementos tiene cada una,
  y a la derecha, desde 1280 px, la sección en una columna de hasta 680 px (880 px con `data-wide`, como Plan). En pantallas angostas `/configuracion` es el menú y
  cada sección trae un enlace para volver.
- La Bitácora no lleva cuenta: consultarla también queda registrado. Quien no administra solo ve Apariencia, sin menú.
- **Encabezado** (`SettingsHeader`): título, una línea que lo explica y a la derecha su acción ("Agregar sucursal", "Invitar").
- **Listas** (`SettingsTable`): directo sobre el panel; toda la fila abre el elemento. El estado de lo inactivo va junto al nombre.
- **Formularios:** campos sueltos y los botones al final, a la derecha. Con errores, el foco va al primer campo por corregir.
- **Desactivar, reenviar y otras acciones aparte** (`SettingsAction`): debajo, tras una línea, con lo que pasa al hacerlas.
- **Nombres cortos** (etiquetas, consultorios): se agregan y se cambian en su renglón (`NameEditor`). Enter guarda, Esc cancela y
  el foco regresa al botón que lo abrió. En las etiquetas, el color se elige debajo del nombre.
- **Interruptor** (`Switch`): solo para lo que se guarda al momento. Si no se pudo guardar, regresa a como estaba y se avisa.
- **Apariencia:** una miniatura por tema, no una lista.
- **Plan:** arriba, en una franja `muted`, el plan de hoy con su estado, la fecha que importa y el botón de pagos. Debajo, los tres
  planes en tarjetas con la misma altura de precio; una fila de personas enseña cuántos médicos caben. El de la clínica lleva borde
  `primary` y la etiqueta "Tu plan". Sin cobro en línea no hay botones: se dice cómo contratar.
- **Recordatorios:** el efecto de la anticipación se ve en una línea de tres días con una cita de ejemplo, y una frase lo dice con
  palabras. Apagados, solo queda el interruptor y un aviso de que nadie recibe correos.

**Soporte**

- Una columna centrada de hasta 680 px: buscador `muted`, las preguntas por tema, separadas por una línea, y al final un recuadro
  `muted` con cómo pedir ayuda. Cada respuesta se despliega en su lugar, **una a la vez**.
- Cada rol ve solo lo que puede hacer. El contenido vive en [`support.ts`](../../apps/web/lib/support.ts): al cambiar una
  pantalla, un botón o un permiso se revisa ahí su respuesta.

**Aviso de privacidad público** (`/aviso-de-privacidad`)

- Lo abre el paciente, casi siempre en su celular: **el nombre de la clínica va al frente** y el logo de Medical OS, chico y en
  gris, al pie.
- Sobre el fondo, el índice con la sección que se está leyendo y el correo y el teléfono para los derechos ARCO. En el panel, el
  texto en una columna de hasta 620 px, de 15 px. En tablet y móvil, una sola columna y el índice plegado antes del texto.
- Sin publicar, el mismo marco con una frase que dice a quién pedirlo. Impreso, solo el texto con el nombre de la clínica.
- El texto legal es una plantilla: no se resume ni se cambia por diseño.

**Agenda en detalle**

- **De borde a borde del panel**, sin ruta ni pestañas: a la izquierda la vista y a la derecha, desde 1280 px, el detalle de la
  cita elegida, separados por una línea. Cada zona se desplaza por dentro.
- **Encabezado de una fila:** periodo de 16 px, flechas, Hoy (solo fuera del periodo actual), Día, Semana y Mes, y Agendar cita.
- **Filtros** (médico, sucursal, acomodo del día) y el enlace a Médicos, en una segunda fila; solo sale si hay algo que elegir.
  Con un solo médico, Médicos es un ícono del encabezado.
- **Día** (la inicial): lista con hora, paciente, motivo y estado. Al lado, la ficha para atender: motivo, antes de atender,
  consultas anteriores y datos de la cita. Las alergias, los antecedentes y las consultas **se piden con un botón**: cada lectura queda en la bitácora.
- **Acomodo del día:** con varios médicos o consultorios, también por columnas, con la rejilla de la semana.
- **Semana:** una hora mide 100 px, con una línea suave por hora y por columna. Fuera de horario, gris; un día sin horario dice "Sin consulta".
- **Mes:** solo cuántas citas hay cada día. Toda la celda lleva a ese día.
- **Cita en la rejilla:** el color de su [estado](#25-estados), nombre con ícono, hora y motivo. La elegida va en negro; en la lista, con fondo gris.
- **Al abrir** se muestra una cita: de hoy, quien espera, si no quien sigue.
- **Detalle en Semana y Mes:** paciente, estado, datos en un recuadro `muted`, la acción principal, Cambiar horario y las demás
  con ícono. Cancelar va en `destructive` y pide confirmación. En pantallas angostas, este detalle se abre en un panel (en móvil, desde abajo).
- **Espacio libre:** en blanco; se revela al pasar el cursor o con el teclado. Con el dedo se ve siempre, discreto.
- **Hoy:** el número en un círculo negro. La hora actual es una línea `brand` con un punto, solo en la columna de hoy.

## 11. Estados e interacción

Todo componente interactivo contempla: default, hover, focus, active, disabled, loading, error y success.

| Animación | Duración |
| --- | --- |
| Hover | 120–150 ms |
| Transiciones | 150–200 ms |
| Modales | 180–220 ms |

Sin animaciones decorativas. Toda acción importante responde: confirmación al guardar o completar, mensaje
cuando algo falla, indicador de carga y confirmación antes de eliminar.

- **Vacío:** una línea que explica qué va ahí y el botón para crear el primero.
- **Carga:** esqueletos con la forma del contenido, no spinners de pantalla completa.
- **Error:** qué pasó y qué hacer, sin códigos técnicos.

## 12. Responsive

- **Escritorio y laptop:** la experiencia principal; aprovecha el espacio sin saturar.
- **Tablet:** adapta tablas, formularios y navegación.
- **Móvil:** prioriza consultar pacientes, revisar citas, ver información clínica y acciones rápidas. Reorganiza
  según importancia; no solo encoge el escritorio.

## 13. Accesibilidad

El minimalismo nunca compromete la legibilidad.

- Contraste WCAG AA (≥ 4.5:1 en texto normal), en claro y oscuro.
- Ningún estado se comunica solo con color.
- Labels visibles, foco identificable, navegación por teclado y áreas de toque cómodas.
- Mensajes de error comprensibles.

## 14. Consistencia

1. Misma paleta y una sola familia tipográfica.
2. Mismos radios, bordes y escala de espaciado.
3. Botones e inputs uniformes; una sola biblioteca de íconos.
4. Misma jerarquía visual en todas las páginas.
5. Reutilizar componentes; no duplicarlos por diferencias pequeñas ni crear estilos particulares sin justificación.
6. Tokens oficiales en lugar de hex.
7. Ningún color de marca nuevo sin autorización.

## 15. Qué evitar

- Gradientes, desenfoques, colores saturados en superficies grandes y sombras pronunciadas.
- Títulos enormes, tarjetas muy redondeadas y tarjetas para todo.
- Azul fuera de [sus usos](#23-uso-del-azul), colores de estado fuera de `StatusChip` y del calendario, y colores por módulo.
- Íconos multicolor, tipografías decorativas, botones grandes sin necesidad, animaciones excesivas.
- Información duplicada, interfaces sobrecargadas y decoración sin función.
- Diseños que parezcan una plantilla genérica de dashboard.

## 16. Reglas de implementación

Permanentes para quien desarrolle Medical OS, incluido Claude Code.

**Antes:** revisar este documento, identificar componentes reutilizables, conservar la identidad visual, no
introducir colores sin justificación y preferir lo simple.

**Durante:** componentes reutilizables, tokens centralizados, sin estilos duplicados, lógica de negocio separada
de la presentación, código mantenible, responsive y con estados de carga, error y vacío.

**Al modificar una pantalla:** no cambiar su estructura funcional sin necesidad ni quitar funciones para
simplificar; mejorar jerarquía y distribución; respetar los patrones y componentes compartidos.

**Al decidir entre opciones**, la más sencilla, clara, consistente, reutilizable y limpia, en ese orden. No se
agrega nada solo para que una pantalla parezca más completa.

### Componentes existentes

| Para | Componente |
| --- | --- |
| Marco de la app | [`clinic-shell.tsx`](../../apps/web/app/(clinica)/clinic-shell.tsx) |
| Barra lateral | [`sidebar.tsx`](../../apps/web/app/(clinica)/sidebar.tsx) |
| Logo: símbolo, nombre o los dos (único lugar para cambiarlo, junto con [`icon.svg`](../../apps/web/app/icon.svg)) | [`logo.tsx`](../../apps/web/components/logo.tsx) |
| Marco y título del acceso, el registro y la configuración inicial | [`auth-shell.tsx`](../../apps/web/components/auth-shell.tsx) |
| Índice del aviso de privacidad público | [`notice-index.tsx`](../../apps/web/app/aviso-de-privacidad/notice-index.tsx) |
| Botones al pie de un paso | [`step-actions.tsx`](../../apps/web/components/step-actions.tsx) |
| Vistas previas del registro y de cada paso de la configuración inicial | [`clinic-preview.tsx`](../../apps/web/components/clinic-preview.tsx), [`setup-preview.tsx`](../../apps/web/app/bienvenida/setup-preview.tsx) |
| Opción en tarjeta y renglón que lleva a otra pantalla | [`option-card.tsx`](../../apps/web/components/option-card.tsx) |
| Campos y botones de un formulario de Configuración o de la configuración inicial | [`form-frame.tsx`](../../apps/web/components/form-frame.tsx) |
| Estilo y textos de Clerk | [`clerk-theme.ts`](../../apps/web/lib/clerk-theme.ts) |
| Menú de la configuración | [`settings-panel.tsx`](../../apps/web/app/(clinica)/configuracion/settings-panel.tsx) |
| Encabezado, lista y acciones aparte de una sección de la configuración | [`settings-parts.tsx`](../../apps/web/app/(clinica)/configuracion/settings-parts.tsx) |
| Tarjetas de los planes | [`plan-picker.tsx`](../../apps/web/app/(clinica)/configuracion/(clinica-admin)/plan/plan-picker.tsx) |
| Línea de días de los recordatorios | [`reminder-timeline.tsx`](../../apps/web/app/(clinica)/configuracion/(clinica-admin)/recordatorios/reminder-timeline.tsx) |
| Nombre que se agrega o cambia en su renglón | [`name-editor.tsx`](../../apps/web/app/(clinica)/configuracion/name-editor.tsx) |
| Interruptor que se guarda al momento | [`ui/switch.tsx`](../../apps/web/components/ui/switch.tsx) |
| Secciones del inicio | [`home-sections.tsx`](../../apps/web/app/(clinica)/home-sections.tsx), [`day-selection.tsx`](../../apps/web/app/(clinica)/day-selection.tsx) |
| Cambio entre claro y oscuro | [`theme-picker.tsx`](../../apps/web/app/(clinica)/configuracion/apariencia/theme-picker.tsx) |
| Cambio contra otro periodo | [`delta.tsx`](../../apps/web/components/delta.tsx) |
| Gráfica de barras; la del inicio | [`bar-chart.tsx`](../../apps/web/components/bar-chart.tsx), [`day-chart.tsx`](../../apps/web/app/(clinica)/day-chart.tsx) |
| Mediciones de un paciente en el tiempo | [`evolution-chart.tsx`](../../apps/web/components/evolution-chart.tsx) |
| Cifras separadas por una línea | [`figures.tsx`](../../apps/web/components/figures.tsx) |
| Desglose con barras | [`rank-bars.tsx`](../../apps/web/components/rank-bars.tsx) |
| Buscador de pacientes (⌘K) | [`search-palette.tsx`](../../apps/web/app/(clinica)/search-palette.tsx) |
| Estado de cualquier cosa: ícono, texto y tono | [`status-chip.tsx`](../../apps/web/components/status-chip.tsx) |
| Estado de una cita | [`appointment-status.tsx`](../../apps/web/components/appointment-status.tsx) |
| Fotografía redonda o iniciales de una persona | [`person-avatar.tsx`](../../apps/web/components/person-avatar.tsx) |
| Fila de una lista que se abre completa | [`row-link.tsx`](../../apps/web/components/row-link.tsx) |
| Estatus de un paciente, de un médico | [`patient-status.tsx`](../../apps/web/components/patient-status.tsx), [`provider-status.tsx`](../../apps/web/components/provider-status.tsx) |
| Sección sin tarjeta y recuadro de datos | [`section.tsx`](../../apps/web/components/section.tsx) |
| Etiqueta de un paciente y su punto de color | [`tag-chip.tsx`](../../apps/web/components/tag-chip.tsx) |
| Etiqueta de alergias | [`allergy-chip.tsx`](../../apps/web/components/allergy-chip.tsx) |
| Control segmentado (enlaces, botones o radios) | [`segmented.ts`](../../apps/web/components/segmented.ts) |
| Lista con filtro y detalle al lado | [`patients-panel.tsx`](../../apps/web/app/(clinica)/pacientes/patients-panel.tsx), [`charges-panel.tsx`](../../apps/web/app/(clinica)/cobros/charges-panel.tsx), [`arco-panel.tsx`](../../apps/web/app/(clinica)/solicitudes-arco/arco-panel.tsx) |
| Encabezado fijo y secciones de un formulario largo | [`form-section.tsx`](../../apps/web/components/form-section.tsx) |
| Historial de un paciente, en el lugar de su ficha | [`history-page.tsx`](../../apps/web/app/(clinica)/pacientes/[id]/history-page.tsx) |
| Antes y después de cada cambio en los antecedentes | [`history-version-list.tsx`](../../apps/web/components/history-version-list.tsx) |
| Renglón de una cuenta | [`account-line.tsx`](../../apps/web/app/(clinica)/cobros/account-line.tsx) |
| Formulario corto que guarda sin salir de la pantalla | [`action-form.tsx`](../../apps/web/components/action-form.tsx) |
| Trabajo a la izquierda y contexto a la derecha (consulta, cita, nuevo cobro, nuevo presupuesto, corte) | [`context-layout.tsx`](../../apps/web/components/context-layout.tsx) |
| Buscador y recuadro del paciente en un formulario | [`patient-picker.tsx`](../../apps/web/components/patient-picker.tsx) |
| Lo que se imprime: qué se hace con ello a la izquierda y la hoja a la derecha | [`sheet-layout.tsx`](../../apps/web/components/sheet-layout.tsx) |
| La hoja, sus apartados y su firma; la de un documento, emitido o en vista previa | [`paper.tsx`](../../apps/web/components/paper.tsx), [`document-paper.tsx`](../../apps/web/components/document-paper.tsx) |
| Panel lateral (detalle sin salir de la pantalla) | [`ui/sheet.tsx`](../../apps/web/components/ui/sheet.tsx); en la agenda, [`appointment-panel.tsx`](../../apps/web/app/(clinica)/agenda/appointment-panel.tsx) |
| Calendario por horas, mes, y para elegir un día | [`calendar-grid.tsx`](../../apps/web/app/(clinica)/agenda/calendar-grid.tsx), [`month-grid.tsx`](../../apps/web/app/(clinica)/agenda/month-grid.tsx), [`day-calendar.tsx`](../../apps/web/app/(clinica)/agenda/citas/nueva/day-calendar.tsx) |
| Error de carga | [`load-error.tsx`](../../apps/web/components/load-error.tsx) |
| Botones, inputs, tablas, diálogos | [`components/ui`](../../apps/web/components/ui) |

### Lista de verificación

- [ ] Usa el marco de la app y el encabezado de su tipo de vista.
- [ ] Un solo botón primario por sección.
- [ ] Solo tokens: ningún hex ni `text-gray-*` / `bg-blue-*`.
- [ ] Radios, tamaños y espaciado de este documento.
- [ ] Estados con `StatusChip`: ícono, texto y color de su tono.
- [ ] Azul solo en lo que pasa ahora y en el foco.
- [ ] Estados vacío, de carga y de error.
- [ ] Se ve bien a 375, 768 y 1280 px, en claro y oscuro.
- [ ] Se puede usar con teclado y el foco se ve.

## 17. Objetivo

Medical OS transmite profesionalismo, confianza, simplicidad, modernidad, tecnología, seguridad y
organización. Se siente ligero y ordenado aun con mucha información, y destaca por su simplicidad,
consistencia, tipografía y espacio, no por color ni adornos.

**Menos elementos, mejor organización y mayor claridad.**
