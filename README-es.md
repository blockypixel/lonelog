# Lonelog para Obsidian - Diario para Solo TTRPG
[![Obsidian](https://img.shields.io/badge/Obsidian-Plugin-7C3AED?logo=obsidian)](https://obsidian.md/plugins)
[![version](https://img.shields.io/badge/version-1.6.6-blue.svg)](https://github.com/blockypixel/lonelog/releases)
[![license](https://img.shields.io/badge/license-0--BSD-green.svg)](LICENSE)
![GitHub Downloads](https://img.shields.io/github/downloads/blockypixel/lonelog/total?logo)
[![Ko-fi](https://img.shields.io/badge/Ko--fi-Buy%20me%20a%20coffee-ff5f5f?logo=ko-fi&logoColor=white)](https://ko-fi.com/bastiondeldino)

Read this in English: [README.md](README.md)

![Lonelog Obsidian Plug-in Logo](./assets/lonelog-obsidian-logo.png)

**Lonelog para Obsidian** optimiza el registro de tus partidas de rol en solitario y en grupo integrando el estándar de [notación Lonelog](https://zeruhur.itch.io/lonelog) en tu bóveda y extendiéndolo con el add-on Partylog para sesiones grupales. Así puedes centrarte en la historia mientras mantienes las mecánicas organizadas, visibles y ágiles.

Este repositorio, [blockypixel/lonelog](https://github.com/blockypixel/lonelog), es un fork del plugin original, [Snifer/lonelog](https://github.com/Snifer/lonelog).

**Contenido:** [Funcionalidades](#funcionalidades) · [Instalación](#instalación) · [Primeros pasos](#primeros-pasos) · [Comandos y vistas](#comandos-y-vistas) · [Add-ons](#add-ons) · [Reglas de etiquetas](#reglas-de-etiquetas) · [Biblioteca compartida](#biblioteca-compartida) · [Campañas](#campañas) · [Actualización](#actualización) · [Solución de problemas](#solución-de-problemas) · [API pública](#api-pública) · [Desarrollo](#desarrollo)

## Funcionalidades

- **Registro rápido:** comandos para cada símbolo y etiqueta de Lonelog, además de plantillas de sesión, escena y campaña.
- **Dados y tablas:** tira desde la nota con un botón 🎲 o un comando, también en tus propias tablas aleatorias.
- **Resaltado** en el editor y en el modo lectura, con un ajuste de color para cada token.
- **Vistas en vivo** de hilos, escenas, relojes, combate, salas de mazmorra y recursos, creadas a partir de lo que escribes.
- **Un estado que se acumula:** escribe solo lo que cambió (`HP-2`, `-injured`) y el plugin [lleva la cuenta](#reglas-de-etiquetas).
- **[Biblioteca compartida](#biblioteca-compartida) y [campañas](#campañas):** reutiliza PNJ, enemigos y tablas en todas partes, y continúa cada sesión desde la anterior.
- **Autocompletado** de nombres de la nota, la biblioteca y las sesiones anteriores.
- Interfaz en **inglés, español y francés**, y una [API pública](#api-pública) para otros plugins.

## Instalación

Requiere Obsidian 1.12.7 o posterior.

> [!NOTE]
> Este fork todavía no tiene ninguna release empaquetada, así que por ahora [compílalo desde el código fuente](#compilar-desde-el-código-fuente). Las reglas de etiquetas, la biblioteca compartida y las campañas son nuevas y aún no se han probado en una bóveda real: haz una copia de seguridad de la tuya o empieza con una de prueba.

### Compilar desde el código fuente

Necesitas [Git](https://git-scm.com) y [Node.js](https://nodejs.org) 22.

```bash
git clone https://github.com/blockypixel/lonelog.git
cd lonelog
npm ci
npm run build
```

1. Crea la carpeta `.obsidian/plugins/lonelog/` en tu bóveda.
2. Copia en ella `main.js`, `manifest.json` y `styles.css`.
3. Recarga Obsidian y activa **Lonelog** en `Configuración -> Plugins comunitarios`.

### BRAT

BRAT instala a partir de una release empaquetada, así que esto funcionará cuando la [página de releases](https://github.com/blockypixel/lonelog/releases) tenga una con `main.js` adjunto.

1. Instala el plugin BRAT.
2. En la configuración de BRAT, pulsa `Add Beta Plugin`.
3. Ingresa `https://github.com/blockypixel/lonelog`.
4. Activa Lonelog en `Configuración -> Plugins comunitarios`.

### Plugins comunitarios

El **Lonelog** que aparece en el explorador de plugins de Obsidian es el plugin original, no este fork. Ambos usan el ID de plugin `lonelog`, así que una bóveda solo puede tener uno de los dos, y actualizar desde el explorador puede reemplazar este fork por el original.

## Primeros pasos

1. Crea una nota y pega esto:

   ````markdown
   ## Session 1
   ### S1 *Viejo molino, anochecer*

   ```lonelog
   @ Busco en el molino al mensajero desaparecido
   d: 2d6
   => Una bolsa manchada de sangre. [Thread:Mensajero desaparecido|Open]

   ? ¿Queda alguien aquí?
   -> Sí, pero tiene miedo
   => [N:Jonah|HP 8|receloso] sale a la luz. [Clock:Noche 1/4]

   @ Intento calmarlo
   => [N:Jonah|receloso>amistoso] vio jinetes hacia el norte. [Clock:Noche+1]
   ```
   ````

2. Haz clic en el botón 🎲 de la línea `d:` para tirar. El resultado se escribe en la nota.
3. Pulsa `Ctrl/Cmd + P` y ejecuta **Mostrar dashboard de Lonelog**. Muestra a Jonah como `HP 8, amistoso`, el hilo abierto y Noche en `2/4`.

La interfaz está en inglés por defecto; puedes cambiar el idioma en los ajustes del plugin.

Los símbolos:

| Símbolo | Significado |
|---|---|
| `@` | Acción: lo que hace tu personaje |
| `?` | Pregunta al oráculo |
| `d:` | Tirada de dados |
| `->` | Resultado de una tirada o pregunta |
| `=>` | Consecuencia: lo que ocurre en la historia |
| `[N:Jonah\|friendly]` | Etiqueta: algo que quieres seguir. `N` es un PNJ; consulta los demás tipos en [Reglas de etiquetas](#reglas-de-etiquetas) |

La notación va dentro de bloques de código `lonelog`. Para resaltarla y tirar dados también en párrafos normales, activa **Habilitar notación global** en los ajustes del plugin y recarga Obsidian.

Para la notación en sí, consulta la [guía de Lonelog](https://zeruhur.itch.io/lonelog).

## Comandos y vistas

Escribe `Lonelog` en la paleta de comandos para ver todos los comandos y asigna atajos en `Configuración -> Atajos de teclado`. Buenos comandos para empezar:

| Comando | Para qué sirve |
|---|---|
| **Insertar secuencia de acción** | Añadir acción, tirada y consecuencia juntas |
| **Insertar secuencia de oráculo** | Añadir pregunta, respuesta y consecuencia juntas |
| **Tirar dados en la línea actual** | Tirar sin usar el ratón |
| **Insertar encabezado de sesión**, **Insertar marcador de escena** | Estructurar la nota; las escenas se numeran solas |
| **Alternar bloque de código** | Envolver la notación en un bloque `lonelog` |
| **Inicializar propiedades Lonelog (YAML)** | Añadir propiedades de campaña a la nota |
| **Mostrar dashboard de Lonelog** | Ver toda la nota de un vistazo |
| **Abrir selector de vistas de Lonelog** | Elegir otra vista; el icono de la barra lateral hace lo mismo |

Las plantillas, los colores, el formato de los dados y el idioma están en **Ajustes → Lonelog**.

## Add-ons

Cada add-on tiene un interruptor en **Ajustes → Lonelog → Add-ons**, y todos están desactivados por defecto.

| Add-on | Qué cubre |
|---|---|
| **Combate** | Rondas, bloques `[COMBAT]` y seguimiento de enemigos |
| **Dungeon crawling** | Seguimiento de salas y estado de la mazmorra, con etiquetas de sala `status:` y `exits:` |
| **Recursos** | Inventario, y riqueza por propietario |
| **Partylog** | Notas de sesiones grupales, con su propio dashboard |
| **Cartas** | Robos de baraja estándar y tarot: `d: draw`, `d: tarot` |
| **Notación avanzada de dados** | Dados explosivos, descartar el menor, ventaja |

### Partylog

Con el add-on activado, escribe las notas de sesiones grupales en bloques de código `partylog`:

````markdown
```partylog
@(Kael) Sneak past the guard
d(Kael): Stealth d20+5=8 vs DC 14 -> Fail
=> Kicks a bottle. Guard turns!
! Guard draws his blade and advances
```
````

Ejecuta **Mostrar dashboard de Partylog** para abrirlo. Sus pestañas son Resumen, Escenas, Registro, Timeline, Roster y Recap.

## Reglas de etiquetas

Los elementos persistentes se acumulan: una etiqueta posterior solo dice lo que *cambió*, así que nunca tienes que repetirlo todo. Las mismas reglas valen para las etiquetas de PNJ, lugares y PJ, las estadísticas de enemigos y las propiedades del inventario (especificación de Lonelog, sección 4.1).

| Escribes | Qué hace | Antes → después |
|---|---|---|
| `captured` o `+captured` | añade un valor | `friendly` → `friendly, captured` |
| `-injured` | quita un valor | `friendly, injured` → `friendly` |
| `friendly>hostile` (también `->`, `→`) | reemplaza un valor | `friendly` → `hostile` |
| `status:down` | una categoría tiene un solo valor; el nuevo reemplaza al anterior | `status:alert` → `status:down` |
| `trait:+reckless`, `trait:-curious` | añade o quita una entrada de una lista | `trait:friendly,curious` → `trait:friendly,curious,reckless` |
| `HP 6` | fija un número | `HP 8` → `HP 6` |
| `HP-2`, `HP+3`, `hp +2` | ajusta un número | `HP 8` → `HP 6` |
| `charges-1` | ajusta el valor actual de `N/M` y conserva el máximo | `charges 2/5` → `charges 1/5` |
| `×4` | fija una cantidad | `×12` → `×4` |
| `×-1`, `×+2` | ajusta una cantidad | `×12` → `×11` |

Algunos detalles:

- Un número con signo solo ajusta cuando ya existe un número con esa etiqueta. Si no, se conserva tal como está escrito, así que una etiqueta como `T-800` nunca se convierte en una operación.
- Un número dentro de una lista de estadísticas se ajusta en su sitio: `HP-2` convierte `stat: HP 8, Stress 2` en `stat: HP 6, Stress 2`.
- Una primera mención no tiene nada que quitar ni ajustar, así que `-tag` sobre algo nuevo se ignora y `+tag` se guarda sin el `+`.
- No distingue mayúsculas (`hp +2` encuentra `HP 8`), y la etiqueta conserva la forma en que se escribió la primera vez.

Los demás tipos de elemento siguen la misma idea, cada uno con su forma:

| Elemento | Sintaxis | Notas |
|---|---|---|
| **Hilo** | `[Thread:Escape\|Open]`, `[Thread:Escape\|Open>Closed]` | Un hilo tiene un solo estado; uno nuevo reemplaza al anterior. Una mención sin estado o una referencia `[#Thread:Escape]` no lo cambia. |
| **Sala** | `[R:4\|status:active\|storage room, dusty shelves\|exits:S R2, E R5]` | `status:+looted`, `status:-looted` y `exits:+N R3` editan las listas. Los campos pueden ir en cualquier orden; la descripción puede llevar comas. La forma posicional antigua `[R:1\|cleared\|library]` sigue leyéndose. |
| **Reloj / pista / temporizador** | `[Clock:Suspicion 2/6]`, `[Track:Escape 1/10]`, `[Timer:Dawn 5]` | `[Clock:Suspicion+1]`, `[Track:Escape +2]` y `[Timer:Dawn-1]` mueven el valor. La actualización en línea `[Clock:A 1/6->2/6]` sigue funcionando, igual que la forma antigua `[E:Name X/Y]`. Un cambio relativo necesita un valor de partida. |
| **Inventario** | `[Inv:Torch\|×4]`, `[Inv:Torch\|×-1]`, `[Inv:Torch\|×3>1]` | Las cantidades `×` fijan, ajustan o reemplazan. Las formas antiguas `[Inv:Torch\|3]` y `[Inv:Torch-1]` siguen funcionando. |
| **Inventario, sin cantidad** | `[Inv:Short Sword\|rusty>repaired]`, `[Inv:Spare Torches\|where:cave mouth]`, `[Inv:Wand\|charges-1]` | La cantidad es opcional: un cambio escrito como cambio de propiedad lo es. En una primera mención, una palabra suelta sigue siendo la cantidad (`[Inv:Skeleton Key\|unique]`); cuando el objeto ya existe, es una propiedad. |
| **Riqueza** | `[Wealth:Kael\|Gold 45\|Silver 12]`, `[Wealth:Kael\|Gold+15]`, `[Wealth:Kael\|Gold 45→52]` | El nombre es el propietario, así que cada personaje o fondo tiene su propia bolsa. La forma antigua sin propietario `[Wealth:Gold 45]` sigue funcionando y se une al propietario cuando el registro tiene exactamente uno. |
| **Enemigo** | `[F:Skeletons\|×3\|HP 3 each\|pos:Close]`, luego `[F:Skeletons\|×2]` | Las estadísticas se acumulan dentro de un encuentro; cada encuentro empieza de nuevo. |

## Biblioteca compartida

Guarda el material de referencia reutilizable en un solo sitio, en lugar de copiarlo en cada nota de sesión.

**Configurarla**

1. Crea una carpeta para ella, por ejemplo `Lonelog/Library`.
2. Abre **Ajustes → Lonelog → Notación** y busca la sección **Biblioteca** al final.
3. Escribe la carpeta en **Carpetas de biblioteca** (una por línea). La línea **Contenido de la biblioteca** indica cuántas tablas y elementos se encontraron. Los cambios en el cuadro se aplican mientras escribes.

**Qué puedes poner.** Escribe las etiquetas en cualquier nota dentro de la carpeta, con la sintaxis normal. No necesitan un bloque de código:

```
tbl: Forest Encounter (d6)
  1-3: Wolves
  4-5: Bandits
  6: A talking owl

[N:Jonah|HP 10|friendly|blacksmith]
[F:Goblin|HP 7|AC 12]
[Thread:Find the heir|Active]
[Clock:Doom 0/6]
[Inv:Healing Potion|×2|magical]
[Wealth:Kael|Gold 45]
```

**Cómo se usa.** Desde cualquier nota puedes tirar en una tabla de la biblioteca con `tbl: Forest Encounter d6`. Para todo lo demás solo haces referencia al nombre: la nota parte del estado de la biblioteca y tus propias etiquetas se aplican encima como cambios.

```
[N:Jonah]               -> HP 10, friendly, blacksmith
[N:Jonah|dead]          -> HP 10, friendly, blacksmith, dead
[N:Jonah|-friendly]     -> HP 10, blacksmith
[N:Jonah|hp +2]         -> HP 12, friendly, blacksmith
[N:Jonah|hp -3]         -> HP 7, friendly, blacksmith
[Clock:Doom+1]          -> Doom 1/6
[Inv:Healing Potion|×-1] -> ×1, magical
[Wealth:Kael|Gold-8]    -> Gold 37
[F:Goblin 2|HP-3]       -> HP 4, AC 12   (dentro de un bloque [COMBAT])
```

- **Prioridad:** la nota actual gana a la biblioteca. Una tabla definida en la nota reemplaza a una tabla de la biblioteca con el mismo nombre.
- **Los nombres** no distinguen mayúsculas. Los enemigos también coinciden por plantilla: `Goblin 2` y `Thug A` parten de las entradas `Goblin` y `Thug` cuando no hay una exacta, y cada encuentro vuelve a empezar desde la plantilla.
- **Duplicados:** si dos archivos de la biblioteca definen el mismo nombre, gana la ruta que va primero alfabéticamente, y el conflicto aparece en los ajustes.
- **En vivo:** la biblioteca se actualiza cuando creas, editas, renombras o borras archivos, y las vistas abiertas se refrescan.
- El **autocompletado** ofrece los nombres de la biblioteca antes de que los menciones y los inserta solo con el nombre, para no sobrescribir el estado de un hilo ni el valor de un contador de la biblioteca.
- **No son elementos de biblioteca:** los diseños de ranuras (`[Inv:Slot 1|...]`) y una bolsa sin propietario `[Wealth:Gold 45]`.
- La **API pública** sigue parseando solo el texto que le das, así que su resultado no cambia.

## Campañas

Una campaña es una carpeta de la bóveda. Cada nota con Lonelog que contiene es una sesión, leída por orden de nombre de archivo. Una sesión parte de lo que dejaron las anteriores, sobre la biblioteca compartida, de modo que puedes escribir `[Inv:Torch|×-1]`, `[Clock:Dread+1]` o simplemente `[N:Jonah]` sin repetir nada.

**Configurarla.** En **Ajustes → Lonelog → Notación → Campañas**, escribe una carpeta por línea en **Carpetas de campaña**:

| Entrada | Significado |
|---|---|
| `Campaigns/Karn` | una campaña: esa carpeta y todo lo que contiene |
| `Campaigns/*` | cada subcarpeta de `Campaigns` es su propia campaña |
| `*` | cada carpeta de primer nivel de la bóveda es su propia campaña |

```
Campaigns/
  Karn/
    Overview.md        no es una sesión (no tiene Lonelog)
    Session 01.md
    Session 02.md
    Session 03.md
  Vale/
    Session 01.md
```

Con `Campaigns/*` esto da dos campañas, Karn y Vale, que nunca comparten estado. Una nota que esté directamente en `Campaigns/` no pertenece a ninguna.

**Sesiones y orden.** Cada nota de la carpeta que contiene Lonelog es una sesión, incluidas las de las subcarpetas. El orden es por nombre de archivo, comparando los números como números, así que `Session 2` va antes que `Session 10`. Nombra las sesiones para que se ordenen según el orden de juego; los nombres con ceros a la izquierda, como `Session 01`, son los más seguros.

**De qué parte una sesión.** De lo que la campaña sabía cuando empezó la sesión: PNJ, lugares, PJ, hilos, salas, contadores, bolsas de riqueza y objetos sueltos del inventario. El orden de prioridad es: esta nota, luego las sesiones anteriores, luego la biblioteca.

| En | Escribes | El plugin muestra |
|---|---|---|
| Session 01 | `[N:Jonah\|HP 10\|friendly]` `[Inv:Torch\|×4]` `[Clock:Dread 1/4]` | |
| Session 02 | `[N:Jonah\|hp -3\|-friendly]` `[Inv:Torch\|×-1]` `[Clock:Dread+1]` | |
| Session 03 | `[N:Jonah]` `[Inv:Torch\|×-1]` `[Clock:Dread+1]` | Jonah: `HP 7`, Torch: `×2`, Dread: `3/4` |

**Vista de campaña.** Ejecuta **Abrir vista de campaña** desde la paleta de comandos. Para la campaña a la que pertenece la nota activa, muestra las sesiones en orden (haz clic en una para abrirla; la activa aparece resaltada) y lo que la campaña sabe tras la última sesión: hilos abiertos, grupo, PNJ (los archivados se ocultan cuando el archivado de PNJ está activado), lugares, contadores, riqueza y objetos.

**Conviene saber**

- Las demás vistas (dashboard, hilos, escenas, combate, mazmorra, progreso, recursos) siguen mostrando la propia nota activa, pero sus valores continúan desde las sesiones anteriores. El autocompletado también sugiere nombres de sesiones anteriores.
- Los enemigos no se arrastran: cada encuentro vuelve a empezar desde su plantilla de la biblioteca.
- Todavía no se arrastran los diseños de ranuras (`[Inv:Slot 1|...]`) ni las tablas `tbl:` definidas en una nota de sesión. Pon en la biblioteca las tablas que quieras tener en todas partes.
- Mantén las carpetas de la biblioteca fuera de las carpetas de campaña; si no, las notas de la biblioteca que contengan Lonelog contarían como sesiones.

## Actualización

Estos cambios afectan a cómo se leen las notas existentes. La lista completa está en [`CHANGELOG.md`](./CHANGELOG.md).

- `HP-2` y etiquetas similares ahora ajustan un valor `HP` existente; antes se guardaban como una etiqueta aparte. Una primera mención sin nada que ajustar se sigue guardando tal como está escrita.
- Las estadísticas de enemigos, PJ y aliados dentro de un bloque de combate ahora se acumulan; antes la última etiqueta reemplazaba a las anteriores.
- `Open>Closed` en un hilo ahora fija el estado `Closed`, y una mención sin estado o una referencia `[#Thread:X]` ya no reabre un hilo.
- El total combinado de riqueza ahora suma los propietarios por moneda. Antes, la última etiqueta `[Wealth:]` sobrescribía a las demás.
- `-tag` en una primera mención se ignora, y `+tag` se guarda sin el `+`.

La biblioteca y las campañas están desactivadas hasta que indiques carpetas para ellas en los ajustes.

## Solución de problemas

| Problema | Comprueba |
|---|---|
| La notación no se resalta | Debe estar en un bloque de código `lonelog`, salvo que **Habilitar notación global** esté activado. Recarga Obsidian tras cambiar los ajustes de resaltado. |
| No aparece el botón 🎲 | **Activar lanzador de dados** debe estar activado en los ajustes. |
| Falta un comando de mazmorra o de recursos | Activa ese add-on. |
| Una vista está vacía | Las vistas leen la nota activa: haz clic en tu nota de sesión. |
| Una sesión parte de un estado incorrecto | Las sesiones se leen por orden de nombre de archivo. La [vista de campaña](#campañas) muestra el orden en uso. |

¿Has encontrado un error? [Abre un issue](https://github.com/blockypixel/lonelog/issues) con la notación que escribiste, lo que esperabas y lo que obtuviste.

## API pública

Otros plugins de Obsidian pueden usar Lonelog a través de la instancia del plugin:

```js
const api = app.plugins.plugins["lonelog"]?.api;
if (!api || api.apiVersion !== "1") return;

const parsed = api.parse.content("[N:Jonah|friendly]");
const tokens = api.tokenize.line("=> [N:Jonah|friendly]");

await api.views.openDashboard();
```

La versión 1 permite parsear y tokenizar notación, leer y editar datos de combate, mazmorra, recursos, progreso y Partylog, emitir eventos y abrir vistas.

La API lee exactamente el texto o archivo que le das: la biblioteca compartida y las campañas no se aplican a su resultado, mientras que las reglas de etiquetas sí se aplican dentro de ese texto.

- Guía completa: [inglés](./lonelog-api.md), [castellano](./lonelog-api-es.md)
- [Changelog de la API](./lonelog-api-changelog-es.md)

## Desarrollo

Después de `npm ci`:

| Comando | Qué hace |
|---|---|
| `npm run dev` | Recompila `main.js` con cada cambio |
| `npm run build` | Comprueba los tipos y genera la versión de producción |
| `npm test` | Ejecuta los tests |
| `npm run lint` | Ejecuta ESLint |

Para probar los cambios en vivo, clona el repositorio en la carpeta `.obsidian/plugins/lonelog/` de una bóveda de prueba y recarga Obsidian después de cada compilación.

Los ejemplos de este README se comprueban en `tests/docs-examples.test.ts`, así que actualiza ambos a la vez, junto con [README.md](README.md). [CLAUDE.md](CLAUDE.md) contiene el mapa del código, las decisiones de diseño y las tareas pendientes (en inglés).

## Licencia

Este plugin está bajo la licencia **0-BSD**. Consulta [LICENSE](LICENSE) para más detalles.

El sistema de notación Lonelog es © 2025-2026 Roberto Bisceglie y está licenciado bajo **CC BY-SA 4.0**.

## Soporte

Si este proyecto te aporta valor en tus mesas de juego, puedes apoyar a Snifer, desarrollador del plugin original, mediante PayPal o Ko-fi.

[![Donate](https://img.shields.io/badge/Donate-PayPal-blue.svg)](https://paypal.me/sniferl4bs)

## Créditos

- **Autor original del plugin**: Chris Hardiman
- **Desarrollo actual**: [Snifer](https://www.youtube.com/@BastiondelDinosaurio)
- **Sistema Lonelog**: [Roberto Bisceglie](https://zeruhur.itch.io/lonelog)
- **Filosofía de diseño**: Inspirado por el Valley Standard y las prácticas modernas de Solo TTRPG
