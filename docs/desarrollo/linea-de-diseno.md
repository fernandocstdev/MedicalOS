# Sistema de diseño

**Versión 1.2** · La norma visual y de experiencia de todas las pantallas de Medical OS: minimalista,
moderna, limpia y funcional. Se revisa antes de crear o cambiar cualquier vista.

Si el código y este documento difieren, manda este documento.

## 1. Filosofía

La interfaz es minimalista, elegante y muy intuitiva. Toma principios (no pantallas) de Fintual, Notion,
Linear, Stripe y Vercel: simplicidad, jerarquía clara, buen uso del espacio, tipografía limpia y
componentes discretos.

1. **Minimalismo:** sin elementos visuales innecesarios.
2. **Claridad:** cada elemento tiene un propósito.
3. **Neutralidad:** los colores neutros dominan.
4. **Consistencia:** todos los módulos comparten el mismo lenguaje visual.
5. **Usabilidad:** las acciones importantes se encuentran rápido.
6. **Elegancia:** espacio, tipografía y proporción.
7. **Funcionalidad:** el diseño facilita el trabajo diario del personal de salud.

> **Regla principal:** no debe sentirse como un software médico tradicional, saturado de colores, bordes y
> tarjetas, sino como un producto SaaS moderno, limpio y profesional.

## 2. Color

Base neutra y un solo acento de marca, el azul. La jerarquía sale de diferencias sutiles entre superficies.

### 2.1 Paleta oficial

Los tokens viven en [`globals.css`](../../apps/web/app/globals.css). En los componentes se usa la clase del
token (`bg-card`, `text-muted-foreground`), nunca un hex.

| Token | Claro | Uso |
| --- | --- | --- |
| `background` | `#F4F4F5` | Fondo general, debajo de la barra lateral y la barra superior |
| `panel` | `#FFFFFF` | Panel principal de la página: títulos, acciones y tarjetas |
| `card` | `#FFFFFF` | Tarjetas, tablas, inputs, diálogos |
| `sidebar-accent` | `#E9E9EC` | Pestaña seleccionada; página actual en la ruta; hover de controles de la barra lateral |
| `foreground` | `#050505` | Texto principal y títulos |
| `muted-foreground` | `#5E6169` | Texto secundario, etiquetas, metadatos |
| `subtle-foreground` | `#6B6E76` | Texto de menor jerarquía: niveles anteriores de la ruta de navegación |
| `muted` | `#F4F4F5` | Hover, pistas de progreso, zonas hundidas |
| `border` | `#E8E8EB` | Bordes de tarjetas, divisores, separadores de tablas |
| `primary` | `#0040A8` | Botón principal, enlaces, elementos activos, foco |
| `secondary` / `accent` | `#D9E8FF` | Chips suaves, selecciones, resaltes (los dos son el mismo valor) |
| `accent-foreground` | `#072971` | Texto e íconos sobre `secondary` o `accent` |
| `trend` / `trend-soft` | `#45B35E` / `#EDFBDD` | Solo en el inicio: curva de tendencia y su halo |
| `progress-from` / `progress-to` | `#FBE4E7` / `#DDF1C8` | Solo en el inicio: bloque de avance |

**Color del logo:** uno solo, `--logo`: negro total en modo claro y blanco total en modo oscuro, símbolo y nombre. No lleva
los azules de la interfaz ni degradados.

### 2.2 Jerarquía de superficies

1. `background`: fondo de la aplicación.
2. `panel`: superficie de cada página.
3. `card`: tarjetas y componentes.
4. `sidebar-accent`: pestaña seleccionada y página actual en la ruta.
5. `muted`: interacción y hover.

No se inventan otros blancos o grises ni se agregan sombras para separar niveles.

### 2.3 Uso de `primary`

| Sí | No |
| --- | --- |
| Botón principal de la pantalla | Fondos de página, encabezados o barra lateral |
| Enlaces e indicadores de foco | Tarjetas o bloques decorativos |
| Íconos de acciones importantes | Todos los íconos |
| Selección que necesita énfasis | Botones secundarios |
| Progreso | Gradientes |

El azul destaca por contraste con los neutros: si todo es azul, deja de destacar.

### 2.4 Uso de `secondary` y `accent`

Resaltes suaves: chips informativos, elementos seleccionados, etiquetas, filtros activos. Siempre con texto e
íconos en `accent-foreground`. No sustituyen a `primary`.

### 2.5 Colores de estado

No son parte de la paleta de marca. Se usan solo para comunicar un estado, nunca como decoración ni para
diferenciar tarjetas o módulos. Texto de estado sobre su fondo suave, con **ícono y texto** además del color.

| Estado | Token | Claro (texto / fondo) | Se usa para |
| --- | --- | --- | --- |
| Neutro | `muted-foreground` / `muted` | `#5E6169` / `#F4F4F5` | Borrador, pendiente, sin iniciar |
| Información | `info` / `info-soft` | `#0040A8` / `#D9E8FF` | Confirmada, en consulta, en revisión |
| Aviso | `warning` / `warning-soft` | `#8A4B00` / `#FDF0DC` | En espera, por vencer, pago pendiente |
| Éxito | `success` / `success-soft` | `#17663F` / `#E3F4EA` | Finalizada, pagada |
| Error | `destructive` / `destructive-soft` | `#B42318` / `#FDE8E6` | Cancelada, no asistió, vencido, alergias |

Estados de cita:

| Estado | Color | Ícono (lucide) |
| --- | --- | --- |
| Programada | Neutro | `CircleDashed` |
| Confirmada | Información | `CircleCheck` |
| En espera | Aviso | `Clock` |
| En consulta | Información | `CircleDot` |
| Completada | Éxito | `CircleCheckBig` |
| Cancelada / No asistió | Error | `CircleX` |

### 2.6 Modo oscuro

Cada persona elige en **Configuración > Apariencia**: Sistema (por omisión), Claro u Oscuro. Se guarda
en este navegador con la cookie `theme` ([`lib/theme.ts`](../../apps/web/lib/theme.ts)) y el layout
raíz pone `class="light"` o `"dark"` en `<html>`; sin clase se sigue la preferencia del sistema.

Los tokens oscuros (`@variant dark` en `globals.css`) ya lo resuelven: un componente que solo usa tokens no
necesita nada más. El azul se aclara a `#7AA7FF` para conservar el contraste; es una excepción funcional a
la paleta.

## 3. Tipografía

Una sola familia, moderna y neutral: **Inter** (preferida), Geist o, como respaldo, System UI.

| Elemento | Tamaño | Peso |
| --- | --- | --- |
| Cifra principal de una tarjeta | 36–52 px | 500 |
| Heading 1 | 28 px (24 px en móvil) | 500 |
| Heading 2 | 22–24 px | 500 |
| Heading 3 | 18–20 px | 500 |
| Heading 4 | 16 px | 600 |
| Body | 14–15 px | 400 |
| Small | 12–13 px | 400 |
| Button | 14 px | 500 |
| Label | 13 px | 500 |

- Pocos tamaños; sin fuentes decorativas ni textos enormes.
- Títulos grandes y cifras en peso medio y con espaciado cerrado (`tracking-[-0.03em]`); semibold solo en títulos de 16 px o menos.
- Separación clara entre título y descripción.
- La jerarquía sale de tamaño, peso y contraste, no de colores llamativos.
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
| Badges | 6 px | `rounded-md` |
| Inputs, botones, pestañas, dropdowns | 10 px | `rounded-lg` |
| Tarjetas | 16 px | `rounded-xl` |
| Tarjetas del inicio | 24 px | `PANEL` |
| Modales | 20 px | `rounded-2xl` |
| Panel de contenido | 24 px | `rounded-3xl` |

**Sombras:** muy sutiles (`0 1px 3px rgba(0, 0, 0, 0.05)`) y solo en lo que flota: modales, dropdowns,
popovers y menús. En tarjetas y contenedores se prefieren el borde y la diferencia de superficie; la excepción es la
primera tarjeta del inicio.

## 6. Estructura de pantalla

**Barra lateral** (izquierda)

- Vidrio esmerilado: `bg-sidebar` translúcido con `backdrop-blur-2xl` sobre una luz difusa muy tenue (`accent` y
  `sidebar-glow`), sin borde en escritorio. Es el único efecto de este tipo permitido.
- Íconos minimalistas y texto en `muted-foreground`; el activo con fondo
  `card` (`sidebar-accent` en oscuro), sombra `shadow-xs` y texto `foreground`.
- Dos grupos con título en minúsculas: **Clínica** arriba y **Ajustes** al pie, sobre el nombre y rol de quien usa el sistema.
- Una sección con varias pantallas se despliega con su flecha y muestra sus subsecciones unidas por una línea
  (`sidebar-branch`); la sección en la que se está ya aparece abierta. Con la barra abierta se ocultan las pestañas
  de la página, que repiten lo mismo.
- Se contrae a solo íconos y se expande; la elección se guarda en la cookie `sidebar`.
- Escritorio (≥ 1024 px): completa o contraída. Tablet (768–1023 px): solo íconos. Móvil: panel desplegable.

**Obligatorio:** este es el marco de todas las vistas de la clínica. Lo pone `ClinicShell`; ninguna vista define el suyo.

**Encabezado:** discreto, dentro del panel, sin franja ni borde. Mismo ancho que el contenido. Primero el buscador de pacientes, a la izquierda
(menos en Pacientes, que tiene el suyo), y a la derecha una píldora con la agenda, el cambio entre claro y oscuro y la cuenta
(en móvil, solo la cuenta); debajo, la ruta de navegación, que en el inicio no se muestra. En la ruta, los niveles anteriores van en `subtle-foreground`
y la página actual en `text-foreground/80 font-medium` sobre `sidebar-accent` con `rounded-md`. Empieza con el ícono de
la sección y todo se separa con `ChevronRight`. No se muestran controles de módulos que aún no existen.

**Contenido:** fondo `background`, panel `panel`, superficies `card`; padding consistente y ancho flexible.
No todo va en tarjetas: un contenedor se usa solo si ayuda a organizar o separar información.

**Registro y configuración inicial:** tienen su propio marco (`OnboardingShell`), con las mismas superficies que la app.

- A la izquierda, sobre el fondo, la guía: qué incluye el registro o los pasos. El actual va en `card` con una barra `primary`;
  los que están listos cambian su ícono por una palomita sobre `secondary`. En tablet los pasos van en una fila arriba y en
  móvil solo se lee el nombre del actual.
- A la derecha, el panel con un solo paso: ícono, título, descripción y campos sueltos, sin tarjeta.
- Una sola fila de botones al pie (`StepActions`): Atrás a la izquierda; saltar y el botón principal a la derecha.
- Una pregunta que cambia lo que sigue se responde con tarjetas (`ChoiceCard`): la elegida lleva borde `primary` y su radio marcado.

**Acceso** (entrar, crear cuenta, invitación, tus clínicas): `AuthShell`, mitad marca y mitad panel.

- A la izquierda, el logo, el símbolo grande sobre sus líneas de construcción y nada más; en tablet y móvil solo queda el
  logo, arriba. Sigue el modo claro u oscuro.
- A la derecha, el contenido directo en el panel, sin tarjeta, y arriba el enlace para cambiar entre entrar y crear cuenta.
- Excepciones de estas pantallas: título de 48 px (36 px en móvil) y campos con solo línea inferior. No se usan en otras.
- El botón principal es el de la app, a todo el ancho y con el mismo alto y radio que los de Apple y Google.
- Los formularios son los de Clerk; su aspecto sale de `authAppearance`, igual para todos sus pasos.
- Con la sesión abierta Clerk no dibuja su formulario: toda pantalla que lo use lleva también `SignedInFallback`, que
  regresa a la app o, si no puede, ofrece reintentar y cerrar sesión. Nunca queda un panel vacío.

## 7. Componentes

### 7.1 Botones

| Tipo | Aspecto | Para | Variante en código |
| --- | --- | --- | --- |
| Primary | Fondo `primary`, texto blanco | La acción principal: nuevo paciente, agendar cita, guardar | `default` |
| Secondary | Fondo `card`, texto `foreground`, borde `border` | Acciones secundarias | `outline` |
| Ghost | Transparente, sin borde, texto `muted-foreground` | Acciones discretas | `ghost` |
| Danger | Fondo blanco o rojo muy suave, texto rojo | Acciones destructivas | `destructive` |

Radio de 10 px, peso 500, 36–40 px de alto. Nunca más de un primario en la misma sección.

> La variante `secondary` de shadcn es la azul suave. Para un botón secundario se usa `outline`.

### 7.2 Inputs y formularios

- Fondo `card`, borde `border`, 38–42 px de alto, radio de 10 px, foco en `primary`.
- Label siempre visible, placeholder en tono secundario, errores discretos.
- Campos relacionados agrupados con espacio y títulos pequeños.

### 7.3 Tarjetas

- Fondo `card`, borde `border`, padding de 16–24 px, radio de 16 px, sin sombras fuertes.
- Agrupan información relacionada; no hay una tarjeta por dato.

### 7.4 Tablas

- Encabezado con fondo `card` o `panel`, nunca de color. Texto de 13–14 px.
- Separadores horizontales discretos, sin bordes verticales. Filas cómodas, hover en `muted`. Una lista que es toda la
  pantalla va sin tarjeta ([Pacientes y Médicos](#10-módulos-clínicos)).
- Acciones al final de cada fila y paginación minimalista.

### 7.5 Badges y estados

Pequeños y discretos: fondo suave, texto con contraste suficiente, radio de 6 px. Los informativos y de
selección usan `secondary` con `accent-foreground`; los demás, los [colores de estado](#25-colores-de-estado).

### 7.6 Modales y diálogos

- Fondo `card`, borde suave, sombra discreta, radio de 20 px.
- Título claro, descripción breve y acciones al final. Tamaño contenido.
- Un formulario extenso va en página completa o panel lateral.

## 8. Iconografía

[Lucide](https://lucide.dev) (`lucide-react`) es la única biblioteca. Íconos outline de trazo uniforme
(`strokeWidth={1.75}`), de 16–20 px, en `muted-foreground`; `primary` solo para estados activos o acciones
destacadas. Nada detallado, multicolor o ilustrativo.

## 9. Dashboard

Prioriza citas del día, próximas consultas, pacientes pendientes, ingresos, pagos pendientes y actividad reciente.

- **Es el día a día.** Cuatro tarjetas en dos columnas (3 a 4): cuántas citas hay y cuántas faltan, tres cifras, a quién
  toca y una curva. Debajo, una sola fila con los pendientes y la lista de citas. El análisis completo vive en
  Reportes. Se actualiza solo mientras está a la vista.
- **Saludo** de 28 px, sin descripción, y un solo botón: **Nuevo**, en `foreground`, con las acciones rápidas del rol.
  Es la única pantalla con el botón principal en negro; en las demás sigue siendo `primary`.
- **Escala compacta:** texto de 14 px, títulos de tarjeta de 16 px, cifra principal de 36 px y las demás de 20–28 px;
  íconos de 16 px y controles de 36 px. En pantallas táctiles los controles crecen a 44 px (`pointer-coarse`).
- **Tarjetas** con radio de 24 px, borde apenas visible y padding de 20–24 px (`panel-styles.ts`). Solo la primera
  lleva sombra, muy difusa y sin borde. Una sola idea por tarjeta y un solo tipo de control en la esquina: el periodo
  (`PeriodSelect`) o botones redondos.
- **Periodo:** se elige por tarjeta, se guarda en la URL y cambia solo esa tarjeta.
- Cifras hermanas en recuadros `muted` de 20 px de radio (`TilesPanel`): etiqueta, cifra y contra qué se compara.
- Quien da consulta inicia la de su siguiente paciente desde ahí; es su acción principal y va en `primary`.
- Una cifra comparada dice siempre contra qué (`Delta`): flecha, cambio y periodo. Verde o rojo según convenga, no
  según suba o baje. Sin datos previos, se dice.
- **Colores propios del inicio:** `trend` y `trend-soft` para la curva y su halo; `progress-from` y `progress-to` para
  el avance. Son decorativos: ningún texto los usa ni significan un estado. No se usan en otras pantallas.
- En las demás gráficas, neutros con `primary` solo en la serie principal. Rojo y ámbar, solo para estados. Toda
  gráfica tiene sus cifras en texto o en una tabla para lectores de pantalla.
- **Evolución clínica** (`EvolutionChart`): una medición a la vez, con la separación real entre fechas y un eje que no
  parte de cero pero abarca al menos 5 % del valor, para no exagerar cambios mínimos. Las escalas van completas. El
  cambio se dice sin verde ni rojo: si es bueno o malo lo decide el profesional.

## 10. Módulos clínicos

La prioridad es la facilidad de uso y la rapidez, aun con mucha información en pantalla.

| Módulo | Reglas |
| --- | --- |
| **Pacientes** | Listado limpio, búsqueda visible, filtros discretos, lo importante a la vista, perfil por secciones |
| **Expediente** | Apartados y pestañas cuando convenga; jerarquía entre antecedentes, diagnósticos, tratamientos y notas; sin mostrar todo a la vez; identificación del paciente siempre visible |
| **Consultas** | Campos agrupados por contexto, secciones diferenciadas, acciones principales visibles, estado de guardado claro |
| **Agenda** | Calendario minimalista, divisiones suaves, eventos con colores de estado discretos, `primary` para selección y acciones, citas legibles |

**Lista de pacientes en detalle** (la de médicos sigue las mismas reglas; abajo, sus diferencias)

- **Sin marcos:** la tabla va directo sobre el panel, sin tarjeta; una línea muy tenue separa las filas. Bajo el título,
  cuántos pacientes o resultados hay.
- **Una sola fila de controles**, con fondo `muted` y sin borde: el buscador, con su botón adentro, y Filtros, que se abre en
  un menú y se aplica con un botón. El ícono, el texto y el botón del buscador van en fila, no encimados con `absolute`.
- **Filtros activos** a la vista, en chips `secondary` que se quitan uno por uno, y Quitar filtros. Uno inválido se avisa y
  no se aplica.
- **Fila:** fotografía redonda de 40 px o, si no hay, la inicial del apellido sobre `muted`; nombre en `foreground` (no en
  azul), con expediente y etiquetas debajo. Toda la fila abre la ficha y se resalta
  con esquinas de 10 px; el teléfono se puede seleccionar. Quien no abre fichas no ve resalte.
- **Estatus** en un chip con ícono: Activo (éxito, `CircleCheck`), Nuevo (información, `CirclePlus`) e Inactivo (neutro,
  `CircleX`). Se calcula, no se captura ([regla](../api/referencia.md#get-patients)).
- **Paginación** al centro, con el mismo control de flechas que la agenda; solo sale si hay más de una página.
- En móvil quedan paciente y estatus, con la edad junto al expediente y el teléfono bajo el estatus.

**Lista de médicos**

- Mismas filas, círculo, estatus y encabezado que la de pacientes. La cédula va bajo el nombre.
- Sin buscador ni filtros: los planes admiten hasta diez médicos y caben en una pantalla.
- El círculo lleva la inicial del nombre; todavía no se guarda la fotografía del médico.
- **Estatus:** Activo (éxito, `CircleCheck`), Ausente (neutro, `CircleMinus`) y Sin horario (aviso, `CircleAlert`). Se
  calcula, no se captura ([regla](../api/referencia.md#get-providers)).
- En móvil, la especialidad va bajo el nombre y la duración de la consulta bajo el estatus.

**Soporte**

- Preguntas por tema, sin tarjetas: el tema a la izquierda y sus preguntas a la derecha, separadas por una línea; en móvil, el
  tema arriba. Cada respuesta se despliega en su lugar.
- Cada rol ve solo lo que puede hacer. El contenido vive en [`support.ts`](../../apps/web/lib/support.ts): al cambiar una
  pantalla, un botón o un permiso se revisa ahí su respuesta.

**Agenda en detalle**

- **Sin marcos:** el calendario va directo sobre el panel, sin tarjeta. Solo hay líneas horizontales suaves (las horas o las
  semanas); nada de divisiones verticales. Los controles se distinguen por su fondo `muted`, no por un borde.
- Arriba, el periodo, la vista (Día, Semana, Mes y, si hay, Consultorios) y los filtros; abajo, el calendario. Es la única
  pantalla que se ensancha más que las demás.
- Junto al título va una hoja de calendario con la fecha (decorativa; no sale en móvil).
- Abre en la semana. En pantallas angostas, el día de hoy queda a la vista.
- **Cita:** fondo suave y translúcido del estado, sin borde, con el nombre en el color del estado y su ícono; la etiqueta
  completa aparece si cabe. Mientras su detalle está abierto lleva anillo `primary`.
- **Detalle de la cita:** el clic lo abre en un panel a la derecha (en móvil, desde abajo), en cualquier vista: paciente,
  estado, horario, médico, motivo y teléfono. Abajo, una acción principal a todo el ancho y las demás en dos
  columnas con ícono; cancelar va en `destructive` y pide confirmación. La página completa queda en "Cita completa".
- **Espacio libre:** en blanco; se revela al pasar el cursor o con el teclado. Con el dedo se ve siempre, discreto.
- **Hoy:** en semana, subrayado en `foreground`; en mes, el número en un círculo `primary`. La hora actual es una línea
  `foreground` de lado a lado con la hora en su columna.
- **Columna izquierda** (desde 1280 px, menos en mes), en dos tarjetas: el mes para saltar de fecha, con un punto en los días con citas, y las
  siguientes citas por atender.
- **Mes:** hasta tres citas por día (cuatro si solo sobra una) y "+N más", sin fondo: el ícono lleva el color del estado. El
  resto de la celda lleva a ese día. En móvil queda solo cuántas hay.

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

- Gradientes decorativos (salvo la luz difusa de la barra lateral y el avance y la curva del inicio), colores saturados en superficies grandes y sombras pronunciadas.
- Bordes excesivamente redondeados (salvo las tarjetas del inicio) y tarjetas para todo.
- Muchos colores en una pantalla, colores arbitrarios por módulo u otros tonos de azul sin razón funcional.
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
| Barra lateral y sus subsecciones | [`sidebar.tsx`](../../apps/web/app/(clinica)/sidebar.tsx) |
| Logo: símbolo, nombre o los dos (único lugar para cambiarlo, junto con [`icon.svg`](../../apps/web/app/icon.svg)) | [`logo.tsx`](../../apps/web/components/logo.tsx) |
| Pantallas de acceso | [`auth-shell.tsx`](../../apps/web/components/auth-shell.tsx) |
| Marco, título y botones del registro y la configuración inicial | [`onboarding-shell.tsx`](../../apps/web/components/onboarding-shell.tsx) |
| Opción o enlace en tarjeta | [`option-card.tsx`](../../apps/web/components/option-card.tsx) |
| Formulario en tarjeta o suelto en un paso | [`form-frame.tsx`](../../apps/web/components/form-frame.tsx) |
| Estilo y textos de Clerk | [`clerk-theme.ts`](../../apps/web/lib/clerk-theme.ts) |
| Encabezado de página | [`page-header.tsx`](../../apps/web/components/page-header.tsx) |
| Pestañas de sección | [`section-tabs.tsx`](../../apps/web/components/section-tabs.tsx) |
| Tarjetas del inicio | [`home-sections.tsx`](../../apps/web/app/(clinica)/home-sections.tsx), [`trend-panel.tsx`](../../apps/web/app/(clinica)/trend-panel.tsx) |
| Periodo de una tarjeta, botón Nuevo | [`period-select.tsx`](../../apps/web/app/(clinica)/period-select.tsx), [`quick-menu.tsx`](../../apps/web/app/(clinica)/quick-menu.tsx) |
| Cambio entre claro y oscuro | [`theme-toggle.tsx`](../../apps/web/components/theme-toggle.tsx) |
| Cambio contra otro periodo | [`delta.tsx`](../../apps/web/components/delta.tsx) |
| Gráfica de barras, curva de tendencia | [`bar-chart.tsx`](../../apps/web/components/bar-chart.tsx), [`trend-line.tsx`](../../apps/web/components/trend-line.tsx) |
| Mediciones de un paciente en el tiempo | [`evolution-chart.tsx`](../../apps/web/components/evolution-chart.tsx) |
| Citas por día de la semana y hora | [`hour-heatmap.tsx`](../../apps/web/components/hour-heatmap.tsx) |
| Estado de una cita | [`appointment-status.tsx`](../../apps/web/components/appointment-status.tsx) |
| Fotografía redonda o iniciales de una persona | [`person-avatar.tsx`](../../apps/web/components/person-avatar.tsx) |
| Fila de una lista que se abre completa | [`row-link.tsx`](../../apps/web/components/row-link.tsx) |
| Estatus de un paciente, de un médico | [`patient-status.tsx`](../../apps/web/components/patient-status.tsx), [`provider-status.tsx`](../../apps/web/components/provider-status.tsx) |
| Buscador con filtros en un menú | [`patient-search.tsx`](../../apps/web/app/(clinica)/pacientes/patient-search.tsx) |
| Panel lateral (detalle sin salir de la pantalla) | [`ui/sheet.tsx`](../../apps/web/components/ui/sheet.tsx); en la agenda, [`appointment-sheet.tsx`](../../apps/web/app/(clinica)/agenda/appointment-sheet.tsx) |
| Calendario por horas, mes, mes pequeño | [`calendar-grid.tsx`](../../apps/web/app/(clinica)/agenda/calendar-grid.tsx), [`month-grid.tsx`](../../apps/web/app/(clinica)/agenda/month-grid.tsx), [`mini-calendar.tsx`](../../apps/web/app/(clinica)/agenda/mini-calendar.tsx) |
| Error de carga | [`load-error.tsx`](../../apps/web/components/load-error.tsx) |
| Botones, inputs, tarjetas, tablas, diálogos | [`components/ui`](../../apps/web/components/ui) |

### Lista de verificación

- [ ] Usa el marco de la app y `PageHeader`.
- [ ] Un solo botón primario por sección.
- [ ] Solo tokens: ningún hex ni `text-gray-*` / `bg-blue-*`.
- [ ] Radios, tamaños y espaciado de este documento.
- [ ] Estados con ícono, texto y color.
- [ ] Estados vacío, de carga y de error.
- [ ] Se ve bien a 375, 768 y 1280 px, en claro y oscuro.
- [ ] Se puede usar con teclado y el foco se ve.

## 17. Objetivo

Medical OS transmite profesionalismo, confianza, simplicidad, modernidad, tecnología, seguridad y
organización. Se siente ligero y ordenado aun con mucha información, y destaca por su simplicidad,
consistencia, tipografía y espacio, no por color ni adornos.

**Menos elementos, mejor organización y mayor claridad.**
