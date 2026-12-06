# Lonelog for Obsidian - Solo TTRPG Journaling
[![Obsidian](https://img.shields.io/badge/Obsidian-Plugin-7C3AED?logo=obsidian)](https://obsidian.md/plugins)
[![version](https://img.shields.io/badge/version-1.6.4-blue.svg)](https://github.com/snifer/lonelog/releases)
[![license](https://img.shields.io/badge/license-0--BSD-green.svg)](LICENSE)
![GitHub Downloads](https://img.shields.io/github/downloads/Snifer/lonelog/total?logo)
[![Ko-fi](https://img.shields.io/badge/Ko--fi-Buy%20me%20a%20coffee-ff5f5f?logo=ko-fi&logoColor=white)](https://ko-fi.com/bastiondeldino)

Lee esto en Castellano: [README-es.md](README-es.md)

![Lonelog Obsidian Plug-in Logo](./assets/lonelog-obsidian-logo.png)

**Lonelog for Obsidian** streamlines your solo and group TTRPG journaling by bringing the [Lonelog notation](https://zeruhur.itch.io/lonelog) standard into your vault and extending it with the Partylog add-on for group-session notes. Focus on the story while keeping mechanics organized, visual, and fast.

## Main Features

### 1. Smart Notation System
Quickly insert Lonelog core symbols using the Command Palette or custom hotkeys:

- `@` Action
- `?` Oracle Question
- `d:` Dice Roll
- `->` Result
- `=>` Consequence
- `[Tag:Name|Attributes]` Entity tags for NPCs, locations, PCs, and more

### 2. Campaign and Session Management
- **Automatic headers** to create campaign and session structure instantly
- **Scene markers** with automatic scene numbering and optional context prompts
- **Code blocks** with `lonelog` rendering support

```lonelog
@ The character investigates
d: 1d6 -> 5
-> Something suspicious happens.
```

### 3. Interface and Highlighting
- **Syntax highlighting** in Live Preview and Reading Mode
- **Color customization** for every Lonelog token
- **Dedicated views** for progress, threads, scenes, combat, dungeon, and resources

### 4. Add-ons
- **Combat**: rounds, combat blocks, foe tracking (foe stats accumulate through an encounter)
- **Dungeon crawling**: room state tracking and dungeon status (`status:` / `exits:` room tags)
- **Resource tracking**: inventory with `×` counts and optional counts, and wealth per owner
- **Partylog**: group-session notation using ` ```partylog ` blocks and a dedicated Partylog dashboard
- **Card drawing** and **advanced dice notation**

### 5. Tag Rules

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

### 6. Shared Library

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

### 7. Campaigns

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

### 8. Other Features
- **Autocomplete** based on previously mentioned entities, library elements and earlier sessions
- **Internationalization** in English, Spanish and French
- **Public API v1** with JSON-friendly normalized outputs for external plugin integrations


## Installation

### BRAT
1. Install the BRAT plugin.
2. In BRAT settings, click `Add Beta Plugin`.
3. Enter `https://github.com/Snifer/lonelog`.
4. Enable Lonelog in `Settings -> Community Plugins`.

### Manual Installation
1. Clone or copy the release files into `.obsidian/plugins/lonelog/`.
2. Reload Obsidian.
3. Enable **Lonelog** in `Settings -> Community Plugins`.

### Community Plugins


## Upgrading

These changes affect how existing notes are read. The full list is in [`CHANGELOG.md`](./CHANGELOG.md).

- `HP-2` and similar tags now adjust an existing `HP` value, where before they were kept as a separate tag. A first mention with nothing to adjust is still kept as written.
- Foe, PC and ally stats in a combat block now accumulate, where before the latest tag replaced the earlier ones.
- A thread's `Open>Closed` now sets the state to `Closed`, and a bare mention or a `[#Thread:X]` reference no longer reopens a thread.
- The combined wealth total now adds owners up per currency. Before, the last `[Wealth:]` tag overwrote the others.
- `-tag` on a first mention is ignored, and `+tag` is stored without the `+`.

The library and campaigns are off until you list folders for them in the settings.

## Usage
1. Open any note.
2. Press `Ctrl/Cmd + P` to open the command palette.
3. Type `Lonelog` to see insertion and management commands.
4. Assign hotkeys in `Settings -> Hotkeys` for faster logging.

### Partylog add-on

Lonelog now includes an optional **Partylog** add-on for group-session notes.

Quick path:

1. Enable **Partylog add-on** in plugin settings.
2. Write Partylog notation inside fenced `partylog` code blocks.
3. Open **Partylog Dashboard** from the view selector or command palette.

Example:

````markdown
```partylog
@(Kael) Sneak past the guard
d(Kael): Stealth d20+5=8 vs DC 14 -> Fail
=> Kicks a bottle. Guard turns!
! Guard draws his blade and advances
```
````

Current Partylog dashboard tabs:

- Overview
- Scenes
- Threads
- Timeline
- Roster
- Recap

## Development

```bash
npm install
npm run dev
npm run build
```

## Public API

Lonelog exposes a public API v1 for interoperability with other Obsidian plugins through the plugin instance.

Example:

```ts
type LonelogApi = {
  apiVersion: "1";
  parse: {
    content(content: string): unknown;
    file(file: TFile): Promise<unknown>;
    isLonelogNote(target: TFile | string): Promise<boolean>;
  };
  tokenize: {
    line(line: string): unknown[];
    lines(lines: string[]): unknown[][];
  };
  settings: {
    get(): Record<string, unknown>;
  };
  views: {
    openDashboard(): Promise<void>;
  };
};

const lonelogPlugin = app.plugins.plugins["lonelog"] as { api?: LonelogApi } | undefined;

const api = lonelogPlugin?.api;
if (!api || api.apiVersion !== "1") return;

const parsed = api.parse.content("[N:Jonah|friendly]");
const tokens = api.tokenize.line("=> [N:Jonah|friendly]");

await api.views.openDashboard();
```

Current V1 scope:

- `adapters.content`
- `adapters.file`
- `adapters.activeFile`
- `capabilities.get`
- `addons.getStatus`
- `dungeon.*`
- `resources.*`
- `combat.*`
- `progress.*`
- `partylog.*`
- `info.get`
- `info.getModules`
- `info.getStabilityPolicy`
- `errors.codes`
- `errors.isLonelogApiError`
- `events.on/off/offref`
- domain events for progress/resources mutations
- write helpers for dungeon/partylog
- deeper inventory + structured partylog tag mutations
- combat write api + partial dungeon mutations
- fine-grained helper lookups
- json-friendly normalized outputs
- `parse.content`
- `parse.file`
- `parse.isLonelogNote`
- `parse.partylog.content`
- `parse.partylog.file`
- `parse.partylog.hasBlocks`
- `tokenize.line`
- `tokenize.lines`
- `settings.get`
- `views.open...`

The API reads exactly the text or file you give it: the shared library and campaigns are not applied to its output, while the tag rules are applied within that text. See "What the API reads" in the guide.

Full guide (English): [`lonelog-api.md`](./lonelog-api.md)

Full guide (Spanish): [`lonelog-api-es.md`](./lonelog-api-es.md)

API changelog: [`lonelog-api-changelog.md`](./lonelog-api-changelog.md)


## License

This plugin is licensed under the **0-BSD License**. See [LICENSE](LICENSE) for details.

The Lonelog notation system is © 2025-2026 Roberto Bisceglie, licensed under **CC BY-SA 4.0**.

## Support

If this project adds value to your gaming table, you can support the developer with a donation via PayPal or Ko-fi.

[![Donate](https://img.shields.io/badge/Donate-PayPal-blue.svg)](https://paypal.me/sniferl4bs)
[![Ko-fi](https://img.shields.io/badge/Ko--fi-Buy%20me%20a%20coffee-ff5f5f?logo=ko-fi&logoColor=white)](https://ko-fi.com/bastiondeldino)


## Credits


- **Developed by**: [Snifer](https://www.youtube.com/@BastiondelDinosaurio)
- **Lonelog System**: [Roberto Bisceglie](https://zeruhur.itch.io/lonelog)
