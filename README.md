# BlockyLoneLog: Lonelog for Obsidian
[![Obsidian](https://img.shields.io/badge/Obsidian-Plugin-7C3AED?logo=obsidian)](https://obsidian.md/plugins)
[![release](https://img.shields.io/github/v/release/blockypixel/lonelog?sort=semver)](https://github.com/blockypixel/lonelog/releases)
[![license](https://img.shields.io/badge/license-0--BSD-green.svg)](LICENSE)
![GitHub Downloads](https://img.shields.io/github/downloads/blockypixel/lonelog/total?logo)
Lee esto en Castellano: [README-es.md](README-es.md)

![Lonelog Obsidian Plug-in Logo](./assets/lonelog-obsidian-logo.png)

**BlockyLoneLog** streamlines your solo and group TTRPG journaling by bringing the [Lonelog notation](https://zeruhur.itch.io/lonelog) standard into your vault and extending it with the Partylog add-on for group-session notes. Focus on the story while keeping mechanics organized, visual, and fast.

## About this fork

BlockyLoneLog is an **AI-assisted fork** of [Lonelog for Obsidian](https://github.com/Snifer/lonelog) by [Snifer](https://www.youtube.com/@BastiondelDinosaurio). Most of the changes since the fork were written with Claude (an AI model) and reviewed by the maintainer. All credit for the original plugin goes to its authors; see [Credits](#credits).

It has its own plugin ID, `blocky-lonelog`, so it can be installed next to the original **Lonelog** without either replacing the other. If both are enabled, only one of them can render `lonelog` and `partylog` code blocks in Reading mode (whichever loads first), so in practice enable one at a time.

What this fork adds to the original:

- **[Tag rules](#tag-rules)** from Lonelog v1.7: write only what changed (`HP-2`, `-injured`, `old>new`) and NPCs, locations, PCs, foes and items keep the running total.
- **[Shared library](#shared-library):** keep NPCs, foes, rooms, items, purses, trackers and `tbl:` tables in library folders and use them from any note. Foe templates (`Goblin 2` starts from `Goblin`).
- **[Campaigns](#campaigns):** a folder of session notes where each session continues from the one before, with a campaign view.
- **Inventory and wealth** brought up to the resource add-on: quantities with `×`, item properties, and a separate purse per owner (`[Wealth:Kael|Gold 45]`).
- **Progress and rooms:** relative tracker changes (`[Clock:Suspicion+1]`) and the current dungeon room form (`status:+looted`, `exits:+N R3`).
- **Fixes:** panel links jump to the right line, and the combat tracker reads multi-line stat blocks.
- **Packaged releases for [BRAT](#brat)**, published automatically by GitHub Actions.

The full list is in [`CHANGELOG.md`](./CHANGELOG.md) (version 1.7.0 onward).

**Contents:** [About this fork](#about-this-fork) · [Features](#features) · [Installation](#installation) · [Quick start](#quick-start) · [Commands and views](#commands-and-views) · [Add-ons](#add-ons) · [Tag rules](#tag-rules) · [Shared library](#shared-library) · [Campaigns](#campaigns) · [Upgrading](#upgrading) · [Troubleshooting](#troubleshooting) · [Public API](#public-api) · [Development](#development)

## Features

- **Fast logging:** commands for every Lonelog symbol and tag, plus session, scene and campaign templates.
- **Dice and tables:** roll from the note with a 🎲 button or a command, including on your own random tables.
- **Highlighting** in the editor and in Reading mode, with a color setting for each token.
- **Live views** of threads, scenes, clocks, combat, dungeon rooms and resources, built from what you wrote.
- **State that adds up:** write only what changed (`HP-2`, `-injured`) and the plugin [keeps the total](#tag-rules).
- **[Shared library](#shared-library) and [campaigns](#campaigns):** reuse NPCs, foes and tables everywhere, and continue each session from the last.
- **Autocomplete** for names from the note, the library and earlier sessions.
- **English, Spanish and French** interface, and a [public API](#public-api) for other plugins.

## Installation

Requires Obsidian 1.12.7 or later.

> [!NOTE]
> The tag rules, shared library and campaigns are new and have not been tried in a real vault yet: back up your vault, or start with a test one.

### BRAT (recommended)

[BRAT](https://github.com/TfTHacker/obsidian42-brat) installs and updates plugins from GitHub releases.

1. In Obsidian, open `Settings -> Community Plugins`, search for **BRAT** (Obsidian42 - BRAT), install it and enable it.
2. Open the BRAT settings and click **Add Beta Plugin**.
3. Enter `blockypixel/lonelog` (or `https://github.com/blockypixel/lonelog`), choose the latest version and click **Add Plugin**.
4. Enable **BlockyLoneLog** in `Settings -> Community Plugins`.

BRAT checks for updates when Obsidian starts, or run **BRAT: Check for updates to all beta plugins** from the command palette.

**Coming from the original Lonelog plugin?** BlockyLoneLog lives in its own folder, `.obsidian/plugins/blocky-lonelog/`, with its own settings. The first time it loads, it copies your Lonelog settings if it finds them; the original plugin's folder is not changed. Disable the original **Lonelog** before enabling this one. Your notes need no changes. Hotkeys are tied to a plugin's ID, so set them again, and reopen any side panels.

### Build from source

You need [Git](https://git-scm.com) and [Node.js](https://nodejs.org) 22.

```bash
git clone https://github.com/blockypixel/lonelog.git
cd lonelog
npm ci
npm run build
```

1. Create the folder `.obsidian/plugins/blocky-lonelog/` in your vault.
2. Copy `main.js`, `manifest.json` and `styles.css` into it.
3. Reload Obsidian and enable **BlockyLoneLog** in `Settings -> Community Plugins`.

### Manual install

Download `main.js`, `manifest.json` and `styles.css` from the [latest release](https://github.com/blockypixel/lonelog/releases/latest), put them in `.obsidian/plugins/blocky-lonelog/` in your vault, reload Obsidian and enable **BlockyLoneLog**.

### Community Plugins

BlockyLoneLog is not in Obsidian's plugin browser. The **Lonelog** listed there is the original plugin, which has a different ID (`lonelog`), so installing or updating it does not touch this fork.

## Quick start

1. Create a note and paste this in:

   ````markdown
   ## Session 1
   ### S1 *Old mill, dusk*

   ```lonelog
   @ Search the mill for the missing courier
   d: 2d6
   => A bloodstained satchel. [Thread:Missing courier|Open]

   ? Is anyone still here?
   -> Yes, but they are scared
   => [N:Jonah|HP 8|wary] steps out. [Clock:Nightfall 1/4]

   @ Talk him down
   => [N:Jonah|wary>friendly] saw riders heading north. [Clock:Nightfall+1]
   ```
   ````

2. Click the 🎲 button on the `d:` line to roll. The result is written into the note.
3. Press `Ctrl/Cmd + P` and run **Show lonelog dashboard**. It lists Jonah as `HP 8, friendly`, the open thread and Nightfall at `2/4`.

The symbols:

| Symbol | Meaning |
|---|---|
| `@` | Action: what your character does |
| `?` | Question for the oracle |
| `d:` | Dice roll |
| `->` | Result of a roll or question |
| `=>` | Consequence: what happens in the story |
| `[N:Jonah\|friendly]` | Tag: something to keep track of. `N` is an NPC; see [Tag rules](#tag-rules) for other kinds |

Notation goes inside `lonelog` code blocks. To highlight it and roll dice in ordinary paragraphs too, turn on **Enable global notation** in the plugin settings and reload Obsidian.

For the notation itself, see the [Lonelog guide](https://zeruhur.itch.io/lonelog).

## Commands and views

Type `Lonelog` in the command palette to see every command, and assign hotkeys in `Settings -> Hotkeys`. Good ones to start with:

| Command | Use it to |
|---|---|
| **Insert action sequence** | Add an action, roll and consequence together |
| **Insert oracle sequence** | Add a question, answer and consequence together |
| **Roll dice on current line** | Roll without the mouse |
| **Insert session header**, **Insert scene marker** | Structure the note; scenes are numbered for you |
| **Toggle code block wrapper** | Wrap the notation in a `lonelog` block |
| **Initialize lonelog properties (YAML)** | Add campaign properties to the note |
| **Show lonelog dashboard** | See the whole note at a glance |
| **Open lonelog view selector** | Choose another view; the ribbon icon does the same |

Templates, colors, dice output and language are all in **Settings → Lonelog**.

## Add-ons

Each add-on has a switch in **Settings → Lonelog → Add-ons**, and all are off by default.

| Add-on | What it covers |
|---|---|
| **Combat** | Rounds, `[COMBAT]` blocks and foe tracking |
| **Dungeon crawling** | Room tracking and dungeon status, with `status:` and `exits:` room tags |
| **Resource tracking** | Inventory, and wealth per owner |
| **Partylog** | Group-session notes, with their own dashboard |
| **Card drawing** | Standard and tarot draws: `d: draw`, `d: tarot` |
| **Advanced dice notation** | Exploding dice, drop lowest, advantage |

### Partylog

With the add-on enabled, write group-session notes in `partylog` code blocks:

````markdown
```partylog
@(Kael) Sneak past the guard
d(Kael): Stealth d20+5=8 vs DC 14 -> Fail
=> Kicks a bottle. Guard turns!
! Guard draws his blade and advances
```
````

Run **Show partylog dashboard** to open it. Its tabs are Overview, Scenes, Ledger, Timeline, Roster and Recap.

## Tag rules

Persistent elements accumulate: a later tag only says what *changed*, so you never restate everything. The same rules apply to NPC, location and PC tags, foe stats and inventory properties (Lonelog core spec, section 4.1).

| You write | What it does | Before → after |
|---|---|---|
| `captured` or `+captured` | adds a value | `friendly` → `friendly, captured` |
| `-injured` | removes a value | `friendly, injured` → `friendly` |
| `friendly>hostile` (also `->`, `→`) | replaces one value | `friendly` → `hostile` |
| `status:down` | a category holds one value; the new one replaces it | `status:alert` → `status:down` |
| `trait:+reckless`, `trait:-curious` | adds or removes one entry of a list | `trait:friendly,curious` → `trait:friendly,curious,reckless` |
| `HP 6` | sets a number | `HP 8` → `HP 6` |
| `HP-2`, `HP+3`, `hp +2` | adjusts a number | `HP 8` → `HP 6` |
| `charges-1` | adjusts the current value of `N/M` and keeps the maximum | `charges 2/5` → `charges 1/5` |
| `×4` | sets a count | `×12` → `×4` |
| `×-1`, `×+2` | adjusts a count | `×12` → `×11` |

A few details:

- A signed number only adjusts when there is already a number with that label. Otherwise it is kept as written, so a tag such as `T-800` is never turned into arithmetic.
- A number inside a stat list is adjusted in place: `HP-2` turns `stat: HP 8, Stress 2` into `stat: HP 6, Stress 2`.
- A first mention has nothing to remove or adjust, so `-tag` on something new is ignored and `+tag` is stored without the `+`.
- Matching is case-insensitive (`hp +2` finds `HP 8`), and the label keeps the spelling it was first written with.

The other element types follow the same idea, each with its own shape:

| Element | Syntax | Notes |
|---|---|---|
| **Thread** | `[Thread:Escape\|Open]`, `[Thread:Escape\|Open>Closed]` | A thread has one state; a new state replaces it. A bare mention or a `[#Thread:Escape]` reference leaves it alone. |
| **Room** | `[R:4\|status:active\|storage room, dusty shelves\|exits:S R2, E R5]` | `status:+looted`, `status:-looted` and `exits:+N R3` edit the lists. Fields can come in any order; the description may contain commas. The older positional form `[R:1\|cleared\|library]` is still read. |
| **Clock / track / timer** | `[Clock:Suspicion 2/6]`, `[Track:Escape 1/10]`, `[Timer:Dawn 5]` | `[Clock:Suspicion+1]`, `[Track:Escape +2]` and `[Timer:Dawn-1]` move the value. Inline `[Clock:A 1/6->2/6]` still works, and so does the older `[E:Name X/Y]`. A relative change needs a value to start from. |
| **Inventory** | `[Inv:Torch\|×4]`, `[Inv:Torch\|×-1]`, `[Inv:Torch\|×3>1]` | `×` counts set, adjust or replace. The older `[Inv:Torch\|3]` and `[Inv:Torch-1]` still work. |
| **Inventory, no count** | `[Inv:Short Sword\|rusty>repaired]`, `[Inv:Spare Torches\|where:cave mouth]`, `[Inv:Wand\|charges-1]` | The count is optional: a change written like a property change is one. On a first mention a plain word is still the quantity (`[Inv:Skeleton Key\|unique]`); once the item exists it is a property. |
| **Wealth** | `[Wealth:Kael\|Gold 45\|Silver 12]`, `[Wealth:Kael\|Gold+15]`, `[Wealth:Kael\|Gold 45→52]` | The name is the owner, so each character or fund has its own purse. The older owner-less `[Wealth:Gold 45]` still works, and joins the owner when a log has exactly one. |
| **Foe** | `[F:Skeletons\|×3\|HP 3 each\|pos:Close]`, then `[F:Skeletons\|×2]` | Stats accumulate within an encounter; every encounter starts fresh. |

## Shared library

Keep reusable reference material in one place instead of copying it into every session note.

**Set it up**

1. Create a folder for it, for example `Lonelog/Library`.
2. Open **Settings → Lonelog → Notation** and find the **Library** section at the bottom.
3. Enter the folder in **Library folders** (one per line). The **Library contents** line shows how many tables and elements were found. Changes to the box apply as you type.

**What you can put in it.** Write the tags in any note inside the folder, in the normal syntax. They do not need a code block:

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

**How it is used.** From any note you can roll a library table with `tbl: Forest Encounter d6`. For everything else you only reference the name: the note starts from the library's state, and your own tags are applied as changes on top.

```
[N:Jonah]               -> HP 10, friendly, blacksmith
[N:Jonah|dead]          -> HP 10, friendly, blacksmith, dead
[N:Jonah|-friendly]     -> HP 10, blacksmith
[N:Jonah|hp +2]         -> HP 12, friendly, blacksmith
[N:Jonah|hp -3]         -> HP 7, friendly, blacksmith
[Clock:Doom+1]          -> Doom 1/6
[Inv:Healing Potion|×-1] -> ×1, magical
[Wealth:Kael|Gold-8]    -> Gold 37
[F:Goblin 2|HP-3]       -> HP 4, AC 12   (inside a [COMBAT] block)
```

- **Precedence:** the current note wins over the library. A table defined in the note overrides a library table with the same name.
- **Names** are matched case-insensitively. Foes also match by template, so `Goblin 2` and `Thug A` start from the `Goblin` and `Thug` entries when there is no exact one, and every encounter starts from the template again.
- **Duplicates:** if two library files define the same name, the alphabetically first path wins, and the clash is listed in the settings.
- **Live:** the library updates as you create, edit, rename or delete files, and open views refresh.
- **Autocomplete** offers library names before you have mentioned them and inserts them as a bare name, so a library thread's state or tracker's value is not overwritten.
- **Not library elements:** slot layouts (`[Inv:Slot 1|...]`) and an owner-less `[Wealth:Gold 45]` purse.
- The **public API** still parses only the text you give it, so its output does not change.

## Campaigns

A campaign is a vault folder. Every Lonelog note in it is a session, read in file-name order. A session starts from what the sessions before it left, on top of the shared library, so you can write `[Inv:Torch|×-1]`, `[Clock:Dread+1]` or just `[N:Jonah]` without restating anything.

**Set it up.** In **Settings → Lonelog → Notation → Campaigns**, enter one folder per line in **Campaign folders**:

| Entry | Meaning |
|---|---|
| `Campaigns/Karn` | one campaign: that folder and everything under it |
| `Campaigns/*` | each subfolder of `Campaigns` is its own campaign |
| `*` | each top-level folder of the vault is its own campaign |

```
Campaigns/
  Karn/
    Overview.md        not a session (no Lonelog in it)
    Session 01.md
    Session 02.md
    Session 03.md
  Vale/
    Session 01.md
```

With `Campaigns/*` this gives two campaigns, Karn and Vale, which never share state. A note sitting directly in `Campaigns/` belongs to none.

**Sessions and order.** Every note in the folder that contains Lonelog is a session, including notes in subfolders. Order is by file name with numbers compared as numbers, so `Session 2` comes before `Session 10`. Name sessions so they sort in play order; zero-padded names like `Session 01` are the safest.

**What a session starts from.** What the campaign knew when the session began: NPCs, locations, PCs, threads, rooms, trackers, wealth purses and loose inventory items. The order of precedence is: this note, then earlier sessions, then the library.

| In | You write | The plugin shows |
|---|---|---|
| Session 01 | `[N:Jonah\|HP 10\|friendly]` `[Inv:Torch\|×4]` `[Clock:Dread 1/4]` | |
| Session 02 | `[N:Jonah\|hp -3\|-friendly]` `[Inv:Torch\|×-1]` `[Clock:Dread+1]` | |
| Session 03 | `[N:Jonah]` `[Inv:Torch\|×-1]` `[Clock:Dread+1]` | Jonah: `HP 7`, Torch: `×2`, Dread: `3/4` |

**Campaign view.** Run **Open campaign view** from the command palette. For the campaign the active note belongs to, it shows the sessions in order (click one to open it, the active one is highlighted) and what the campaign knows after the last session: open threads, party, NPCs (archived ones hidden when NPC archiving is on), locations, trackers, wealth and items.

**Good to know**

- The other views (dashboard, threads, scenes, combat, dungeon, progress, resources) still show the active note itself, but its values continue from the sessions before it. Autocomplete also suggests names from earlier sessions.
- Foes are not carried: every encounter starts again from its library template.
- Not carried yet: slot layouts (`[Inv:Slot 1|...]`) and `tbl:` tables defined in a session note. Put tables you want everywhere in the library.
- Keep your library folders outside your campaign folders, otherwise library notes that contain Lonelog would count as sessions.

## Upgrading

These changes affect how existing notes are read. The full list is in [`CHANGELOG.md`](./CHANGELOG.md).

- `HP-2` and similar tags now adjust an existing `HP` value, where before they were kept as a separate tag. A first mention with nothing to adjust is still kept as written.
- Foe, PC and ally stats in a combat block now accumulate, where before the latest tag replaced the earlier ones.
- A thread's `Open>Closed` now sets the state to `Closed`, and a bare mention or a `[#Thread:X]` reference no longer reopens a thread.
- The combined wealth total now adds owners up per currency. Before, the last `[Wealth:]` tag overwrote the others.
- `-tag` on a first mention is ignored, and `+tag` is stored without the `+`.

The library and campaigns are off until you list folders for them in the settings.

## Troubleshooting

| Problem | Check |
|---|---|
| Notation is not highlighted | It must be in a `lonelog` code block, unless **Enable global notation** is on. Reload Obsidian after changing highlighting settings. |
| No 🎲 button | **Enable dice roller** must be on in the settings. |
| A dungeon or resource command is missing | Enable that add-on. |
| A view is empty | Views read the active note: click into your session note. |
| A session starts from the wrong state | Sessions are read in file-name order. The [campaign view](#campaigns) shows the order in use. |

Found a bug? [Open an issue](https://github.com/blockypixel/lonelog/issues) with the notation you wrote, what you expected and what you got.

## Public API

Other Obsidian plugins can use BlockyLoneLog through its plugin instance:

```js
const api = app.plugins.plugins["blocky-lonelog"]?.api;
if (!api || api.apiVersion !== "1") return;

const parsed = api.parse.content("[N:Jonah|friendly]");
const tokens = api.tokenize.line("=> [N:Jonah|friendly]");

await api.views.openDashboard();
```

Version 1 can parse and tokenize notation, read and edit combat, dungeon, resource, progress and Partylog data, send events, and open views.

The API reads exactly the text or file you give it: the shared library and campaigns are not applied to its output, while the tag rules are applied within that text.

- Full guide: [English](./lonelog-api.md), [Spanish](./lonelog-api-es.md)
- [API changelog](./lonelog-api-changelog.md)

## Development

### Releases

`.github/workflows/release.yml` builds the plugin and publishes a GitHub release with `main.js`, `manifest.json` and `styles.css` attached as separate files, which is what BRAT downloads. It runs when a version tag is pushed (`1.8.0`, no `v` prefix, and it must match `manifest.json`), or when a push to `master` changes `manifest.json` to a version that has no release yet. `npm run release -- patch` (or `minor`, `major`) bumps every version file and dates the changelog. A push to the `dev` branch publishes a pre-release instead.

### Commands

After `npm ci`:

| Command | What it does |
|---|---|
| `npm run dev` | Rebuild `main.js` on every change |
| `npm run build` | Type-check and make a production build |
| `npm test` | Run the tests |
| `npm run lint` | Run ESLint |

To try changes live, clone the repository into a test vault's `.obsidian/plugins/blocky-lonelog/` folder and reload Obsidian after each build.

The examples in this README are checked by `tests/docs-examples.test.ts`, so update both together, along with [README-es.md](README-es.md). [CLAUDE.md](CLAUDE.md) has the code map, design decisions and backlog.

## License

This plugin is licensed under the **0-BSD License**. See [LICENSE](LICENSE) for details.

The Lonelog notation system is © 2025-2026 Roberto Bisceglie, licensed under **CC BY-SA 4.0**.

## Support

If this project adds value to your gaming table, you can support Snifer, the developer of the original plugin, with a donation via PayPal or Ko-fi.

[![Donate](https://img.shields.io/badge/Donate-PayPal-blue.svg)](https://paypal.me/sniferl4bs)
[![Ko-fi](https://img.shields.io/badge/Ko--fi-Buy%20me%20a%20coffee-ff5f5f?logo=ko-fi&logoColor=white)](https://ko-fi.com/bastiondeldino)

## Credits

- **BlockyLoneLog fork**: [Blocky Pixel](https://github.com/blockypixel), AI-assisted with Claude
- **Original plugin author**: Chris Hardiman
- **Lonelog for Obsidian developed by**: [Snifer](https://www.youtube.com/@BastiondelDinosaurio)
- **Lonelog System**: [Roberto Bisceglie](https://zeruhur.itch.io/lonelog)
