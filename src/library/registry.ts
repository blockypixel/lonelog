/**
 * Active-library registry.
 *
 * Several consumers have no plugin reference (the parser, the editor extension,
 * the reading-mode processor, command helpers), so the library registers itself
 * here instead of being threaded through every call. This module only holds
 * types and a single slot, so the parser can depend on it without creating an
 * import cycle with the library index (which itself depends on the parser).
 * The parser types are imported as types only, so nothing is loaded at runtime.
 */

import type { TableDefinition } from "../utils/table-resolver";
import type {
	ParsedCombatant,
	ParsedEntity,
	ParsedItem,
	ParsedProgress,
	ParsedRoom,
	ParsedThread,
	ParsedWealth,
} from "../utils/parser";

/** What a library can define, and the parsed shape each kind resolves to. */
export interface LibraryElementMap {
	npc: ParsedEntity;
	location: ParsedEntity;
	pc: ParsedEntity;
	thread: ParsedThread;
	foe: ParsedCombatant;
	room: ParsedRoom;
	progress: ParsedProgress;
	item: ParsedItem;
	wealth: ParsedWealth;
}

export type LibraryElementKind = keyof LibraryElementMap;

export const LIBRARY_ELEMENT_KINDS: readonly LibraryElementKind[] = [
	"npc",
	"location",
	"pc",
	"thread",
	"foe",
	"room",
	"progress",
	"item",
	"wealth",
];

/** Entity kinds that share the `[X:Name|tags]` shape. */
export type LibraryEntityType = "npc" | "location" | "pc";

export interface LibraryElement<K extends LibraryElementKind = LibraryElementKind> {
	kind: K;
	/** Name as written in the library file. Matching is case-insensitive. */
	name: string;
	/** The element's resolved state in its library file. Treat as read-only. */
	data: LibraryElementMap[K];
	/** Vault path of the library file that defines it. */
	source: string;
}

export interface LibrarySource {
	/** Bumps whenever library contents change; part of the parser cache key. */
	readonly version: number;
	/**
	 * Identifies this source in the parser cache key. Defaults to the library
	 * version. A campaign layer sets its own so two sources never share a key.
	 */
	readonly cacheKey?: string;
	getTables(): ReadonlyMap<string, TableDefinition>;
	/**
	 * The library's state for an element, or undefined if it does not define
	 * it. Foes also match by their template name: "Goblin 2" and "Thug A" find
	 * the "Goblin" and "Thug" templates when no exact entry exists. Progress
	 * trackers are looked up by `progressKey(type, name)`.
	 */
	getBase<K extends LibraryElementKind>(kind: K, name: string): LibraryElementMap[K] | undefined;
	list<K extends LibraryElementKind>(kind: K): readonly LibraryElement<K>[];
}

/** Lookup name for a progress tracker, which is unique per type and name. */
export function progressKey(type: string, name: string): string {
	return `${type}:${name}`;
}

let activeLibrary: LibrarySource | null = null;

export function setActiveLibrary(library: LibrarySource | null): void {
	activeLibrary = library;
}

export function getActiveLibrary(): LibrarySource | null {
	return activeLibrary;
}

// A note inside a campaign starts from what the campaign knew when its session
// began (earlier sessions layered over the library). The campaign index
// registers a resolver for that; anything outside a campaign gets the library.
let campaignResolver: ((path: string) => LibrarySource | null) | null = null;

export function setCampaignResolver(resolver: ((path: string) => LibrarySource | null) | null): void {
	campaignResolver = resolver;
}

/** The base source for a note: its campaign's layer if it has one, else the library. */
export function getLibrarySourceFor(path?: string): LibrarySource | null {
	if (path && campaignResolver) {
		const layered = campaignResolver(path);
		if (layered) return layered;
	}
	return activeLibrary;
}

/**
 * Merge library tables under a note's own tables. A table defined in the note
 * always overrides a library table with the same name.
 */
export function withLibraryTables(
	local: Map<string, TableDefinition>
): Map<string, TableDefinition> {
	const library = activeLibrary?.getTables();
	if (!library || library.size === 0) return local;
	const merged = new Map<string, TableDefinition>(library);
	for (const [name, definition] of local) merged.set(name, definition);
	return merged;
}
