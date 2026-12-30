/**
 * Library index for Lonelog.
 *
 * A "library" is a set of vault folders whose notes hold reusable reference
 * material that any Lonelog note can use without redefining it:
 *
 *  - `tbl:` tables, rollable from any note.
 *  - Persistent elements: `[N:]`, `[L:]`, `[PC:]`, `[Thread:]`, `[F:]` foes,
 *    `[R:]` rooms, `[Inv:]` items and `[Clock:]` / `[Track:]` / `[Timer:]` trackers. A library
 *    element supplies the *starting state*; a note that mentions it starts from
 *    that state and applies its own tags as changes on top, using the normal
 *    Lonelog rules (`dead` adds, `-friendly` removes, `HP-3` adjusts, ...).
 *
 * Resolution order is always: current note > library.
 *
 * This module deliberately avoids runtime imports from "obsidian" so it can be
 * unit-tested with a fake vault.
 */

import { TableDefinition, TableResolver } from "../utils/table-resolver";
import { NotationParser } from "../utils/parser";
import {
	LIBRARY_ELEMENT_KINDS,
	progressKey,
	setActiveLibrary,
	withLibraryTables,
	type LibraryElement,
	type LibraryElementKind,
	type LibraryElementMap,
	type LibrarySource,
} from "./registry";

export { setActiveLibrary, withLibraryTables };
export type { LibraryElement, LibraryElementKind, LibraryElementMap, LibrarySource };

/** The subset of TFile the index needs. */
export interface LibraryFile {
	path: string;
	extension: string;
}

/** The subset of Vault the index needs. */
export interface LibraryVault<F extends LibraryFile> {
	getMarkdownFiles(): F[];
	cachedRead(file: F): Promise<string>;
}

export interface LibraryCollision {
	kind: "table" | LibraryElementKind;
	/** Table: lowercased name. Element: name as written in the winning file. */
	name: string;
	/** Path of the file whose definition is used. */
	winner: string;
	/** Paths of files whose definitions of the same name are ignored. */
	ignored: string[];
}

interface FileContent {
	tables: Map<string, TableDefinition>;
	/** Keyed by `${kind}:${lowercased name}`. */
	elements: Map<string, LibraryElement>;
}

function elementKey(kind: LibraryElementKind, name: string): string {
	return `${kind}:${name.trim().toLowerCase()}`;
}

/**
 * Template name of a foe instance: "Goblin 2" and "Thug A" are instances of
 * "Goblin" and "Thug". Returns the input unchanged when it has no such suffix.
 */
export function foeTemplateName(name: string): string {
	return name.trim().replace(/\s+(?:#?\d+|[A-Za-z])$/, "");
}

/**
 * Parse the "Library folders" setting: one folder per line (commas also
 * accepted). Leading/trailing slashes and whitespace are stripped, empty
 * entries and duplicates are dropped.
 */
export function parseLibraryFolders(raw: string): string[] {
	const seen = new Set<string>();
	const folders: string[] = [];
	for (const part of String(raw ?? "").split(/[\n,]/)) {
		const folder = part.trim().replace(/^\/+|\/+$/g, "");
		if (folder !== "" && !seen.has(folder)) {
			seen.add(folder);
			folders.push(folder);
		}
	}
	return folders;
}

/** True when `path` is a markdown file inside one of the folders. */
export function isInLibraryFolder(path: string, folders: readonly string[]): boolean {
	if (!path.toLowerCase().endsWith(".md")) return false;
	return folders.some((folder) => path.startsWith(folder + "/"));
}

/**
 * Extract the tables and element definitions from one library file.
 *
 * Parsed with no parser options on purpose: a library file must describe the
 * element itself, never be seeded from the library it belongs to. Foes are
 * read straight from their tags, so a bestiary does not need `[COMBAT]` blocks.
 */
function extractFileContent(content: string): FileContent {
	const tables = TableResolver.parseTables(content);
	const elements = new Map<string, LibraryElement>();
	const parsed = NotationParser.parse(content);

	const add = <K extends LibraryElementKind>(
		kind: K,
		name: string,
		data: LibraryElementMap[K],
		lookupName = name
	): void => {
		const key = elementKey(kind, lookupName);
		if (!elements.has(key)) elements.set(key, { kind, name, data, source: "" });
	};

	for (const npc of parsed.npcs.values()) add("npc", npc.name, npc);
	for (const location of parsed.locations.values()) add("location", location.name, location);
	for (const pc of parsed.pcs.values()) add("pc", pc.name, pc);
	for (const thread of parsed.threads.values()) add("thread", thread.name, thread);
	for (const room of parsed.rooms.values()) add("room", room.id, room);
	for (const tracker of parsed.progress) {
		add("progress", tracker.name, tracker, progressKey(tracker.type, tracker.name));
	}
	for (const foe of NotationParser.parseFoeDefinitions(content).values()) add("foe", foe.name, foe);
	for (const [owner, purse] of parsed.wealthByOwner) {
		// An owner-less purse has no name to look it up by.
		if (owner !== "") add("wealth", owner, purse);
	}
	for (const item of parsed.inventory.values()) {
		// Slot containers and what sits in them describe one character's layout, not an item.
		if (!item.isContainer && !item.slotParent) add("item", item.name, item);
	}

	return { tables, elements };
}

export class LibraryIndex<F extends LibraryFile = LibraryFile> implements LibrarySource {
	private folders: string[] = [];
	private perFile = new Map<string, FileContent>();
	private mergedTables = new Map<string, TableDefinition>();
	private mergedElements = new Map<string, LibraryElement>();
	private elementsByKind = new Map<LibraryElementKind, LibraryElement[]>();
	private collisions: LibraryCollision[] = [];
	private generation = 0;
	private signature = "";
	private revision = 0;

	/**
	 * @param onChange Called after the library's effective contents change
	 *                 (not on no-op refreshes), so views can re-render.
	 */
	constructor(
		private readonly vault: LibraryVault<F>,
		initialFolders = "",
		private readonly onChange?: () => void
	) {
		this.folders = parseLibraryFolders(initialFolders);
	}

	get version(): number {
		return this.revision;
	}

	/** Update the folder list. Returns true if it actually changed. */
	setFolders(raw: string): boolean {
		const next = parseLibraryFolders(raw);
		const changed =
			next.length !== this.folders.length || next.some((f, i) => f !== this.folders[i]);
		this.folders = next;
		return changed;
	}

	getFolders(): readonly string[] {
		return this.folders;
	}

	/** Re-read every library file from scratch. */
	async rebuild(): Promise<void> {
		const gen = ++this.generation;
		const files = this.vault
			.getMarkdownFiles()
			.filter((file) => isInLibraryFolder(file.path, this.folders));

		const loaded = await Promise.all(
			files.map(async (file) => {
				try {
					const content = await this.vault.cachedRead(file);
					return [file.path, extractFileContent(content)] as const;
				} catch (error) {
					console.error(`Lonelog library: failed to read ${file.path}`, error);
					return null;
				}
			})
		);

		// A newer rebuild started while we were reading; its result wins.
		if (gen !== this.generation) return;

		this.perFile.clear();
		for (const entry of loaded) {
			if (entry && this.hasContent(entry[1])) this.perFile.set(entry[0], entry[1]);
		}
		this.recompute();
	}

	/** Add or refresh one file (create/modify). Files outside the library are dropped. */
	async upsert(file: F): Promise<void> {
		if (!isInLibraryFolder(file.path, this.folders)) {
			this.remove(file.path);
			return;
		}
		try {
			const content = await this.vault.cachedRead(file);
			const extracted = extractFileContent(content);
			// The file may have left the library while we were reading.
			if (!isInLibraryFolder(file.path, this.folders)) return;
			if (this.hasContent(extracted)) this.perFile.set(file.path, extracted);
			else this.perFile.delete(file.path);
			this.recompute();
		} catch (error) {
			console.error(`Lonelog library: failed to read ${file.path}`, error);
		}
	}

	remove(path: string): void {
		if (this.perFile.delete(path)) this.recompute();
	}

	async rename(oldPath: string, file: F): Promise<void> {
		this.remove(oldPath);
		await this.upsert(file);
	}

	/** All library tables keyed by lowercased name. */
	getTables(): ReadonlyMap<string, TableDefinition> {
		return this.mergedTables;
	}

	getBase<K extends LibraryElementKind>(kind: K, name: string): LibraryElementMap[K] | undefined {
		let found = this.mergedElements.get(elementKey(kind, name));
		if (!found && kind === "foe") {
			const template = foeTemplateName(name);
			if (template !== name.trim()) found = this.mergedElements.get(elementKey(kind, template));
		}
		return found?.data as LibraryElementMap[K] | undefined;
	}

	list<K extends LibraryElementKind>(kind: K): readonly LibraryElement<K>[] {
		return (this.elementsByKind.get(kind) ?? []) as unknown as LibraryElement<K>[];
	}

	/** Names defined in more than one library file. */
	getCollisions(): readonly LibraryCollision[] {
		return this.collisions;
	}

	/** Number of library files that contribute at least one table or element. */
	get fileCount(): number {
		return this.perFile.size;
	}

	/** Number of elements (NPCs, locations, threads, foes, ...) across all kinds. */
	get elementCount(): number {
		return this.mergedElements.size;
	}

	private hasContent(content: FileContent): boolean {
		return content.tables.size > 0 || content.elements.size > 0;
	}

	private recompute(): void {
		const tables = new Map<string, TableDefinition>();
		const elements = new Map<string, LibraryElement>();
		const tableOwners = new Map<string, { winner: string; ignored: string[] }>();
		const elementOwners = new Map<string, { winner: string; ignored: string[] }>();

		// Alphabetical by path so the winner of a name clash is deterministic.
		const paths = Array.from(this.perFile.keys()).sort();
		for (const path of paths) {
			const content = this.perFile.get(path);
			if (!content) continue;

			for (const [name, definition] of content.tables) {
				const owner = tableOwners.get(name);
				if (owner) {
					owner.ignored.push(path);
					continue;
				}
				tables.set(name, { ...definition, source: path });
				tableOwners.set(name, { winner: path, ignored: [] });
			}

			for (const [key, element] of content.elements) {
				const owner = elementOwners.get(key);
				if (owner) {
					owner.ignored.push(path);
					continue;
				}
				elements.set(key, { ...element, source: path });
				elementOwners.set(key, { winner: path, ignored: [] });
			}
		}

		const collisions: LibraryCollision[] = [];
		for (const [name, owner] of tableOwners) {
			if (owner.ignored.length > 0) collisions.push({ kind: "table", name, ...owner });
		}
		for (const [key, owner] of elementOwners) {
			if (owner.ignored.length === 0) continue;
			const element = elements.get(key);
			if (element) collisions.push({ kind: element.kind, name: element.name, ...owner });
		}

		const byKind = new Map<LibraryElementKind, LibraryElement[]>();
		for (const kind of LIBRARY_ELEMENT_KINDS) byKind.set(kind, []);
		for (const element of elements.values()) byKind.get(element.kind)?.push(element);
		for (const list of byKind.values()) list.sort((a, b) => a.name.localeCompare(b.name));

		this.mergedTables = tables;
		this.mergedElements = elements;
		this.elementsByKind = byKind;
		this.collisions = collisions;

		// Only announce real changes: editing a library note fires many saves.
		// JSON drops the contents of a Map (a purse's currencies), so write them out.
		const signature = JSON.stringify(
			[Array.from(tables), Array.from(elements)],
			(_key, value: unknown) => (value instanceof Map ? Array.from(value) : value)
		);
		if (signature !== this.signature) {
			this.signature = signature;
			this.revision++;
			this.onChange?.();
		}
	}
}
