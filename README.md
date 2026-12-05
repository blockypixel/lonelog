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
- **Combat**: rounds, combat blocks, foe tracking
- **Dungeon crawling**: room state tracking and dungeon status
- **Resource tracking**: inventory and wealth management
- **Partylog**: group-session notation using ` ```partylog ` blocks and a dedicated Partylog dashboard
- **Card drawing** and **advanced dice notation**

### 5. Shared Library

Keep reusable reference material in one place instead of copying it into every session note. In **Settings → Notation → Library**, list one or more vault folders (e.g. `Lonelog/Library`). Notes inside them can define:

- **Tables**: write `tbl:` tables with the normal syntax, then roll them from any note with `tbl: Forest Encounter d6`. A table in the current note takes priority over a library table with the same name.
- **Elements**: NPCs, locations, PCs, threads, foes, rooms, inventory items, wealth purses (one per owner) and clocks/tracks/timers. In a session note you only reference the name: the note starts from the library's state and your tags are applied as changes on top.

```
Library note:   [N:Jonah|HP 10|friendly|blacksmith]

[N:Jonah]            -> HP 10, friendly, blacksmith
[N:Jonah|dead]       -> HP 10, friendly, blacksmith, dead
[N:Jonah|-friendly]  -> HP 10, blacksmith
[N:Jonah|hp +2]      -> HP 12, friendly, blacksmith
[N:Jonah|hp -3]      -> HP 7, friendly, blacksmith
```

Changes follow the Lonelog tag rules: a new value is added, `-value` removes, `old>new` replaces, `category:value` replaces the category, `HP 6` sets and `HP-2` / `HP +2` adjust a number, `×4` sets a count and `×-1` adjusts it.

Foes match by template, so a library `[F:Goblin|HP 7|AC 12]` is the starting point for `[F:Goblin 1]`, `[F:Goblin 2]` and so on, and each encounter starts from it again. Trackers advance with `[Clock:Doom+1]`. A library item such as `[Inv:Healing Potion|×2|magical]` is the starting point for `[Inv:Healing Potion|×-1]`, which leaves `×1` and keeps `magical`.

Library elements show up in autocomplete before you have mentioned them and are inserted as a bare name.

### 6. Campaigns

A campaign is a vault folder. Every Lonelog note in it is a session, read in file-name order (`Session 2` comes before `Session 10`). A session starts from what the sessions before it left (tags, counts, clocks, purses, thread states and rooms), on top of the shared library. So in session 3 you can write `[Inv:Torch|×-1]` or `[Clock:Dread+1]` or just `[N:Jonah]` without restating anything.

1. In **Settings → Notation → Campaigns**, list the campaign folder (e.g. `Campaigns/Karn`), or `Campaigns/*` to make each subfolder of `Campaigns` its own campaign.
2. Name the sessions so they sort in play order (`Session 01`, `Session 02`, ...). Notes without Lonelog in them (an overview, a map) are not sessions.
3. Run **Open campaign view** from the command palette for the campaign the active note belongs to: its sessions (click one to open it) and what the campaign knows after the last one: open threads, characters, locations, trackers, purses and items.

The order of precedence is: this note, then earlier sessions, then the library. Autocomplete suggests names from earlier sessions, inserted as a bare name. The other views still show the active note itself, but its values continue from the sessions before it. Foes start again from their library template in every encounter.

Not carried between sessions yet: slot layouts (`[Inv:Slot 1|...]`) and `tbl:` tables defined in a session note (use the library for tables you want everywhere).

### 7. Other Features
- **Autocomplete** based on previously mentioned entities
- **Internationalization** in English and Spanish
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
