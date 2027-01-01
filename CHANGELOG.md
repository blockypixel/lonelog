# Changelog

## [Unreleased]

### Fix

- **Dates**: "today" in `last_update`, `start_date` and the campaign, session and scene templates is your local date. It was the UTC date, a day behind each morning in Australia.
- **API**: two add-on calls that change the same note at once both take effect, and text you type while one is waiting is kept. Before, one of the edits could be lost without a message.

### Performance

- **Parser**: finding the line of a tag no longer rescans the note from the top, so long notes parse faster.

## [1.8.1] - 2026-12-30

### Fix

- **Progress panel**: the + and − buttons change the tracker you pressed. Before, they changed the first tracker of that type on the line, and did nothing for `[Clock:...]`, `[Clock:Name+1]` or `2/6->3/6`. A tracker carried over from the library or an earlier session is changed by adding `+1` or `-1` to its mention.
- **Dice**:
  - One expression can ask for at most 1000 dice, and the editor no longer rolls dice to decide whether to show the die icon, so a typo such as `9999999999d6` cannot hang Obsidian.
  - Rolling `? Raining? (d6=6)` keeps the closing bracket, `2d6>=7` keeps its target, and a `=> consequence` on the same line stays.
  - `d20>10` and `d20<10` are comparisons with the dice notation add-on off too, instead of adding 10 to the roll.
  - Only the dice count: numbers in the words around them are not added, and lines with no dice (`HP: 12`) get no die icon.
- **Reading mode**: with global notation on, a die or card button changes its own line, not the paragraph's first. If the line cannot be found in the note, nothing is changed.
- **Public API**: Partylog upserts keep the blank lines in a `partylog` block.
- **Shared library**: changing the amounts in a library purse refreshes open views.

## [1.8.0] - 2026-12-10

### Changed

- **Renamed to BlockyLoneLog**, an AI-assisted fork of Lonelog for Obsidian. The plugin ID is now `blocky-lonelog` (was `lonelog`), so it can be installed next to the original plugin and the two never replace each other. Notes need no changes.
  - BRAT and manual installs go to a new folder, `.obsidian/plugins/blocky-lonelog/`, with its own settings. On its first run the plugin copies the original Lonelog plugin's settings if the vault has them, without changing that folder. Hotkeys must be set again, and side panels reopened.
  - View types now start with `blocky-lonelog-` so they cannot clash with the original plugin's. A saved **Default view** setting is moved to the new name.
  - If the original plugin is enabled too, whichever loads first renders `lonelog` and `partylog` code blocks; the other now skips them instead of failing to load.
  - Public API: get the instance from `app.plugins.plugins["blocky-lonelog"]`.

### Fix

- **Combat tracker**: a foe, PC or ally written as a multi-line stat block (`[F:Wolf` then `| HP 7` lines, closed by `]`) is now read inside a `[COMBAT]` block. Before, the tracker skipped it, so a later one-line change such as `range:far` showed up as the foe's only tag.

## [1.7.0] - 2026-12-07

### Add

- **Campaigns**: a campaign is a vault folder. New **Campaign folders** setting (Notation tab): list a folder, or `folder/*` to make each subfolder its own campaign. Every Lonelog note in it is a session, read in natural file-name order, and a session starts from what the sessions before it left, over the shared library. Library, then earlier sessions, then the note itself. Carried: NPCs, locations, PCs, threads, rooms, trackers, wealth purses and loose inventory items. Not carried: foes (every encounter restarts from its library template), slot layouts and session-defined tables.
  - Each session is parsed once, from the state before it, so a note keeps its own line numbers and editing a session only rebuilds the sessions after it.
  - All views, and autocomplete, resolve a note against its campaign. Autocomplete offers names from earlier sessions and inserts them as a bare name.
  - New **Open campaign view** command: the campaign's sessions (click to open) and what it knows after the last one: open threads, party, NPCs (archived ones hidden when archiving is on), locations, trackers, purses and items.
- **Shared library**: New **Library folders** setting (Notation tab). Notes inside the listed vault folders hold reusable reference material that any note can use. The library updates live as files are created, edited, renamed or deleted, and open views refresh when it changes. A library element supplies the *starting state*; a note that mentions it starts from that state and applies its own tags as changes on top (`dead` adds, `-friendly` removes, `HP-3` adjusts, `HP:3` replaces). The public API's output is unchanged: it still parses a note's own content only.
  - **Tables**: define `tbl:` tables once and roll them from any note (roll command, live editor and reading mode). A table in the current note overrides a library table of the same name.
  - **Elements**: `[N:]`, `[L:]`, `[PC:]`, `[Thread:]`, `[F:]` foes, `[R:]` rooms, `[Inv:]` items, `[Wealth:Owner|...]` purses and `[Clock:]` / `[Track:]` / `[Timer:]` trackers. Slot layouts (`[Inv:Slot 1|...]`) are not library elements. Archive tags from the library (e.g. `dead`) apply to NPC archiving, and a note can undo them (`Jonah|-dead`). Lookup is case-insensitive.
  - **Foe templates**: foes also match by template, so `[F:Goblin 2]` and `[F:Thug A]` start from the library's `Goblin` and `Thug` (an exact entry wins). A bestiary note does not need `[COMBAT]` blocks. Every encounter starts from the template again.
  - **Autocomplete**: library elements appear in suggestions before the note mentions them, labelled "Library", and are inserted as a bare name, so a library thread's state or tracker's value is not overwritten.
  - Duplicate names across library files resolve alphabetically by path and are listed in settings.
- **Tag accumulation rules (core spec §4.1)** now apply to NPC, location and PC tags, foe stats and inventory properties:
  - Plain values add up; `-value` removes one; `old>new` (or `->`, `→`) replaces one; a leading `+` is optional.
  - `category:value` replaces what the category held; `category:+x` / `category:-x` edit a list.
  - Numbers are set or adjusted: `HP 6` sets, `HP-2`, `HP+3`, `hp +2` adjust. A number inside a stat list (`stat: HP 8, Stress 2`) is adjusted in place.
  - Counts: `×12` replaces, `×-1` / `×+2` adjust, `×3>1` sets.
  - A signed number only does arithmetic when there is a number to adjust, so tags such as `T-800` are left alone.
- **Inventory (resource add-on spec)**:
  - Counts written `×N` work like any count: `[Inv:Torch|×-1]` and `×+2` adjust, `×1` sets, `×3>1` / `×3→1` set it. A count written with `×` is still displayed with `×`.
  - The count is optional. A property change is recognised by how it is written, so `[Inv:Short Sword|rusty>repaired]`, `[Inv:Spare Torches|where:cave mouth]` and `[Inv:Wand|charges-1]` change properties and leave the count alone. On an item the log already tracks, a plain word (`[Inv:Short Sword|enchanted]`) adds a property.
  - Properties follow the core rules: `-x` removes, `old>new` replaces, `where:` / `owner:` are categories. `charges-1` spends one of `charges 2/5` and keeps the maximum (this also works for any `label N/M` tag, e.g. `HP 6/10`).
  - On a first mention, a plain word still stays the quantity (`[Inv:Skeleton Key|unique]`), as it always has.
- **Wealth per owner (resource add-on spec)**: `[Wealth:Kael|Gold 45]` names the owner, so each character or party fund is its own purse and several can coexist. Per currency, `Gold 45` sets, `Gold+15` / `Gold-8` adjust and `Gold 45→52` (also `->`, `>`) sets the new value, with the exact decimal arithmetic as before. In a log with exactly one named owner, an older owner-less `[Wealth:Gold 45]` is that owner's purse. The resources view shows one card per owner when there are several; a single purse looks as before.
  - Public API (additive): `listWealthByOwner`, `wealthByOwner` on the parse results and JSON documents, and an optional `owner` on the serialize/upsert inputs. See `lonelog-api-changelog.md`.
- **Progress trackers**: relative forms from the spec, `[Clock:Suspicion+1]`, `[Track:Escape +2]`, `[Timer:Dawn-1]`, advance or move back the tracker's current value.
- **Rooms**: the current dungeon add-on form (`[R:4|status:active|storage room|exits:S R2, E R5]`, `status:+looted`, `status:-looted`, `exits:+N R3`). The older positional form keeps working.
- **Documentation**: the README (English and Spanish) now has sections for the tag rules, the shared library, campaigns and upgrading, and the API guides (English and Spanish) have a "What the API reads" section and the parse-behaviour changes in their changelogs. Every example in the README is checked against the parser by `tests/docs-examples.test.ts`, so the docs cannot drift from the behaviour unnoticed.

### Changed

- `HP-2` and similar tags now adjust an existing `HP` value instead of being stored as a separate tag. A first mention with nothing to adjust is still kept as written.
- Foe, PC and ally stats now accumulate through an encounter instead of the latest tag replacing the earlier ones, so `[F:Goblin 1|HP 6|AC 12]` followed by `[F:Goblin 1|HP 0|dead]` keeps `AC 12`.
- A first mention applies the rules too: a leading `+` is dropped (`+captured` is `captured`) and `-tag` on something never seen is ignored.
- The combined `wealth` total now adds owners up per currency. Before, the last `[Wealth:]` tag's amount overwrote everyone else's, so `[Wealth:Kael|Gold 45]` followed by `[Wealth:Mira|Gold 10]` reported 10. The API's wealth upsert no longer drops an owner or writes one owner's currencies into another's tag.
- A thread's `Open>Closed` now sets the state to `Closed` (it used to store the literal text), and a bare mention or `[#Thread:X]` reference no longer resets a thread to `Open`.

## [1.6.6]

### Add

- **Advanced (Experimental) Settings Tab**: Added an opt-in **Advanced** section with an explicit experimental notice and summary of Obsidian-specific extensions outside core Lonelog notation:
  - **Custom session & scene rules**: Configure custom keywords and hashtags (e.g., `Session, Sesión, #session` and `Scene, Escena, #scene`), inline/metadata session dates, and optional `YYYY-MM-DD` date extraction on scene headers across the parser, syntax tokenizer, Dashboard, Scene Navigator, and Partylog views.
  - **NPC archiving by status tag**: Mark NPCs as dead/archived/retired via configurable status tags (`dead`, `archived`, `retired` by default), collapse or hide them across Dashboard, Thread Browser, and Partylog views, and exclude archived NPCs from `[N:` / `[#N:` autocomplete suggestions.
  - **Combat foe isolation**: Scope `[F:...]` autocomplete suggestions to the active `[COMBAT]` block around the cursor so foes from closed encounters do not leak stale stats.
- **Customizable Session & Scene Templates**: Added `Session header template` and `Scene marker template` settings in the Templates tab with reset-to-default buttons and `{{number}}`, `{{date}}`, `{{context}}`, and `{{cursor}}` placeholders.

### Bug Fixes & Enhancements

- Fix scene parser ignoring lowercase flashback suffixes such as `### S1a`.
- Add French (`fr`) to the interface language selector in settings (`en`, `es`, `fr`).
- Pass `ParserOptions` and live `settings-changed` refresh hooks to autocomplete and all sidebar views (`CombatTrackerView`, `SceneNavigatorView`, `ThreadBrowserView`, `ProgressTrackerView`, `DungeonStatusView`, `ResourceStatusView`, `DashboardView`, and `PartylogDashboardView`).

## [1.6.5]

### Add

- French locale, contributed by [@bayang](https://github.com/bayang).

### Bug Fixes & Enhancements

- Fix round counter not incrementing when `Rd#` markers are indented inside a `[COMBAT]` block (closes [#44](https://github.com/Snifer/lonelog/issues/44)).
- Fix `[N:Name]` NPC ally tags not appearing in the combat tracker; allies now display in the Party section (closes [#45](https://github.com/Snifer/lonelog/issues/45)).
- Fix dungeon room names showing a duplicate `R` prefix (e.g. `RRoomname`) in the dungeon status and dashboard views.
- Add support for valueless-max `[Track:Name X]` syntax; tracks without a `/max` now appear on the dashboard and progress panel displaying the current value only.
- Update moment library version

## [1.6.4]

### Bug Fixes & Refactoring

- Fix dice parsing when using negative modifiers and context tags (closes #42).
- Migrate DOM creation across all views and widgets to native Obsidian `createEl`, `createDiv`, and `createSpan` helpers.
- Fix unnecessary type assertions and ESLint configuration.

## [1.6.3]

### Bug Fixes

- Fix dice parsing bug where roll modifiers incorrectly matched context tags.

## [1.6.2]

### Public API v1 documentation and integration hardening

This patch release refines the first public Lonelog API with stronger external-integration helpers, deeper partial write support in Combat and Partylog, consolidated bilingual API documentation, and lint-safety fixes in the implementation.

### What Changed

- Added unified external integration adapters:
  - `api.adapters.content(...)`
  - `api.adapters.file(...)`
  - `api.adapters.activeFile()`
- Expanded JSON-friendly normalized outputs across all public gameplay domains so third-party consumers can rely on serializable snapshots consistently.
- Expanded Combat API with targeted encounter helpers:
  - `getEncounter(...)`
  - `getLatestEncounter(...)`
  - targeted add/update/remove combatant mutations
  - targeted round advancement and encounter closing helpers
- Expanded Partylog API with block-targeted and lifecycle-style mutations:
  - `getLatestBlockIndex(...)`
  - append entry/tag into a specific Partylog block
  - upsert helpers for goals, quests, factions, threads, and party resources
- Added new public mutation events for:
  - `combat-combatant-updated`
  - `combat-combatant-removed`
  - `partylog-tag-mutated`
- Consolidated API documentation into two primary files:
  - `lonelog-api.md` (English)
  - `lonelog-api-es.md` (Spanish)
- Expanded API documentation with:
  - real-world integration examples
  - snippets by consumer plugin type
  - formal mutation result contract
  - event payload shapes
  - clearer support labeling for complete vs partial write modules
- Added dedicated API changelog files:
  - `lonelog-api-changelog.md`
  - `lonelog-api-changelog-es.md`
- Hardened several implementation boundaries to eliminate unsafe-type lint warnings in API/editor/highlighter/parser-related files.

### Release Notes

- This is a **patch release** because it strengthens the already introduced API surface and its documentation without changing the main end-user workflow.
- The API remains version `v1`, but its integration story is now significantly clearer and safer for third-party plugin authors.

## [1.6.1]

### Public API v1 and Slot-Based Inventory Container Support

This patch release introduces the first public Lonelog API for interoperability with other Obsidian plugins and documents the new integration surface, while also crediting the new slot-based inventory container support feature contribution.

### What Changed

- Added the first **Lonelog Public API v1** exposed through the plugin instance for third-party Obsidian plugin integrations.
- Expanded the public API with Partylog parsing support, capabilities discovery, and an explicit public error contract for file-based operations.
- Added public API metadata (`info.get`) and reactive hooks/events for settings changes, note changes, and opened Lonelog views.
- Added dedicated add-on API modules for Dungeon, Resources, Combat, Progress, and Partylog, plus add-on status discovery through `addons.getStatus()`.
- Added the first public write layer for the API with serializer and mutation helpers for Progress and Resources, plus a dedicated write/mutation integration guide.
- Added domain mutation events for Progress and Resources, plus serializable list/get helpers for Dungeon, Resources, Combat, and Progress.
- Added module-level API metadata and a public stability/deprecation policy so integrators can reason about compatibility over time.
- Extended the write API to Dungeon and Partylog with room upserts, Partylog entry append helpers, and matching domain events.
- Expanded Resources with deeper inventory mutations (set, delta, property updates, slot moves) and expanded Partylog with structured tag write helpers plus new domain events.
- Added a first official Combat write API (create encounter, add combatant, advance round, close encounter) and expanded Dungeon with partial room mutation helpers for statuses and exits.
- Added fine-grained lookup helpers for lightweight integrations: latest room/track plus Partylog open threads, active goals, and party resource access.
- Added JSON-friendly normalized API outputs for Lonelog, Partylog, Dungeon, Resources, Combat, and Progress so external consumers can rely on consistent array/object snapshots instead of mixed Maps and richer native structures.
- Added `api.adapters.content/file/activeFile` as a unified integration layer for external plugins that want a single snapshot instead of orchestrating multiple API calls manually.
- Consolidated API documentation into `lonelog-api.md` (English) and `lonelog-api-es.md` (Spanish), including a formal support policy for full vs partial write API modules and next-version expectations.
- Expanded Combat write support with targeted encounter helpers (`getEncounter`, `getLatestEncounter`, targeted add/advance/close, combatant update/remove) and new combat mutation events.
- Expanded Partylog write support with block-targeted append helpers plus structured upserts for goals, quests, factions, party resources, and threads, together with a new mutation event for lifecycle-style updates.
- Expanded the API guides with real-world integration examples and consumer-plugin snippets, and added dedicated API changelog files for English and Spanish.
- Added public API methods for:
  - `parse.content`
  - `parse.file`
  - `parse.isLonelogNote`
  - `tokenize.line`
  - `tokenize.lines`
  - `settings.get`
  - `views.open...`
- Added dedicated API test coverage to validate the public contract.
- Added a new `lonelog-api.md` guide with usage examples and integration notes for plugin developers.
- Updated the English and Spanish READMEs to reference the new public API guide and the v1 contract.
- Added **[FEAT] Slot-based Inventory container support** by @AntonioMorenoRubio.

### Release Notes

- This is a **patch release** because it adds a first interoperability surface and documentation without changing the main user workflow or introducing a new end-user subsystem.
- The public API is intentionally small in v1 so future versions can expand safely without exposing unstable internals too early.

---

## [1.6.0]

### New Feature: Partylog Add-on for Group Session Notes

Added the first Partylog release inside the existing Lonelog plugin as an activable add-on for group-session notation, parsing, and dashboard-driven review.

### What Changed

- Added a new **Partylog add-on** toggle in plugin settings.
- Registered fenced `partylog` code blocks alongside `lonelog` blocks.
- Added syntax highlighting support for Partylog world events using `!`.
- Introduced a dedicated `PartylogParser` for extracting timeline, roster, and scene-aware dashboard data from Partylog notes.
- Added a new **Partylog Dashboard** with internal tabs for:
  - `Overview`
  - `Scenes`
  - `Threads`
  - `Timeline`
  - `Roster`
  - `Recap`
- Added Partylog-focused test coverage for tokenizer and parser behavior.
- Documented Partylog activation and usage in both English and Spanish READMEs.
- Updated plugin metadata and badges to version `1.6.0`.
- Fixed `version-bump.mjs` so new releases are added to `versions.json` by version key instead of incorrectly checking only `minAppVersion`.

### Release Notes

- This is a **minor release** because it adds a substantial new user-facing feature set rather than a small patch fix.
- Build and test artifacts should be regenerated in a fully enabled local environment before publishing the release bundle.

---

## [1.5.7]

### Inventory Parser Fixes: Bundles, Slot Updates, and Property Mutations

Fixed multiple inventory parsing issues so shorthand item updates, bundle notation, slot-based inventory, and item property mutations now behave consistently with the add-on manual.

### What Changed

- Normalized bundle notation in item names so forms like `[Inv:Arrow×20]` and `[Inv:Arrowx20]` register item `Arrow` with quantity `20`.
- Fixed shorthand inventory deltas so `[Inv:Torch+2]`, `[Inv:Torch +2]`, and `[Inv:Torch|+2]` follow the same update flow.
- Routed logical item updates such as `[Inv:Torch-1]`, `[Inv:Torch+2]`, `[Inv:Torch|0]`, and `[Inv:Torch|depleted]` through existing slot/container entries instead of creating duplicate root items.
- Added deterministic multi-slot consumption and update behavior when the same logical item exists in more than one slot.
- Fixed inventory property mutation semantics so `+prop`, `-prop`, `prop->new`, and `prop→new` now work for `[Inv:]` items just like entity tags.
- Ensured property mutations still apply on inventory lines that also include absolute quantities such as `[Inv:Short Sword|1|+enchanted]`.
- Aligned release metadata and documentation badges to version `1.5.7`.
- Closes #36.
- Closes #37.

---

## [1.5.6]

### Resource Tracking Fixes: Decimal Wealth and Slot-Based Inventory

Fixed two resource-tracking issues in the parser: decimal wealth deltas were truncating fractional values, and slot/container-based inventory entries could not be consumed through shorthand updates like `[Inv:Torch-1]`.

### What Changed

- Fixed `[Wealth:...]` delta parsing so decimal balances are preserved when applying signed updates such as `[Wealth:Bank -1]`.
- Reworked decimal arithmetic to stay compatible with the current ES6 TypeScript target without relying on `BigInt`.
- Extended `[Inv:...]` parsing so shorthand consumption can resolve item quantities nested inside slot/container entries such as `[Inv:Backpack 1|Torch×6]`.
- Added multi-slot consumption support using a deterministic first-mentioned-first-consumed strategy when the same item exists in more than one slot.
- Updated nested slot quantities to re-render correctly after consumption, including converting exhausted slots to `empty`.
- Aligned release metadata and documentation badges to version `1.5.6`.
- Closes #34.
- Closes #35.

---

## [1.5.5]

Support Obsidian version 1.12.7

## [1.5.4]

### Entity Merge Fix: Lonelog Threads PC State

Fixed entity tag merging so `Lonelog Threads` no longer drops previously known PC or NPC attributes when a later mention only updates one field.

### What Changed

- Updated the parser merge logic for repeated entity tags such as `[PC:...]`, `[N:...]`, and `[L:...]`.
- Changed partial entity updates to merge by attribute key instead of replacing the full tag list.
- Preserved existing values like `HIT`, `GRIT`, and `WILL` when a later tag only updates one field.
- Kept support for additive (`+`), removal (`-`), and replacement (`->`) tag update semantics.
- Added parser tests covering partial PC updates and attribute replacement behavior.
- `Lonelog Threads` now shows stable combined entity state across multiple mentions.
- Closes #32.
- Closes #33.

---

## [1.5.3]

### Compatibility Update: Obsidian API and Popout Windows

Repeated the compatibility adjustments from `1.5.2` as part of the latest release cycle, reflecting the changes that were made to metadata and UI behavior.

### What Changed

- Kept `minAppVersion` aligned with the current compatibility baseline used by the plugin.
- Preserved the Obsidian API compatibility adjustments around modern workspace and frontmatter helpers.
- Kept the popout window compatibility fixes based on `activeDocument`, element-owned documents, and window-scoped timers.
- Retained the settings tab rendering cleanup that avoids internal direct calls to `display()`.
- Registered this release as a follow-up compatibility update in the changelog.
- Documented the compatibility changes again under `1.5.3`.
- Kept the release history aligned with the latest metadata and implementation changes.

---

## [1.5.2]

### Compatibility Update: Obsidian API and Popout Windows

Updated the plugin metadata and UI code to match the Obsidian APIs already used by Lonelog, and improved compatibility with popout windows.

### What Changed

- Raised `minAppVersion` to `1.13.0` to match the current compatibility baseline for the Obsidian APIs used by the plugin, including `processFrontMatter`, `workspace.activeEditor`, and newer workspace helpers.
- Replaced direct `document` access with `activeDocument` or element-owned documents where needed, so overlays, settings rendering, and syntax highlighting behave correctly in popout windows.
- Replaced global `setTimeout()` calls with window-scoped timers for popout window safety.
- Removed internal direct calls to `display()` inside the settings tab implementation while keeping the `display()` override for backward compatibility with older Obsidian versions.

---

## [1.5.1]

### Performance Fix: IME and CJK Input Lag

Improved editor responsiveness when typing with IME-based keyboards such as Chinese, Japanese, and Korean input methods.

### What Changed

- Skipped expensive editor highlighting rebuilds while CodeMirror is in text composition mode.
- Prevented autocomplete from reparsing the full document during IME composition.
- Optimized autocomplete so a full Lonelog parse happens once per autocomplete session instead of on every query update while typing inside the same tag context.

### Result

- Reduced typing lag with IME composition.
- Lowered unnecessary parsing work in large notes.
- Improved responsiveness when editing Lonelog tags such as `[N:...]`, `[PC:...]`, `[Thread:...]`, and similar entities.

---

## [1.5.0]

### Syntax Highlighting Fix: Multi-line Entity Tags

Fixed syntax highlighting for multi-line bracket entities such as `PC`, `N`, and other Lonelog tags, so the tag scope is now preserved across lines in both the editor and reading view. (Reported by @loukaka in #30.)

**Before:**

Multi-line forms like:

```lonelog
[PC:Jonah
| trait: friendly, curious
| status: wounded
| stat: HP 8, Stress 2
]
```

were parsed correctly by the Lonelog engine, but the highlighter failed to keep the tag scope active across lines in the editor and reading mode.

**Now:**

- Highlighting is preserved from the opening `[` line through the closing `]`.
- Tokenization now supports multi-line tag context consistently in both editor highlighting and reading mode.

### Settings UI Redesign

Redesigned the Lonelog settings tab from a single long scrolling page into a **sidebar + content panel** layout for faster navigation as the plugin grows.

### What Changed

- Reorganized settings into 7 navigable sections:
  - `Interface`
  - `Notation`
  - `Templates`
  - `Colors`
  - `Dice`
  - `Add-ons`
  - `About`
- Moved syntax editor controls into `Interface`.
- Moved all highlighting color controls into a dedicated `Colors` panel.
- Added visible `Active` / `Inactive` badges for add-ons.
- Moved `About` to the end of the navigation.
- Added a version badge in the `About` panel using the plugin manifest version.


---

## [1.4.8]

### New Feature: Fractional Track Progress

Added support for fractional (decimal) values in track progress, enabling systems like **Ironsworn** that advance progress in partial steps instead of whole integers.

**Examples:**

```
[Track:Find who killed my uncle 1.5/10]
[Track:Bonds 0.25/4]
[Track:Vow 0.5/10]
```

Inline update syntax also supports fractional values:

```
[Track:Find who killed my uncle 0.5/10 ->1.5/10]
```

> Source: [Reddit feedback from an Ironsworn user](https://www.reddit.com/r/lonelog/comments/1shof87/comment/onx1ohc/)

---

### CI/CD & Repository Infrastructure

- **GitHub Actions Release Workflow Update (`release.yml`)**:
  - Configured the workflow to extract specific release notes from `CHANGELOG.md` to populate the GitHub Release body automatically.
  - Added build artifact attestation (`actions/attest-build-provenance`) for secure verification of generated files.
  - Ensured `CHANGELOG.md` presence validation before finishing builds.
