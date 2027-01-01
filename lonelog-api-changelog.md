# Lonelog API Changelog

This file tracks the public Lonelog API independently from the general plugin changelog.

## Unreleased

### Added
- Optional `fromLibrary` flag on parsed entities, threads, rooms, trackers, items, wealth purses and combatants. The API never sets it: the shared library and campaigns are not applied to what the API parses.
- `resources.listWealthByOwner(content)` and a `wealthByOwner` field on `resources.parseContent/parseFile` and on the Lonelog, Partylog and Resources JSON documents, for per-owner wealth (`[Wealth:Kael|Gold 45]`)
- Optional `owner` on `LonelogApiWealthTagInput` and `LonelogApiWealthCurrencyInput`

### Changed
- The plugin id is now `blocky-lonelog` (BlockyLoneLog fork), so get the instance from `app.plugins.plugins["blocky-lonelog"]`. `info.get()` reports the new id and name.
- Parsed results follow the Lonelog v1.7 tag accumulation rules *within the text being parsed*. Existing field shapes are unchanged:
  - Entity tags, foe/PC/ally stats and inventory properties: `HP-2` / `hp +2` adjust a number, `×-1` adjusts a count, `old>new` replaces, `category:value` replaces a category, and `-tag` removes. A signed number with no number to adjust is kept as written.
  - Combat stats now accumulate through an encounter. Before, the latest tag replaced the earlier ones.
  - A thread's `Open>Closed` sets the state to `Closed` (it used to be kept as literal text), and a bare mention or `[#Thread:X]` no longer resets it to `Open`.
  - Progress: `[Clock:Name+1]`, `[Track:Name +2]` and `[Timer:Name-1]` now move the current value (they were not read before).
  - Rooms: the `status:` / `exits:` form is read, as is the older positional form.
  - Inventory: `×` counts (`×-1`, `×+2`, `×3>1`) are applied, and the count is optional (`[Inv:Short Sword|rusty>repaired]`). A count written with `×` keeps its `×` in `quantity`.
- `wealth` is now the combined total across owners. With one owner, or the older owner-less form, it is unchanged. Previously the last owner's amount overwrote the others.
- `resources.mutate.upsertWealthInContent` / `upsertWealthInFile` rewrite only the purse they are asked to (the given `owner`, or the owner of the last wealth tag). Previously the last wealth tag was rewritten without its owner and with every currency in the content.
- Every `...InFile` / `...ToFile` mutator now changes the note in one step (`vault.process`). Two calls at once both take effect, and text typed while a call is waiting is kept. Before, the later write could drop the other change.

## v1.6.1

### Added
- Initial public API v1 exposed through `plugin.api`
- Core parsing, tokenization, settings, and view-opening APIs
- `capabilities.get()` for machine-readable feature discovery
- `info.get()`, `info.getModules()`, and `info.getStabilityPolicy()`
- Public error contract with stable error codes
- Public event system for general and domain mutation hooks
- Add-on API modules for Dungeon, Resources, Combat, Progress, and Partylog
- JSON-friendly outputs for Lonelog, Partylog, Dungeon, Resources, Combat, and Progress
- Unified adapters layer:
  - `adapters.content(...)`
  - `adapters.file(...)`
  - `adapters.activeFile()`
- Fine-grained read helpers:
  - `progress.getLatestTrack(...)`
  - `dungeon.getLatestRoom(...)`
  - `partylog.getOpenThreads(...)`
  - `partylog.getActiveGoals(...)`
  - `partylog.getPartyResource(...)`
- Write API for Progress
- Deep write API for Resources
- Partial write API for Dungeon
- Expanded partial write API for Combat with encounter targeting and combatant updates/removal
- Expanded partial write API for Partylog with block targeting and structured upserts

### Stability notes
- `progress` and `resources` are considered **complete for v1 scope**
- `dungeon`, `combat`, and `partylog` remain **partial** and are expected to grow in the next API iteration
- `parse`, `json`, `tokenize`, `info`, `capabilities`, `settings`, `views`, and `adapters` are public read/support surfaces, not write surfaces

### Recommended migration direction
- Prefer `json.*` for serialized external consumption
- Prefer `adapters.*` for note-centric integrations
- Prefer capability checks instead of version-string assumptions
