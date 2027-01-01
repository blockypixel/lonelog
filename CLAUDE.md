# BlockyLoneLog (Lonelog for Obsidian fork): notes for AI agents and contributors

Plugin id `blocky-lonelog`, name BlockyLoneLog: an AI-assisted fork of `Snifer/lonelog` (id `lonelog`) that installs alongside it. Keep view types prefixed `blocky-lonelog-`; the `lonelog`/`partylog` code-block languages and the notation stay as they are. Work goes straight to `master` (James prefers direct commits to PRs).

Obsidian plugin for the Lonelog solo-TTRPG notation. Spec: `github.com/lonelog/lonelog` (`docs/en/lonelog.md`, v1.7.0 when last read). The spec is CC BY-SA: do not paste its text or examples into this repo; write original ones.

## Commands (print summaries, not full logs: pipe to `tail` / `grep`)

- Typecheck: `npx tsc -noEmit -skipLibCheck`
- Test: `npx jest` (one file: `npx jest tests/<name>.test.ts`)
- Lint: `npx eslint src tests` (`npm run lint` lints the whole repo; both are clean)
- Build: `npm run build` (typecheck + esbuild). `main.js` is a build artifact and is git-ignored.
- Obsidian 1.12.7+ is required (`manifest.json`). Nothing has been tested in a real vault yet.

## Map

- `src/main.ts`: `LonelogPlugin` (registers views, commands, highlighters). `src/commands/`: `notation.ts`, `templates.ts` (modals), `frontmatter.ts`.
- `src/utils/parser.ts`: `NotationParser.parse(content, options)`. One-slot cache keyed by content + options (see `getOptionsCacheKey`). Options come from `getParserOptions` in `settings.ts`.
- `src/utils/partylog-parser.ts`: `PartylogParser` (group play), separate from the Lonelog parser.
- `src/utils/lonelog-tokenizer.ts`: `tokenizeLine(s)` feeds `editor-highlighter.ts` (CodeMirror) and `reading-highlighter.ts`.
- Dice and tables: `dice-roller.ts`, `advanced-dice-roller.ts`, `card-roller.ts`, `roll-manager.ts`, `table-resolver.ts`.
- Note edits from buttons: `progress-edit.ts` (Progress panel), `line-edits.ts` (reading-mode dice and cards). Pure text in, text out; call them inside `vault.process`.
- `src/utils/local-date.ts`: `localDateString()` for "today" (never `toISOString`, which is UTC).
- `src/utils/tag-rules.ts`: the tag accumulation engine (`applyTagChanges`). Pure, no imports.
- `src/library/registry.ts`: `LibrarySource` interface, the active-library slot and the campaign resolver. `library-index.ts`: shared library. `src/campaign/`: campaigns (`campaign-index.ts`, `campaign-overview.ts`).
- `src/ui/*-view.ts`: each view parses the active note with `getParserOptions(settings, file.path)`. `src/utils/autocomplete.ts`, `src/settings.ts`, `src/i18n/{en,es,fr}.ts`.
- Public API v1: `src/api.ts` puts it together and re-exports its types; import from there. `src/api/`: one file per module (`dungeon`, `resources`, `combat`, `progress`, `partylog`, `json`, `info`), `types.ts` (the contract), `files.ts` (note reads, and `mutateMarkdownFile`, the only way the API changes a note).
- Tests live in `tests/`. Anything importing settings, autocomplete or views needs the virtual `obsidian` mock (copy the header of `tests/library-index.test.ts`). Index tests use a small `FakeVault`.

## Design decisions (do not undo without asking)

- **Layering:** library, then earlier sessions in the campaign folder, then the note. Each session is parsed once from the state before it; notes are never concatenated, so line numbers stay the note's own. Seeding goes through `LibrarySource.getBase(kind, name)`; the parser takes `useLibrary` + `sourcePath`.
- **The public API never applies the library or campaigns.** It parses only the text it is given. Its contract is additive only: new fields and options are fine, changed shapes are not. When the API changes, update `lonelog-api.md`, `lonelog-api-es.md` and both API changelogs.
- **Tag rules:** a signed number adjusts only when a number with that label already exists, otherwise it stays literal (so `T-800` is safe). A first mention has nothing to remove or adjust. A bare thread mention or `[#Thread:X]` never resets state.
- **Inventory:** quantities are plain digits while parsing (the slot/container arithmetic needs that); `×` is restored at the end for items written with it. A plain first-mention word stays the quantity (`[Inv:Skeleton Key|unique]`, pinned by `tests/parser.test.ts`); once the item exists it is a property.
- **Wealth is per owner.** The flat `wealth` is the combined total. The API's wealth upsert must keep the owner.
- **Foes are never carried** between sessions; they restart from their library template (`Goblin 2` finds `Goblin`).
- Old spellings listed in the spec's Appendix E stay readable.

## Conventions

- UI strings go through `t()`; add keys to all of `en`, `es` and `fr` (the es/fr text is unreviewed by native speakers). The `obsidianmd` lint rule flags literal UI text: use a constant or `t()`.
- ESLint rejects needless type assertions. Prefer narrowing.
- README examples are executed by `tests/docs-examples.test.ts`. Change the README and that test together, in English and Spanish.
- Conventional commits, one concern per commit, straight to `master` and pushed (no feature branch, no PR). Never commit `main.js`.

## Workflow

1. Write or update tests with the change. Verify with typecheck, jest, lint and build.
2. For behaviour that matters, break it on purpose (a one-line mutation) and confirm a test fails. If none does, the test is missing.
3. Pushing needs a GitHub token. Without one, export commits with `git format-patch` and apply with `git am`.

## Backlog (rough order)

1. Try everything in a real vault (long campaign, mobile).
2. Views show carried-over elements from earlier sessions, not just the active note's.
3. Carry `tbl:` tables and slot layouts across sessions. Skip library folders when choosing campaign sessions.
4. `api.library.*` and `api.campaigns.*` (additive).
5. Spec gaps: `[N:Bandits×6]` count-in-name, `[R:5|guard room]` read as a description, the multi-line "reset" rule.
6. Table-name autocomplete, a "roll on table" picker, Partylog rolling with library tables.
7. Point the README's BRAT line at this repo.

## Releasing (follow exactly; skip exploration)

Tags and GitHub releases are created by the workflows, not by Claude (GitHub refuses them from Claude's sandbox). No need to inspect the manifest, tags or workflow files first: the commands below and CI validate them.

- **Stable:** on `master`, run `npm run release -- patch` (or `minor`, `major`, `X.Y.Z`). It bumps `package.json`, the lockfile, `manifest.json` and `versions.json`, and dates the CHANGELOG's `## [Unreleased]` section (fill it in if empty). Commit `chore(release): X.Y.Z` and push to `master` only when James has asked for the release in the thread: the push publishes it. `release.yml` sees the new manifest version on `master`, builds and publishes release `X.Y.Z` (it does nothing if that tag already exists).
- **Dev (BRAT):** a push to the `dev` branch publishes pre-release `X.Y.(Z+1)-dev.<run>` via `dev-release.yml`; nothing is committed. Pushing to `dev` needs James's say-so in the thread. Both workflows can also be started by hand from the Actions tab (`workflow_dispatch`).
- Report the Actions URL (`https://github.com/blockypixel/lonelog/actions`) and stop. If no run appears, Actions are disabled in the repo settings: tell James rather than debugging.

## Keeping sessions cheap

Read only the files you need, by name. Do not re-read a file you just wrote. Combine checks into one command and print only the result. Start a fresh session per task and reread this file, not the history.

- Big files: `parser.ts` (~2000), `settings.ts` (~1400), `partylog-parser.ts` (~1100). `grep -n` for the symbol, then read only that line range.
- Never read unless the task is about them: `package-lock.json`, `styles.css` (grep for the class), `CHANGELOG.md`, the `-es` docs, `src/i18n/es.ts` and `fr.ts` (add keys by mirroring `en.ts`).
- Run one jest file while iterating; run the full suite once at the end.
