# Changelog de la API de Lonelog

Este archivo registra la API pública de Lonelog de forma independiente al changelog general del plugin.

## Sin publicar

### Agregado
- `resources.listWealthByOwner(content)` y un campo `wealthByOwner` en `resources.parseContent/parseFile` y en los documentos JSON de Lonelog, Partylog y Resources, para la riqueza por propietario (`[Wealth:Kael|Gold 45]`)
- `owner` opcional en `LonelogApiWealthTagInput` y `LonelogApiWealthCurrencyInput`
- Indicador opcional `fromLibrary` en entidades, hilos, salas, contadores, objetos, bolsas de riqueza y combatientes parseados. La API nunca lo establece: la biblioteca compartida y las campañas no se aplican a lo que parsea la API.

### Cambiado
- El ID del plugin ahora es `blocky-lonelog` (fork BlockyLoneLog), así que la instancia se obtiene con `app.plugins.plugins["blocky-lonelog"]`. `info.get()` devuelve el nuevo ID y nombre.
- Los resultados parseados siguen las reglas de acumulación de etiquetas de Lonelog v1.7 *dentro del texto parseado*. Las formas de los campos no cambian:
  - Etiquetas de entidades, estadísticas de enemigos/PJ/aliados y propiedades de inventario: `HP-2` / `hp +2` ajustan un número, `×-1` ajusta una cantidad, `old>new` reemplaza, `categoría:valor` reemplaza una categoría y `-etiqueta` quita. Un número con signo sin número que ajustar se conserva tal como está escrito.
  - Las estadísticas de combate ahora se acumulan durante un encuentro. Antes, la última etiqueta reemplazaba a las anteriores.
  - `Open>Closed` en un hilo fija el estado `Closed` (antes se guardaba como texto literal), y una mención sin estado o `[#Thread:X]` ya no lo devuelve a `Open`.
  - Progreso: `[Clock:Name+1]`, `[Track:Name +2]` y `[Timer:Name-1]` ahora mueven el valor actual (antes no se leían).
  - Salas: se lee la forma `status:` / `exits:`, además de la forma posicional antigua.
  - Inventario: se aplican las cantidades con `×` (`×-1`, `×+2`, `×3>1`) y la cantidad es opcional (`[Inv:Short Sword|rusty>repaired]`). Una cantidad escrita con `×` conserva su `×` en `quantity`.
- `wealth` es ahora el total combinado entre propietarios. Con un solo propietario, o con la forma antigua sin propietario, no cambia. Antes, el importe del último propietario sobrescribía los demás.
- `resources.mutate.upsertWealthInContent` / `upsertWealthInFile` reescriben solo la bolsa que se les indica (el `owner` dado, o el propietario de la última etiqueta de riqueza). Antes se reescribía la última etiqueta de riqueza sin su propietario y con todas las monedas del contenido.
- Cada mutador `...InFile` / `...ToFile` cambia ahora la nota en un solo paso (`vault.process`). Dos llamadas simultáneas surten efecto, y se conserva el texto escrito mientras una llamada espera. Antes, la última escritura podía perder el otro cambio.

## v1.6.1

### Agregado
- API pública inicial v1 expuesta mediante `plugin.api`
- APIs base de parsing, tokenización, settings y apertura de vistas
- `capabilities.get()` para descubrimiento machine-readable de features
- `info.get()`, `info.getModules()` y `info.getStabilityPolicy()`
- Contrato público de errores con códigos estables
- Sistema público de eventos para hooks generales y de mutación de dominio
- Módulos de API para Dungeon, Resources, Combat, Progress y Partylog
- Salidas JSON-friendly para Lonelog, Partylog, Dungeon, Resources, Combat y Progress
- Capa unificada de adapters:
  - `adapters.content(...)`
  - `adapters.file(...)`
  - `adapters.activeFile()`
- Helpers finos de lectura:
  - `progress.getLatestTrack(...)`
  - `dungeon.getLatestRoom(...)`
  - `partylog.getOpenThreads(...)`
  - `partylog.getActiveGoals(...)`
  - `partylog.getPartyResource(...)`
- Write API para Progress
- Write API profunda para Resources
- Write API parcial para Dungeon
- Write API parcial expandida para Combat con targeting por encounter y update/remove de combatants
- Write API parcial expandida para Partylog con targeting por bloque y upserts estructurados

### Notas de estabilidad
- `progress` y `resources` se consideran **completos para el alcance v1**
- `dungeon`, `combat` y `partylog` siguen siendo **parciales** y se espera que crezcan en la próxima iteración de la API
- `parse`, `json`, `tokenize`, `info`, `capabilities`, `settings`, `views` y `adapters` son superficies públicas de lectura/soporte, no de escritura

### Dirección de migración recomendada
- Prioriza `json.*` para consumo externo serializado
- Prioriza `adapters.*` para integraciones centradas en nota
- Preferí capability checks antes que suposiciones basadas en strings de versión
