/**
 * Lonelog Notation Parser
 * Extracts structured data from Lonelog notation in markdown files
 */

import {
	getLibrarySourceFor,
	progressKey,
	type LibraryEntityType,
	type LibrarySource,
} from "../library/registry";
import { applyTagChanges, splitTagBody, tagKey } from "./tag-rules";

/**
 * Optional parser behavior overrides driven by user settings.
 */
/** A wealth currency entry: "Gold 10", "Gold+5" or "Gold 10->15". */
const WEALTH_ENTRY_RE = /^([^+\-\s>]+)\s*([+\-\d>→].*)$/;

export interface ParserOptions {
	enableCustomSessionSceneRules?: boolean;
	customSessionPattern?: string;
	customScenePattern?: string;
	parseSceneDates?: boolean;
	enableNpcArchiving?: boolean;
	npcArchiveTags?: string;
	/**
	 * Start entities that exist in the shared library from the library's base
	 * tags, then apply the note's own tags on top. Off by default so callers
	 * that want content-only results (e.g. the public API) are unaffected.
	 */
	useLibrary?: boolean;
	/**
	 * Path of the note being parsed. A note in a campaign folder starts from the
	 * state its earlier sessions left (layered over the library).
	 */
	sourcePath?: string;
	/** Use this base source instead of resolving one from `sourcePath`. */
	source?: LibrarySource;
}

export interface ParsedEntity {
	name: string;
	tags: string[];
	mentions: number[];
	firstMention: number;
	lastMention: number;
	archived?: boolean;
	/** True when the shared library defines this entity (its base tags were applied). */
	fromLibrary?: boolean;
}

/**
 * Partition an entity map into active and archived arrays while preserving insertion order.
 */
export function partitionArchivedEntities(
	entities: Map<string, ParsedEntity>
): { active: ParsedEntity[]; archived: ParsedEntity[] } {
	const active: ParsedEntity[] = [];
	const archived: ParsedEntity[] = [];
	entities.forEach((entity) => {
		if (entity.archived) {
			archived.push(entity);
		} else {
			active.push(entity);
		}
	});
	return { active, archived };
}

export interface ParsedThread {
	name: string;
	state: string;
	mentions: number[];
	firstMention: number;
	lastMention: number;
	/** True when the shared library defines this thread (its state was the starting point). */
	fromLibrary?: boolean;
}

export interface ParsedProgress {
	type: "clock" | "track" | "timer";
	name: string;
	current: number;
	max?: number;
	line: number;
	/** True when the shared library supplied this tracker's starting value. */
	fromLibrary?: boolean;
}

export interface ParsedRoom {
	id: string;
	status: string[];
	description?: string;
	exits: string[];
	mentions: number[];
	firstMention: number;
	lastMention: number;
	/** True when the shared library defines this room (its state was the starting point). */
	fromLibrary?: boolean;
}

export interface ParsedScene {
	number: string;
	context: string;
	line: number;
	date?: string;
}

export interface ParsedSessionHeader {
	number?: number;
	title: string;
	date?: string;
}

export interface ParsedSceneHeader {
	number?: string;
	context: string;
	date?: string;
}

const ISO_DATE_RE = /\b(\d{4}-\d{2}-\d{2})\b/;
const STANDARD_SCENE_ID_SOURCE = "(?:T\\d+-S\\d+(?:\\.\\d+|[a-z]+)?|S\\d+(?:\\.\\d+|[a-z]+)?|[A-Z\\d][A-Z\\d.-]*)";

function escapeRegExp(value: string): string {
	return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function splitMarkerTokens(raw: string | undefined, fallback: string): { keywords: string[]; hashtags: string[] } {
	const parsed = (raw ?? "")
		.split(",")
		.map((token) => token.trim())
		.filter((token) => token.length > 0);
	const tokens = parsed.length > 0 ? parsed : [fallback];
	const keywords: string[] = [];
	const hashtags: string[] = [];

	for (const token of tokens) {
		if (token.startsWith("#")) {
			hashtags.push(token);
		} else {
			keywords.push(token);
		}
	}

	return { keywords, hashtags };
}

function stripDateFromText(text: string): { cleaned: string; date?: string } {
	const dateMatch = text.match(ISO_DATE_RE);
	if (!dateMatch || !dateMatch[1]) {
		return { cleaned: text.trim() };
	}

	const date = dateMatch[1];
	const cleaned = text
		.replace(new RegExp(`\\(\\s*${escapeRegExp(date)}\\s*\\)`, "g"), " ")
		.replace(new RegExp(`\\b${escapeRegExp(date)}\\b`, "g"), " ")
		.replace(/\s+/g, " ")
		.trim();
	return { cleaned, date };
}

function extractSceneContextAndDate(
	rawRemainder: string,
	parseSceneDates: boolean
): { context: string; date?: string } {
	let working = rawRemainder.trim();
	let date: string | undefined;

	if (parseSceneDates) {
		const stripped = stripDateFromText(working);
		working = stripped.cleaned;
		date = stripped.date;
	}

	const italicMatch = working.match(/\*([^*]*)\*/);
	if (italicMatch) {
		const context = italicMatch[1]?.trim() || "Scene";
		return { context, date };
	}

	const cleanedContext = working.replace(/^[—:-]+\s*/, "").trim();
	return {
		context: cleanedContext || "Scene",
		date,
	};
}

/**
 * Match a session heading line against standard or custom user-configured rules.
 */
export function parseSessionHeaderLine(
	line: string,
	options?: ParserOptions
): ParsedSessionHeader | null {
	const trimmed = line.trim();
	if (!options?.enableCustomSessionSceneRules) {
		const sessionMatch = trimmed.match(/^##\s+Session\s+(\d+)(.*)$/);
		if (!sessionMatch || !sessionMatch[1]) return null;
		const sessionNum = parseInt(sessionMatch[1], 10);
		const sessionExtra = sessionMatch[2] || "";
		return {
			number: sessionNum,
			title: sessionExtra.trim() || `Session ${sessionNum}`,
		};
	}

	const { keywords, hashtags } = splitMarkerTokens(options.customSessionPattern, "Session");

	for (const kw of keywords) {
		const kwRe = new RegExp(
			`^##\\s+${escapeRegExp(kw)}(?=$|\\s|[—:-])(?:\\s+(\\d+))?(?:\\s*[—:-]?\\s*(.*))?$`,
			"i"
		);
		const match = trimmed.match(kwRe);
		if (match) {
			const parsedNum = match[1] ? parseInt(match[1], 10) : undefined;
			const extra = match[2] ?? "";
			const { cleaned, date } = stripDateFromText(extra);
			const cleanTitle = cleaned || (parsedNum !== undefined ? `${kw} ${parsedNum}` : kw);
			return {
				number: parsedNum,
				title: cleanTitle,
				date,
			};
		}
	}

	for (const ht of hashtags) {
		const escapedTag = escapeRegExp(ht);
		const headingTagRe = new RegExp(`^##\\s+(?:(.*?)\\s+)?${escapedTag}(?=\\s|$)(.*)$`, "i");
		const lineTagRe = new RegExp(`^${escapedTag}(?=\\s|$)(.*)$`, "i");
		const match = trimmed.match(headingTagRe) ?? trimmed.match(lineTagRe);
		if (match) {
			const combinedExtra = `${match[1] ?? ""} ${match[2] ?? ""}`.trim();
			const { cleaned, date } = stripDateFromText(combinedExtra);
			const numMatch = cleaned.match(/^(?:Session\s+)?(\d+)\b(.*)$/i);
			const parsedNum = numMatch && numMatch[1] ? parseInt(numMatch[1], 10) : undefined;
			const titleText = (numMatch ? numMatch[2] : cleaned)?.trim() || date || ht;
			return {
				number: parsedNum,
				title: titleText,
				date,
			};
		}
	}

	return null;
}

/**
 * Match a scene heading line against standard or custom user-configured rules.
 */
export function parseSceneHeaderLine(
	line: string,
	options?: ParserOptions
): ParsedSceneHeader | null {
	const trimmed = line.trim();
	const parseDates = Boolean(options?.parseSceneDates);

	const richRe = new RegExp(`^###\\s+(${STANDARD_SCENE_ID_SOURCE})\\s*\\*([^*]*)\\*(.*)$`);
	const richMatch = trimmed.match(richRe);
	if (richMatch && richMatch[1]) {
		const contextRaw = richMatch[2] ?? "";
		const trailing = richMatch[3] ?? "";
		let date: string | undefined;
		let context = contextRaw.trim();

		if (parseDates) {
			const trailingDate = stripDateFromText(trailing).date;
			if (trailingDate) {
				date = trailingDate;
			} else {
				const contextStripped = stripDateFromText(context);
				if (contextStripped.date) {
					date = contextStripped.date;
					context = contextStripped.cleaned;
				}
			}
		}

		return {
			number: richMatch[1],
			context: context || "Scene",
			date,
		};
	}

	const simpleRe = new RegExp(`^###\\s+(${STANDARD_SCENE_ID_SOURCE})(?:\\s+(.*))?$`);
	const simpleMatch = trimmed.match(simpleRe);
	if (simpleMatch && simpleMatch[1]) {
		const { context, date } = extractSceneContextAndDate(simpleMatch[2] ?? "", parseDates);
		return {
			number: simpleMatch[1],
			context,
			date,
		};
	}

	if (!options?.enableCustomSessionSceneRules) {
		return null;
	}

	const { keywords, hashtags } = splitMarkerTokens(options.customScenePattern, "Scene");

	for (const kw of keywords) {
		const kwRe = new RegExp(`^###\\s+${escapeRegExp(kw)}(?=\\s|$)(.*)$`, "i");
		const match = trimmed.match(kwRe);
		if (match) {
			let remainder = (match[1] ?? "").trim();
			let sceneNumber: string | undefined;

			const idMatch = remainder.match(/^([A-Za-z]*\d+(?:\.\d+|[a-z]+)?)(?=\s|$)(.*)$/);
			if (idMatch && idMatch[1] && !ISO_DATE_RE.test(idMatch[1])) {
				const idToken = idMatch[1];
				sceneNumber = /^(?:T\d+-)?S\d+/i.test(idToken) ? idToken : `${kw} ${idToken}`;
				remainder = (idMatch[2] ?? "").trim();
			}

			const { context, date } = extractSceneContextAndDate(remainder, parseDates);
			return {
				number: sceneNumber,
				context,
				date,
			};
		}
	}

	for (const ht of hashtags) {
		const escapedTag = escapeRegExp(ht);
		const headingTagRe = new RegExp(`^###\\s+(?:(.*?)\\s+)?${escapedTag}(?=\\s|$)(.*)$`, "i");
		const lineTagRe = new RegExp(`^${escapedTag}(?=\\s|$)(.*)$`, "i");
		const match = trimmed.match(headingTagRe) ?? trimmed.match(lineTagRe);
		if (match) {
			let remainder = `${match[1] ?? ""} ${match[2] ?? ""}`.trim();
			let sceneNumber: string | undefined;
			const idMatch = remainder.match(new RegExp(`^(${STANDARD_SCENE_ID_SOURCE})(?=\\s|$)(.*)$`));
			if (idMatch && idMatch[1] && !ISO_DATE_RE.test(idMatch[1])) {
				sceneNumber = idMatch[1];
				remainder = (idMatch[2] ?? "").trim();
			}
			const { context, date } = extractSceneContextAndDate(remainder, parseDates);
			return {
				number: sceneNumber,
				context,
				date,
			};
		}
	}

	return null;
}

export interface ParsedItem {
	name: string;
	quantity: string;
	properties: string[];
	mentions: number[];
	firstMention: number;
	lastMention: number;
	slotParent?: string;
	isContainer: boolean;
	/** True when the shared library supplied this item's starting state. */
	fromLibrary?: boolean;
}

export interface ParsedWealth {
	currencies: Map<string, string>; // name -> quantity (e.g., "Gold" -> "45")
	line: number;
	/** True when the shared library supplied this purse's starting amounts. */
	fromLibrary?: boolean;
}

export interface ParsedSession {
	number: number;
	title: string;
	line: number;
	date?: string;
	scenes: ParsedScene[];
}

/** A combatant tag opened on a line and not closed yet (a multi-line stat block). */
const OPEN_COMBATANT_TAG_RE = /\[(?:PC|N|F):[^\]]*$/i;

export interface ParsedCombatant {
	name: string;
	type: "pc" | "foe" | "ally";
	stats: string[];
	line: number;
	/** True when the shared library supplied this foe's starting stats. */
	fromLibrary?: boolean;
}

export interface ParsedCombatEncounter {
	id: string; // encounter start line
	startLine: number;
	endLine?: number;
	currentRound: number;
	combatants: Map<string, ParsedCombatant>;
	isClosed: boolean;
}

export interface ParsedElements {
	npcs: Map<string, ParsedEntity>;
	locations: Map<string, ParsedEntity>;
	threads: Map<string, ParsedThread>;
	pcs: Map<string, ParsedEntity>;
	rooms: Map<string, ParsedRoom>;
	inventory: Map<string, ParsedItem>;
	/** Combined wealth across all owners, per currency. Equals the one purse when there is one owner. */
	wealth: Map<string, string>;
	/** Each purse by owner (`[Wealth:Kael|Gold 45]`). The owner is "" for the older owner-less form. */
	wealthByOwner: Map<string, ParsedWealth>;
	progress: ParsedProgress[];
	sessions: ParsedSession[];
	combat: ParsedCombatEncounter[];
}

export class NotationParser {
	private static cache: {
		content: string;
		optionsKey: string;
		result: ParsedElements;
	} | null = null;

	/**
	 * Build a deterministic cache key for parser options so calls with
	 * different settings never reuse each other's cached results.
	 */
	private static getOptionsCacheKey(options?: ParserOptions): string {
		if (!options) return "";
		const customSessionScene = Boolean(options.enableCustomSessionSceneRules);
		const parseSceneDates = Boolean(options.parseSceneDates);
		const npcArchiving = Boolean(options.enableNpcArchiving);
		const library = options.useLibrary
			? options.source ?? getLibrarySourceFor(options.sourcePath)
			: null;
		const libraryKey = library ? library.cacheKey ?? `lib${library.version}` : "";

		if (!customSessionScene && !parseSceneDates && !npcArchiving) {
			return libraryKey;
		}

		return JSON.stringify([
			customSessionScene,
			customSessionScene ? (options.customSessionPattern ?? "") : "",
			customSessionScene ? (options.customScenePattern ?? "") : "",
			parseSceneDates,
			npcArchiving,
			npcArchiving ? (options.npcArchiveTags ?? "") : "",
			libraryKey,
		]);
	}

	/**
	 * Parse all Lonelog notation elements from content
	 * Results are cached based on content hash and parser options
	 */
	static parse(content: string, options?: ParserOptions): ParsedElements {
		const optionsKey = this.getOptionsCacheKey(options);

		// Check cache
		if (this.cache && this.cache.content === content && this.cache.optionsKey === optionsKey) {
			return this.cache.result;
		}

		const library = options?.useLibrary
			? options.source ?? getLibrarySourceFor(options.sourcePath)
			: null;
		const npcs = this.parseNPCs(content, options, library);
		const locations = this.parseLocations(content, library);
		const threads = this.parseThreads(content, library);
		const pcs = this.parsePCs(content, library);
		const rooms = this.parseRooms(content, library);
		const progress = this.parseProgress(content, library);
		const sessions = this.parseSessions(content, options);
		const combat = this.parseCombatEncounters(content, library);
		const inventory = this.parseInventory(content, library);
		const wealthByOwner = this.parseWealthByOwner(content, library);
		const wealth = this.combineWealth(wealthByOwner);

		const result: ParsedElements = {
			npcs, locations, threads, pcs, rooms, progress, sessions, combat, inventory, wealth, wealthByOwner
		};

		// Update cache
		this.cache = { content, optionsKey, result };

		return result;
	}

	/**
	 * Clear the parser cache (call when document changes)
	 */
	static clearCache(): void {
		this.cache = null;
		this.lineBreaks = null;
	}

	/**
	 * Find the combat encounter enclosing a given 0-based editor line, if any.
	 */
	static getCombatEncounterAtLine(
		encounters: ParsedCombatEncounter[],
		line: number
	): ParsedCombatEncounter | null {
		for (const encounter of encounters) {
			if (
				line >= encounter.startLine &&
				(encounter.endLine === undefined || line <= encounter.endLine)
			) {
				return encounter;
			}
		}
		return null;
	}

	/**
	 * Parse NPC tags: [N:Name|tag1|tag2]
	 */
	private static parseNPCs(
		content: string,
		options?: ParserOptions,
		library: LibrarySource | null = null
	): Map<string, ParsedEntity> {
		const npcRegex = /\[#?N:([^\]|]+)(\|([^\]]*))?\]/g;
		const npcs = new Map<string, ParsedEntity>();

		let match;
		while ((match = npcRegex.exec(content)) !== null) {
			if (!match[1]) continue;
			if (match[0]?.startsWith("[#")) continue;
			this.parseEntity(match, content, npcs, "npc", library);
		}

		if (options?.enableNpcArchiving) {
			const archiveTags = this.parseArchiveTagSet(options.npcArchiveTags);
			npcs.forEach((npc) => {
				if (this.isEntityArchived(npc.tags, archiveTags)) {
					npc.archived = true;
				}
			});
		}

		return npcs;
	}

	/**
	 * True when any of the tags is an archive tag (e.g. dead, retired).
	 * `rawArchiveTags` is the comma-separated archive-tags setting.
	 */
	static isArchived(tags: readonly string[], rawArchiveTags?: string): boolean {
		return this.isEntityArchived([...tags], this.parseArchiveTagSet(rawArchiveTags));
	}

	private static parseArchiveTagSet(rawTags?: string): Set<string> {
		const parsed = (rawTags ?? "")
			.split(",")
			.map((tag) => tag.trim().toLowerCase())
			.filter((tag) => tag.length > 0);
		if (parsed.length > 0) {
			return new Set(parsed);
		}
		return new Set(["dead", "archived", "retired"]);
	}

	private static isEntityArchived(tags: string[], archiveTags: Set<string>): boolean {
		return tags.some((tag) => {
			const normalized = tag.trim().toLowerCase();
			return archiveTags.has(normalized) || archiveTags.has(tagKey(tag));
		});
	}

	/**
	 * Parse location tags: [L:Name|tag1|tag2]
	 */
	private static parseLocations(
		content: string,
		library: LibrarySource | null = null
	): Map<string, ParsedEntity> {
		const locationRegex = /\[#?L:([^\]|]+)(\|([^\]]*))?\]/g;
		const locations = new Map<string, ParsedEntity>();

		let match;
		while ((match = locationRegex.exec(content)) !== null) {
			if (!match[1]) continue;
			if (match[0]?.startsWith("[#")) continue;
			this.parseEntity(match, content, locations, "location", library);
		}

		return locations;
	}

	/**
	 * Parse thread tags: [Thread:Name|state]
	 */
	private static parseThreads(
		content: string,
		library: LibrarySource | null = null
	): Map<string, ParsedThread> {
		const threadRegex = /\[#?Thread:([^\]|]+)(\|([^\]]*))?\]/g;
		const threads = new Map<string, ParsedThread>();

		let match;
		while ((match = threadRegex.exec(content)) !== null) {
			if (!match[1]) continue;
			const name = match[1].trim();
			const stateText = match[3]?.trim() ?? "";
			const lineNum = this.getLineNumber(content, match.index);

			// A thread the library defines starts from the library's state.
			let thread = threads.get(name);
			if (!thread) {
				const base = library?.getBase("thread", name);
				if (base) {
					thread = {
						name,
						state: base.state,
						mentions: [],
						firstMention: lineNum,
						lastMention: lineNum,
						fromLibrary: true,
					};
					threads.set(name, thread);
				}
			}

			if (thread) {
				thread.mentions.push(lineNum);
				thread.lastMention = lineNum;
				// A thread holds one state: a new state replaces it. A bare mention
				// (a reference) leaves the current state alone.
				if (stateText) thread.state = this.resolveThreadState(thread.state, stateText);
			} else {
				threads.set(name, {
					name,
					state: stateText ? this.resolveThreadState("Open", stateText) : "Open",
					mentions: [lineNum],
					firstMention: lineNum,
					lastMention: lineNum,
				});
			}
		}

		return threads;
	}

	/**
	 * A thread holds one state at a time, so it changes by replacement:
	 * `Closed` sets it, `Open>Closed` (or `->`, `→`) sets it to the new side.
	 */
	private static resolveThreadState(current: string, text: string): string {
		const normalized = text.replace(/→|->/g, ">");
		if (!normalized.includes(">")) return text;
		const next = normalized.split(">").pop()?.trim() ?? "";
		return next || current;
	}

	/**
	 * Parse Room tags: [R:ID|status|desc|exits] or [#R:ID]
	 */
	private static parseRooms(
		content: string,
		library: LibrarySource | null = null
	): Map<string, ParsedRoom> {
		const roomRegex = /\[#?R:([^\]|]+)(\|([^\]]*))?\]/g;
		const rooms = new Map<string, ParsedRoom>();

		let match;
		while ((match = roomRegex.exec(content)) !== null) {
			if (!match[1]) continue;
			const id = match[1].trim();
			const partsStr = match[3] || "";
			const parts = partsStr.split("|").map(p => p.trim());
			const lineNum = this.getLineNumber(content, match.index);

			// Current dungeon add-on form: `status:` / `exits:` / `level:` categories.
			const modern = parts.some((part) => this.isRoomCategoryPart(part));

			// A room the library defines starts from the library's state.
			let existing = rooms.get(id);
			if (!existing) {
				const base = library?.getBase("room", id);
				if (base) {
					existing = {
						id,
						status: [...base.status],
						description: base.description,
						exits: [...base.exits],
						mentions: [],
						firstMention: lineNum,
						lastMention: lineNum,
						fromLibrary: true,
					};
					rooms.set(id, existing);
				}
			}

			if (modern) {
				const room: ParsedRoom = existing ?? {
					id,
					status: [],
					exits: [],
					mentions: [],
					firstMention: lineNum,
					lastMention: lineNum,
				};
				room.mentions.push(lineNum);
				room.lastMention = lineNum;
				this.applyModernRoomParts(room, parts);
				rooms.set(id, room);
				continue;
			}

			// Legacy positional form: [R:ID|status|desc|exits a, b]
			const statusPart = parts[0] || "";
			const description = parts[1] || undefined;
			const exitsStr = parts[2] || "";
			const newStatuses = statusPart.split(",").map(s => s.trim()).filter(s => s);

			if (existing) {
				existing.mentions.push(lineNum);
				existing.lastMention = lineNum;

				// Update status
				if (statusPart.startsWith("+")) {
					// Additive status
					const toAdd = statusPart.substring(1).split(",").map(s => s.trim()).filter(s => s);
					toAdd.forEach(s => {
						if (!existing.status.includes(s)) existing.status.push(s);
					});
				} else if (newStatuses.length > 0) {
					// Replace status
					existing.status = newStatuses;
				}

				if (description) existing.description = description;

				// Handle exits
				if (exitsStr.startsWith("exits ")) {
					const exits = exitsStr.replace("exits ", "").split(",").map(e => e.trim()).filter(e => e);
					exits.forEach(e => {
						if (!existing.exits.includes(e)) existing.exits.push(e);
					});
				}
			} else {
				// Create new room
				const exits = exitsStr.startsWith("exits ")
					? exitsStr.replace("exits ", "").split(",").map(e => e.trim()).filter(e => e)
					: [];

				rooms.set(id, {
					id,
					status: newStatuses,
					description,
					exits,
					mentions: [lineNum],
					firstMention: lineNum,
					lastMention: lineNum
				});
			}
		}

		return rooms;
	}

	private static isRoomCategoryPart(part: string): boolean {
		return /^(status|exits|level)\s*:/i.test(part);
	}

	/**
	 * Apply the modern room form: `status:` and `exits:` are categories (a new
	 * value replaces the old, `+x` / `-x` edit the list), anything else is the
	 * room's description.
	 */
	private static applyModernRoomParts(room: ParsedRoom, parts: string[]): void {
		const categories = parts.filter(
			(part) => this.isRoomCategoryPart(part) && !/^level\s*:/i.test(part)
		);
		const description = parts.find((part) => part !== "" && !this.isRoomCategoryPart(part));

		const state: string[] = [];
		if (room.status.length > 0) state.push(`status:${room.status.join(", ")}`);
		if (room.exits.length > 0) state.push(`exits:${room.exits.join(", ")}`);

		const next = applyTagChanges(state, categories);
		const listOf = (category: string): string[] => {
			const tag = next.find((t) => tagKey(t) === category && t.includes(":"));
			return tag
				? tag.slice(tag.indexOf(":") + 1).split(",").map((v) => v.trim()).filter((v) => v)
				: [];
		};
		room.status = listOf("status");
		room.exits = listOf("exits");
		if (description) room.description = description;
	}

	/**
	 * Parse PC tags: [PC:Name|tag1|tag2]
	 */
	private static parsePCs(
		content: string,
		library: LibrarySource | null = null
	): Map<string, ParsedEntity> {
		const pcRegex = /\[#?PC:([^\]|]+)(\|([^\]]*))?\]/g;
		const pcs = new Map<string, ParsedEntity>();

		let match;
		while ((match = pcRegex.exec(content)) !== null) {
			if (!match[1]) continue;
			if (match[0]?.startsWith("[#")) continue;
			this.parseEntity(match, content, pcs, "pc", library);

		}

		return pcs;
	}

	/**
	 * Parse progress elements: clocks, tracks, timers
	 */
	private static parseProgress(
		content: string,
		library: LibrarySource | null = null
	): ParsedProgress[] {
		// Absolute forms, matched against a single tag:
		//   Clocks: [E:Name X/Y] or [Clock:Name X/Y], inline update `->newX/newY`
		//   Tracks: [Track:Name X/Y] or [Track:Name X] (max optional, fractions ok)
		//   Timers: [Timer:Name X], inline update `->newX`
		const clockRegex = /^\[(?:E|Clock):([^\]]+?)\s+(\d+)\/(\d+)(?:\s*->\s*(\d+)\/(\d+))?\]$/;
		const trackRegex = /^\[Track:([^\]]+?)\s+(\d+(?:\.\d+)?)(?:\/(\d+(?:\.\d+)?))?(?:\s*->\s*(\d+(?:\.\d+)?)(?:\/(\d+(?:\.\d+)?))?)?\]$/;
		const timerRegex = /^\[Timer:([^\]]+?)\s+(\d+)(?:\s*->\s*(\d+))?\]$/;
		// Relative form: [Clock:Name+1], [Track:Name +2], [Timer:Name-1]
		const relativeRegex = /^\[#?(Clock|Track|Timer):([^\]]+?)\s*([+-])\s*(\d+(?:\.\d+)?)\]$/;
		// Bare reference: [#Clock:Name], [Clock:Name]
		const bareRegex = /^\[#?(Clock|Track|Timer):([^\]]+)\]$/;

		// Latest state per tracker, in the order trackers first appear.
		const state = new Map<string, ParsedProgress>();
		const keyOf = (type: ParsedProgress["type"], name: string) => `${type}:${name}`;
		const typeOf = (word: string): ParsedProgress["type"] =>
			word === "Track" ? "track" : word === "Timer" ? "timer" : "clock";

		const tagRegex = /\[#?(?:E|Clock|Track|Timer):[^\]]+\]/g;
		let found;
		while ((found = tagRegex.exec(content)) !== null) {
			const tag = found[0];
			const line = this.getLineNumber(content, found.index);
			const isReference = tag.startsWith("[#");

			// 1. Absolute values (references never carried values before).
			let type: ParsedProgress["type"] | undefined;
			let name = "";
			let current = 0;
			let max: number | undefined;
			let absolute = false;

			if (!isReference) {
				let m: RegExpExecArray | null;
				if ((m = clockRegex.exec(tag)) && m[1] && m[2] && m[3]) {
					type = "clock";
					name = m[1].trim();
					current = m[4] !== undefined ? parseInt(m[4]) : parseInt(m[2]);
					max = m[5] !== undefined ? parseInt(m[5]) : parseInt(m[3]);
					absolute = true;
				} else if ((m = trackRegex.exec(tag)) && m[1] && m[2]) {
					type = "track";
					name = m[1].trim();
					current = m[4] !== undefined ? parseFloat(m[4]) : parseFloat(m[2]);
					max = m[5] !== undefined ? parseFloat(m[5])
						: m[3] !== undefined ? parseFloat(m[3])
							: undefined;
					absolute = true;
				} else if ((m = timerRegex.exec(tag)) && m[1] && m[2]) {
					type = "timer";
					name = m[1].trim();
					current = m[3] !== undefined ? parseInt(m[3]) : parseInt(m[2]);
					absolute = true;
				}
			}

			if (absolute && type) {
				const key = keyOf(type, name);
				// With no max written, a library tracker's max still applies.
				const libraryBase = state.has(key)
					? undefined
					: library?.getBase("progress", progressKey(type, name));
				if (max === undefined && libraryBase?.max !== undefined) max = libraryBase.max;
				state.set(key, {
					type,
					name,
					current,
					...(max !== undefined ? { max } : {}),
					line,
					...(libraryBase ? { fromLibrary: true } : {}),
				});
				continue;
			}

			// The tracker as the note knows it so far, else the library's version.
			const lookup = (t: ParsedProgress["type"], n: string): ParsedProgress | undefined => {
				const key = keyOf(t, n);
				const existing = state.get(key);
				if (existing) return existing;
				const base = library?.getBase("progress", progressKey(t, n));
				if (!base) return undefined;
				const seeded: ParsedProgress = { ...base, line, fromLibrary: true };
				state.set(key, seeded);
				return seeded;
			};

			// 2. Relative change: `+1` advances, `-1` goes back.
			const relative = relativeRegex.exec(tag);
			if (relative && relative[1] && relative[2] && relative[3] && relative[4]) {
				const tracker = lookup(typeOf(relative[1]), relative[2].trim());
				// Nothing to adjust when the tracker has no value yet.
				if (tracker) {
					const delta = parseFloat(relative[4]) * (relative[3] === "-" ? -1 : 1);
					tracker.current = parseFloat((tracker.current + delta).toFixed(10));
					tracker.line = line;
				}
				continue;
			}

			// 3. Bare reference: shows the library's tracker if there is one.
			const bare = bareRegex.exec(tag);
			if (bare && bare[1] && bare[2]) {
				lookup(typeOf(bare[1]), bare[2].trim());
			}
		}

		// Report clocks, then tracks, then timers; each in order of first appearance.
		const ordered: ParsedProgress[] = [];
		for (const kind of ["clock", "track", "timer"] as const) {
			for (const item of state.values()) {
				if (item.type === kind) ordered.push(item);
			}
		}
		return ordered;
	}

	/**
	 * Parse Inventory tags: [Inv:Item|qty|props]
	 * Supports deltas: [Inv:Item-1], [Inv:Item|3->2], etc.
	 */
	private static parseInventory(
		content: string,
		library: LibrarySource | null = null
	): Map<string, ParsedItem> {
		const invRegex = /\[#?Inv:([^\]|]+)(\|([^\]]*))?\]/g;
		const inventory = new Map<string, ParsedItem>();
		// Items whose count was written the spec way (`×3`). Counts are kept as plain
		// digits while parsing (the arithmetic below relies on that) and get their
		// `×` back at the end, so a note displays the way it was written.
		const countStyle = new Set<string>();

		let match;
		while ((match = invRegex.exec(content)) !== null) {
			if (!match[1]) continue;
			const namePart = match[1].trim();
			const detailsPart = match[3] || "";

			// Handle shorthand deltas like [Inv:Torch-1] in the name field
			let name = namePart;
			let quantity = "";

			const deltaMatch = namePart.match(/^(.+?)\s*([+-]\d+)$/);
			if (deltaMatch && deltaMatch[1]) {
				name = deltaMatch[1].trim();
				quantity = deltaMatch[2] || ""; // e.g. "-1"
			} else {
				const bundleMatch = this.parseInventoryBundleName(namePart);
				if (bundleMatch) {
					name = bundleMatch.name;
					quantity = bundleMatch.quantity;
				}
			}

			const parts = detailsPart.split("|").map(p => p.trim());
			const lineNum = this.getLineNumber(content, match.index);

			if (this.parseInventorySlot(inventory, name, parts, lineNum)) continue;

			// An item the library defines starts from the library's count and
			// properties, unless the note already tracks it (e.g. inside a slot).
			if (library && !inventory.has(name)) {
				const base = library.getBase("item", name);
				if (base && this.findInventoryQuantityCandidates(inventory, name).length === 0) {
					const baseCount = base.quantity.match(/^×(\d+)$/);
					if (baseCount) countStyle.add(name);
					inventory.set(name, {
						name,
						quantity: baseCount?.[1] ?? base.quantity,
						properties: [...base.properties],
						mentions: [],
						firstMention: lineNum,
						lastMention: lineNum,
						isContainer: false,
						fromLibrary: true,
					});
				}
			}

			// The first part is the count, unless it is a property change (the count
			// is optional: `[Inv:Sword|rusty>repaired]`, `[Inv:Wand|charges-1]`).
			let properties: string[];
			if (deltaMatch) {
				properties = parts.slice(1).filter(p => p);
			} else {
				const first = parts[0] ?? "";
				const kind = this.classifyInventoryFirstPart(first, inventory.has(name));
				if (kind === "property") {
					properties = parts.filter(p => p);
				} else {
					properties = parts.slice(1).filter(p => p);
					if (first) {
						const count = this.normalizeInventoryCount(first);
						if (count !== null && first.startsWith("×")) countStyle.add(name);
						quantity = count ?? first.replace(/→/g, "->");
					}
				}
			}

			if (quantity.match(/^[+-]\d+$/)) {
				const handled = this.applyInventoryDelta(inventory, name, parseInt(quantity), lineNum);
				if (handled) {
					if (properties.length > 0) {
						this.applyInventoryPropertyUpdates(inventory, name, properties);
					}
					continue;
				}
			}

			if (quantity.match(/^\d+$/) || quantity === "depleted") {
				const handled = this.applyInventoryAbsoluteQuantity(inventory, name, quantity, lineNum);
				if (handled) {
					if (properties.length > 0) {
						this.applyInventoryPropertyUpdates(inventory, name, properties);
					}
					continue;
				}
			}

			if (inventory.has(name)) {
				const existing = inventory.get(name)!;
				existing.mentions.push(lineNum);
				existing.lastMention = lineNum;

				// Update quantity
				if (quantity.includes("->")) {
					existing.quantity = quantity.split("->").pop()?.trim() || existing.quantity;
				} else if (quantity.match(/^[+-]\d+$/)) {
					// Delta update if existing is numeric
					const currentVal = parseInt(existing.quantity);
					if (!isNaN(currentVal)) {
						existing.quantity = (currentVal + parseInt(quantity)).toString();
					} else {
						existing.quantity = quantity;
					}
				} else if (quantity) {
					existing.quantity = quantity;
				}

				// Merge properties
				existing.properties = this.mergeEntityTags(existing.properties, properties);
			} else {
				inventory.set(name, {
					name,
					quantity: quantity.includes("->") ? quantity.split("->").pop()?.trim() || "" : quantity,
					properties: this.mergeEntityTags([], properties),
					mentions: [lineNum],
					firstMention: lineNum,
					lastMention: lineNum,
					isContainer: false
				});
			}
		}

		countStyle.forEach((itemName) => {
			const item = inventory.get(itemName);
			if (item && /^-?\d+$/.test(item.quantity)) item.quantity = `×${item.quantity}`;
		});

		return inventory;
	}

	/**
	 * A count in any form the log may use, as the plain forms the inventory
	 * arithmetic understands: `×3` / `3` set it, `×-1` / `-1` adjust it, and
	 * `×3>1`, `3->1`, `3→1` set it. Returns null when the text is not a count.
	 */
	private static normalizeInventoryCount(text: string): string | null {
		const t = text.trim().replace(/→/g, "->");
		if (t === "depleted") return t;

		const plain = t.match(/^×?\s*([+-]?\d+)$/);
		if (plain && plain[1]) return plain[1];

		const change = t.match(/^×?\s*(\d+)\s*(?:->|>)\s*×?\s*(\d+)$/);
		if (change && change[1] && change[2]) return `${change[1]}->${change[2]}`;

		return null;
	}

	/**
	 * Whether the first part after the item name is its count. It is a property
	 * change when it is written like one: a category (`where:camp`), `+x` / `-x`,
	 * `old>new`, or a labelled number (`charges-1`, `charges 2/5`). A plain word
	 * on an item the log already knows (`[Inv:Sword|enchanted]`) is a property
	 * too. On a first mention it stays the count, as it always has been, so
	 * `[Inv:Skeleton Key|unique]` keeps `unique` as its quantity.
	 */
	private static classifyInventoryFirstPart(
		first: string,
		itemExists: boolean
	): "empty" | "quantity" | "property" {
		const text = first.trim();
		if (text === "") return "empty";
		if (this.normalizeInventoryCount(text) !== null) return "quantity";

		const arrowed = text.replace(/→/g, "->");
		if (
			/^[+-]\s*[^\d\s]/.test(text) ||
			/^[^:]+:/.test(text) ||
			/->|>/.test(arrowed) ||
			/^[^\d\s+\-:>×](?:[^+\-:>×]*[^\s+\-:>×])?\s*(?:[+-]\s*\d+|\s\d+(?:\s*\/\s*\d+)?)$/.test(text)
		) {
			return "property";
		}

		return itemExists ? "property" : "quantity";
	}

	/**
	 * Handle slot-based inventory notation.
	 * Returns true if the tag was handled as a slot, false otherwise.
	 *
	 * Supports:
	 *   [Inv:Backpack 1|Torch×6]        — container with multiplier sub-items
	 *   [Inv:Slot 1|Short Sword]         — container with unique item
	 *   [Inv:Slot 4|empty]               — explicit empty container
	 *   [Inv:Backpack 1|+Pickaxe]        — add item to container
	 *   [Inv:Backpack 1|-Pickaxe]        — remove item from container
	 *   [Inv:Backpack 1|Pickaxe->Shovel] — replace item in container
	 */
	private static parseInventorySlot(
		inventory: Map<string, ParsedItem>,
		name: string,
		parts: string[],
		lineNum: number
	): boolean {
		const SLOT_CONTENT_SKIP = new Set(["empty", "depleted"]);
		const isSlotName = /^.+\s+\d+$/i.test(name);

		if (!isSlotName || !parts[0]) return false;

		const slotMultiplierRe = /^[A-Za-z].+?\s*×\s*\d+/;
		const isSlotMultiplier = slotMultiplierRe.test(parts[0]);

		const isSlotUnique =
			!isSlotMultiplier &&
			!parts[0].match(/^\d/) &&
			!parts[0].startsWith("+") &&
			!parts[0].startsWith("-") &&
			!parts[0].includes("->") &&
			!parts[0].includes("→") &&
			!SLOT_CONTENT_SKIP.has(parts[0].toLowerCase());

		const isSlotMutation =
			!isSlotMultiplier &&
			!isSlotUnique &&
			!parts[0].match(/^\d/) &&
			!SLOT_CONTENT_SKIP.has(parts[0].toLowerCase());

		if (isSlotMultiplier) {
			this.upsertSlotContainer(inventory, name, parts.slice(1), lineNum);
			const subItemRe = /([^,×]+?)\s*×\s*(\d+)/g;
			let sub;
			while ((sub = subItemRe.exec(parts[0])) !== null) {
				if (!sub[1] || !sub[2]) continue;
				const subName = sub[1].trim();
				const subQty = sub[2];
				if (inventory.has(subName)) {
					const existing = inventory.get(subName)!;
					existing.mentions.push(lineNum);
					existing.lastMention = lineNum;
					existing.quantity = subQty;
				} else {
					inventory.set(subName, {
						name: subName, quantity: subQty, properties: parts.slice(1).filter(p => p),
						mentions: [lineNum], firstMention: lineNum, lastMention: lineNum,
						slotParent: name, isContainer: false,
					});
				}
			}
			return true;
		}

		if (isSlotUnique) {
			this.upsertSlotContainer(inventory, name, [], lineNum);
			const itemName = parts[0];
			const itemProps = parts.slice(1).filter(p => p);
			if (!inventory.has(itemName)) {
				inventory.set(itemName, {
					name: itemName, quantity: "1", properties: itemProps,
					mentions: [lineNum], firstMention: lineNum, lastMention: lineNum,
					slotParent: name, isContainer: false,
				});
			} else {
				const existing = inventory.get(itemName)!;
				existing.mentions.push(lineNum);
				existing.lastMention = lineNum;
			}
			return true;
		}

		if (SLOT_CONTENT_SKIP.has(parts[0].toLowerCase())) {
			this.upsertSlotContainer(inventory, name, [], lineNum);
			return true;
		}

		if (isSlotMutation) {
			const mutation = parts[0];
			if (mutation.startsWith("+")) {
				const itemName = mutation.slice(1).trim();
				if (!inventory.has(itemName)) {
					inventory.set(itemName, {
						name: itemName, quantity: "1", properties: parts.slice(1).filter(p => p),
						mentions: [lineNum], firstMention: lineNum, lastMention: lineNum,
						slotParent: name, isContainer: false,
					});
				}
			} else if (mutation.startsWith("-")) {
				const itemName = mutation.slice(1).trim();
				inventory.delete(itemName);
			} else if (mutation.includes("->") || mutation.includes("→")) {
				const [from, to] = mutation.replace(/→/g, "->").split("->").map(s => s.trim());
				if (from && to && inventory.has(from)) {
					const existing = inventory.get(from)!;
					inventory.delete(from);
					inventory.set(to, {
						...existing,
						name: to,
						mentions: [...existing.mentions, lineNum],
						lastMention: lineNum,
					});
				}
			}
			return true;
		}

		return false;
	}

	private static upsertSlotContainer(
		inventory: Map<string, ParsedItem>,
		name: string,
		properties: string[],
		lineNum: number
	): void {
		if (!inventory.has(name)) {
			inventory.set(name, {
				name, quantity: "", properties,
				mentions: [lineNum], firstMention: lineNum, lastMention: lineNum,
				isContainer: true,
			});
		} else {
			const existing = inventory.get(name)!;
			existing.mentions.push(lineNum);
			existing.lastMention = lineNum;
		}
	}

	private static applyInventoryDelta(
		inventory: Map<string, ParsedItem>,
		targetName: string,
		delta: number,
		lineNum: number
	): boolean {
		const candidates = this.findInventoryQuantityCandidates(inventory, targetName);

		if (candidates.length === 0) return false;

		candidates.sort((a, b) => a.item.firstMention - b.item.firstMention);

		if (delta > 0) {
			const nestedCandidate = candidates.find(candidate => candidate.type === "nested");
			const targetCandidate = nestedCandidate || candidates.find(candidate => candidate.type === "direct");
			if (!targetCandidate) return false;

			this.updateInventoryCandidateQuantity(targetCandidate, targetCandidate.amount + delta);
			targetCandidate.item.mentions.push(lineNum);
			targetCandidate.item.lastMention = lineNum;
			return true;
		}

		let remaining = Math.abs(delta);

		for (const candidate of candidates) {
			if (remaining <= 0) break;

			const consumed = Math.min(candidate.amount, remaining);
			const nextAmount = candidate.amount - consumed;

			this.updateInventoryCandidateQuantity(candidate, nextAmount);
			candidate.item.mentions.push(lineNum);
			candidate.item.lastMention = lineNum;
			remaining -= consumed;
		}

		return true;
	}

	private static applyInventoryAbsoluteQuantity(
		inventory: Map<string, ParsedItem>,
		targetName: string,
		quantity: string,
		lineNum: number
	): boolean {
		const candidates = this.findInventoryQuantityCandidates(inventory, targetName);
		if (candidates.length === 0) return false;

		candidates.sort((a, b) => a.item.firstMention - b.item.firstMention);

		const targetAmount = quantity === "depleted" ? 0 : parseInt(quantity);
		if (isNaN(targetAmount)) return false;

		let remaining = targetAmount;

		candidates.forEach((candidate, index) => {
			const nextAmount = index === 0 ? remaining : 0;
			this.updateInventoryCandidateQuantity(candidate, nextAmount);
			candidate.item.mentions.push(lineNum);
			candidate.item.lastMention = lineNum;
			remaining = 0;
		});

		return true;
	}

	private static applyInventoryPropertyUpdates(
		inventory: Map<string, ParsedItem>,
		targetName: string,
		properties: string[]
	): void {
		const directItem = inventory.get(targetName);
		if (!directItem) return;

		directItem.properties = this.mergeEntityTags(directItem.properties, properties);
	}

	private static findInventoryQuantityCandidates(
		inventory: Map<string, ParsedItem>,
		targetName: string
	): Array<{
		item: ParsedItem;
		amount: number;
		type: "direct" | "nested";
		nestedName?: string;
		multiplier?: string;
	}> {
		const candidates: Array<{
			item: ParsedItem;
			amount: number;
			type: "direct" | "nested";
			nestedName?: string;
			multiplier?: string;
		}> = [];

		inventory.forEach(item => {
			if (item.name === targetName && item.quantity.match(/^\d+$/)) {
				candidates.push({ item, amount: parseInt(item.quantity), type: "direct" });
				return;
			}

			const nested = this.parseNestedInventoryQuantity(item.quantity);
			if (nested && nested.name === targetName) {
				candidates.push({
					item,
					amount: nested.amount,
					type: "nested",
					nestedName: nested.name,
					multiplier: nested.multiplier,
				});
			}
		});

		return candidates;
	}

	private static updateInventoryCandidateQuantity(
		candidate: {
			item: ParsedItem;
			amount: number;
			type: "direct" | "nested";
			nestedName?: string;
			multiplier?: string;
		},
		nextAmount: number
	): void {
		if (candidate.type === "direct") {
			candidate.item.quantity = Math.max(0, nextAmount).toString();
			return;
		}

		candidate.item.quantity = nextAmount > 0
			? `${candidate.nestedName}${candidate.multiplier}${nextAmount}`
			: "empty";
	}

	private static parseNestedInventoryQuantity(
		quantity: string
	): { name: string; amount: number; multiplier: string } | null {
		const match = quantity.trim().match(/^(.+?)\s*([×x])\s*(\d+)$/);
		if (!match || !match[1] || !match[2] || !match[3]) return null;

		return {
			name: match[1].trim(),
			amount: parseInt(match[3]),
			multiplier: match[2],
		};
	}

	private static parseInventoryBundleName(
		namePart: string
	): { name: string; quantity: string } | null {
		const match = namePart.trim().match(/^(.+?)\s*([×x])\s*(\d+)$/);
		if (!match || !match[1] || !match[3]) return null;

		return {
			name: match[1].trim(),
			quantity: match[3],
		};
	}

	/**
	 * Wealth purses by owner. The owner is the tag's name, so each purse stays one
	 * element as its amounts change and several characters can each have one:
	 * `[Wealth:Kael|Gold 45|Silver 12]`. The older owner-less form
	 * (`[Wealth:Gold 45]`) is one purse with owner "".
	 *
	 * Per currency: `Gold 45` sets, `Gold+15` / `Gold-8` adjust, and
	 * `Gold 45->52` (also `→`, `>`) sets the new value.
	 */
	private static parseWealthByOwner(
		content: string,
		library: LibrarySource | null = null
	): Map<string, ParsedWealth> {
		const wealthRegex = /\[#?Wealth:([^\]]+)\]/g;
		const entryRegex = WEALTH_ENTRY_RE;
		const purses = new Map<string, ParsedWealth>();

		// The first part names the owner unless it is itself a currency entry
		// (the older form). So an owner name that reads like one, such as
		// "Ship 2", is taken as a currency.
		const split = (parts: string[]): { owner: string; entries: string[] } =>
			parts[0] && !entryRegex.test(parts[0])
				? { owner: parts[0], entries: parts.slice(1) }
				: { owner: "", entries: parts };

		// A log moving to owner names mixes both forms. When there is exactly one
		// named owner, an owner-less tag is that owner's purse, not a second one.
		const namedOwners = new Set<string>();
		let scan;
		while ((scan = wealthRegex.exec(content)) !== null) {
			const { owner } = split((scan[1] ?? "").split("|").map(p => p.trim()));
			if (owner !== "") namedOwners.add(owner);
		}
		wealthRegex.lastIndex = 0;
		const soleOwner = namedOwners.size === 1 ? [...namedOwners][0] ?? "" : "";

		let match;
		while ((match = wealthRegex.exec(content)) !== null) {
			if (!match[1]) continue;
			const parts = match[1].split("|").map(p => p.trim());
			const line = this.getLineNumber(content, match.index);

			const split2 = split(parts);
			const owner = split2.owner !== "" ? split2.owner : soleOwner;
			const entries = split2.entries;

			let purse = purses.get(owner);
			if (!purse) {
				// An owner the library defines starts from the library's amounts.
				const base = owner !== "" ? library?.getBase("wealth", owner) : undefined;
				if (base) {
					purse = { currencies: new Map(base.currencies), line, fromLibrary: true };
					purses.set(owner, purse);
				} else if (entries.some(entry => entryRegex.test(entry))) {
					purse = { currencies: new Map(), line };
					purses.set(owner, purse);
				}
			}
			if (!purse) continue;
			purse.line = line;

			entries.forEach(entry => {
				const m = entry.match(entryRegex);
				if (!(m && m[1] && m[2])) return;
				const currency = m[1].trim();
				const value = m[2].trim().replace(/→/g, ">").replace(/->/g, ">");

				if (value.includes(">")) {
					purse.currencies.set(currency, value.split(">").pop()?.trim() || "0");
				} else if (value.match(/^[+-]\d+(?:\.\d+)?$/)) {
					const currentVal = purse.currencies.get(currency) || "0";
					const nextVal = this.addSignedDecimalStrings(currentVal, value);
					purse.currencies.set(currency, nextVal ?? value);
				} else {
					purse.currencies.set(currency, value);
				}
			});
		}

		return purses;
	}

	/**
	 * The owner a wealth tag names, given the text after `Wealth:` (e.g.
	 * `Kael|Gold 45`), or "" for the older owner-less form (`Gold 45`).
	 */
	static wealthTagOwner(body: string): string {
		const first = body.split("|")[0]?.trim() ?? "";
		return first !== "" && !WEALTH_ENTRY_RE.test(first) ? first : "";
	}

	/**
	 * Combined wealth across owners, per currency. With one purse this is that
	 * purse exactly. Amounts that are not plain numbers cannot be added, so the
	 * later owner's value stands.
	 */
	private static combineWealth(purses: Map<string, ParsedWealth>): Map<string, string> {
		const combined = new Map<string, string>();
		for (const purse of purses.values()) {
			for (const [currency, amount] of purse.currencies) {
				const existing = combined.get(currency);
				const summed =
					existing !== undefined && purses.size > 1
						? this.addSignedDecimalStrings(existing, amount)
						: null;
				combined.set(currency, summed ?? amount);
			}
		}
		return combined;
	}

	private static addSignedDecimalStrings(base: string, delta: string): string | null {
		const parsedBase = this.parseDecimalString(base);
		const parsedDelta = this.parseDecimalString(delta);

		if (!parsedBase || !parsedDelta) return null;

		const scale = Math.max(parsedBase.scale, parsedDelta.scale);
		const scaledBase = parsedBase.digits + "0".repeat(scale - parsedBase.scale);
		const scaledDelta = parsedDelta.digits + "0".repeat(scale - parsedDelta.scale);

		let negative = false;
		let digits = "0";

		if (parsedBase.negative === parsedDelta.negative) {
			negative = parsedBase.negative;
			digits = this.addIntegerStrings(scaledBase, scaledDelta);
		} else {
			const comparison = this.compareIntegerStrings(scaledBase, scaledDelta);
			if (comparison === 0) {
				return "0";
			}

			if (comparison > 0) {
				negative = parsedBase.negative;
				digits = this.subtractIntegerStrings(scaledBase, scaledDelta);
			} else {
				negative = parsedDelta.negative;
				digits = this.subtractIntegerStrings(scaledDelta, scaledBase);
			}
		}

		return this.formatScaledDecimal(negative, digits, scale);
	}

	private static parseDecimalString(value: string): { negative: boolean; digits: string; scale: number } | null {
		const match = value.trim().match(/^([+-]?)(\d+)(?:\.(\d+))?$/);
		if (!match || !match[2]) return null;

		const integerPart = match[2];
		const fractionalPart = match[3] || "";
		const digits = this.trimLeadingZeros(`${integerPart}${fractionalPart}` || "0");

		return {
			negative: match[1] === "-" && digits !== "0",
			digits,
			scale: fractionalPart.length,
		};
	}

	private static formatScaledDecimal(negative: boolean, digits: string, scale: number): string {
		if (scale === 0) return `${negative ? "-" : ""}${digits}`;

		const normalizedDigitsInput = String(digits);
		const paddedDigits = normalizedDigitsInput.padStart(scale + 1, "0");
		const sign = negative && digits !== "0" ? "-" : "";
		const normalizedDigits: string = paddedDigits;
		const integerPart = normalizedDigits.slice(0, -scale) || "0";
		const fractionalPart = normalizedDigits.slice(-scale).replace(/0+$/, "");

		return fractionalPart ? `${sign}${integerPart}.${fractionalPart}` : `${sign}${integerPart}`;
	}

	private static addIntegerStrings(a: string, b: string): string {
		let carry = 0;
		let result = "";
		let i = a.length - 1;
		let j = b.length - 1;

		while (i >= 0 || j >= 0 || carry > 0) {
			const digitA = i >= 0 ? Number(a[i]) : 0;
			const digitB = j >= 0 ? Number(b[j]) : 0;
			const sum = digitA + digitB + carry;
			result = String(sum % 10) + result;
			carry = Math.floor(sum / 10);
			i--;
			j--;
		}

		return this.trimLeadingZeros(result);
	}

	private static subtractIntegerStrings(a: string, b: string): string {
		let borrow = 0;
		let result = "";
		let i = a.length - 1;
		let j = b.length - 1;

		while (i >= 0) {
			let digitA = Number(a[i]) - borrow;
			const digitB = j >= 0 ? Number(b[j]) : 0;

			if (digitA < digitB) {
				digitA += 10;
				borrow = 1;
			} else {
				borrow = 0;
			}

			result = String(digitA - digitB) + result;
			i--;
			j--;
		}

		return this.trimLeadingZeros(result);
	}

	private static compareIntegerStrings(a: string, b: string): number {
		const normalizedA = this.trimLeadingZeros(a);
		const normalizedB = this.trimLeadingZeros(b);

		if (normalizedA.length !== normalizedB.length) {
			return normalizedA.length > normalizedB.length ? 1 : -1;
		}

		if (normalizedA === normalizedB) return 0;
		return normalizedA > normalizedB ? 1 : -1;
	}

	private static trimLeadingZeros(value: string): string {
		const trimmed = value.replace(/^0+/, "");
		return trimmed === "" ? "0" : trimmed;
	}

	/**
	 * Parse sessions and scenes: ## Session X, ### S1 (plus optional custom rules)
	 */
	private static parseSessions(content: string, options?: ParserOptions): ParsedSession[] {
		const lines = content.split("\n");
		const sessions: ParsedSession[] = [];
		let currentSession: ParsedSession | null = null;
		let maxSessionNumber = 0;

		lines.forEach((line, index) => {
			const sessionHeader = parseSessionHeaderLine(line, options);
			if (sessionHeader) {
				if (currentSession) {
					sessions.push(currentSession);
				}

				const sessionNumber = sessionHeader.number ?? maxSessionNumber + 1;
				maxSessionNumber = Math.max(maxSessionNumber, sessionNumber);

				currentSession = {
					number: sessionNumber,
					title: sessionHeader.title,
					line: index,
					date: sessionHeader.date,
					scenes: [],
				};

				// Extract date from following metadata line(s) if not already found inline
				if (!currentSession.date && index + 1 < lines.length) {
					const maxLookahead = options?.enableCustomSessionSceneRules ? Math.min(index + 4, lines.length) : index + 2;
					for (let look = index + 1; look < maxLookahead; look++) {
						const metaLine = lines[look];
						if (!metaLine || metaLine.trim() === "" || metaLine.trim().startsWith("#")) {
							break;
						}
						const explicitDate = metaLine.match(/Date:\s*(\d{4}-\d{2}-\d{2})/i);
						if (explicitDate && explicitDate[1]) {
							currentSession.date = explicitDate[1];
							break;
						}
						if (options?.enableCustomSessionSceneRules) {
							const isoMatch = metaLine.match(ISO_DATE_RE);
							if (isoMatch && isoMatch[1]) {
								currentSession.date = isoMatch[1];
								break;
							}
						}
					}
				}
				return;
			}

			if (!currentSession) return;

			const sceneHeader = parseSceneHeaderLine(line, options);
			if (sceneHeader) {
				const sceneNumber = sceneHeader.number ?? `S${currentSession.scenes.length + 1}`;
				currentSession.scenes.push({
					number: sceneNumber,
					context: sceneHeader.context,
					line: index,
					date: sceneHeader.date,
				});
			}
		});

		// Don't forget the last session
		if (currentSession) {
			sessions.push(currentSession);
		}

		return sessions;
	}

	/**
	 * Foe definitions in a text, keyed by name, with each foe's stats accumulated
	 * over all of its `[F:]` tags. Reads the tags wherever they are, so a library
	 * bestiary does not need `[COMBAT]` blocks.
	 */
	static parseFoeDefinitions(content: string): Map<string, ParsedCombatant> {
		const foes = new Map<string, ParsedCombatant>();
		const foeRegex = /\[F:([^\]|]+)(?:\|([^\]]*))?\]/gi;

		let match;
		while ((match = foeRegex.exec(content)) !== null) {
			if (!match[1]) continue;
			const name = match[1].trim();
			const existing = foes.get(name);
			foes.set(name, {
				name,
				type: "foe",
				stats: this.mergeEntityTags(existing?.stats ?? [], splitTagBody(match[2])),
				line: this.getLineNumber(content, match.index),
			});
		}

		return foes;
	}

	/**
	 * Parse combat encounters: [COMBAT], [/COMBAT], Rd#, [F:], [PC:]
	 */
	private static parseCombatEncounters(
		content: string,
		library: LibrarySource | null = null
	): ParsedCombatEncounter[] {
		const lines = content.split("\n");
		const encounters: ParsedCombatEncounter[] = [];
		let currentEncounter: ParsedCombatEncounter | null = null;
		// A combatant tag can span several lines (a stat block); its lines are
		// gathered here until the closing bracket.
		let pending: { text: string; line: number } | null = null;

		lines.forEach((line, index) => {
			if (pending) {
				// A combat marker never sits inside a tag: the tag was left open.
				if (!/\[\/?COMBAT\]/i.test(line)) {
					pending.text += "\n" + line;
					if (OPEN_COMBATANT_TAG_RE.test(pending.text)) return;
					if (currentEncounter) this.applyCombatantTags(currentEncounter, pending.text, pending.line, library);
					pending = null;
					return;
				}
				pending = null;
			}

			// Detect Combat start or block start
			// Supports both [COMBAT] on its own or ### scene header [COMBAT]
			const combatStartMatch = line.match(/\[COMBAT\]/i);
			if (combatStartMatch) {
				// If already in an encounter, close the previous one
				if (currentEncounter) {
					currentEncounter.endLine = index - 1;
					currentEncounter.isClosed = true;
					encounters.push(currentEncounter);
				}

				currentEncounter = {
					id: `combat-${index}`,
					startLine: index,
					currentRound: 1,
					combatants: new Map<string, ParsedCombatant>(),
					isClosed: false,
				};
				return;
			}

			// Detect Combat end
			if (line.match(/\[\/COMBAT\]/i) && currentEncounter) {
				currentEncounter.endLine = index;
				currentEncounter.isClosed = true;
				encounters.push(currentEncounter);
				currentEncounter = null;
				return;
			}

			// If in a combat block, parse rounds and combatants
			if (currentEncounter) {
				// Round markers: Rd1, Rd2
				const roundMatch = line.match(/^\s*Rd(\d+)\b/i);
				if (roundMatch && roundMatch[1]) {
					currentEncounter.currentRound = parseInt(roundMatch[1]);
				}

				// Combatant tags: [F:...], [PC:...] and [N:...], possibly several per line.
				if (OPEN_COMBATANT_TAG_RE.test(line)) {
					pending = { text: line, line: index };
					return;
				}
				this.applyCombatantTags(currentEncounter, line, index, library);

				// Also detect if a new scene/session starts, which closes header-level combat
				if (line.match(/^#{2,3}\s+/) && currentEncounter.startLine !== index) {
					currentEncounter.endLine = index - 1;
					currentEncounter.isClosed = true;
					encounters.push(currentEncounter);
					currentEncounter = null;
				}
			}
		});

		if (currentEncounter) {
			encounters.push(currentEncounter);
		}

		return encounters;
	}

	/**
	 * Apply the combatant tags in `text` (one line, or a multi-line tag joined
	 * with newlines) to an encounter.
	 */
	private static applyCombatantTags(
		encounter: ParsedCombatEncounter,
		text: string,
		line: number,
		library: LibrarySource | null
	): void {
		const tagRegex = /\[(PC|N|F):([^\]|]+)(?:\|([^\]]*))?\]/gi;
		let m;
		while ((m = tagRegex.exec(text)) !== null) {
			if (!m[1] || !m[2]) continue;
			const tag = m[1].toUpperCase();
			const type: "pc" | "foe" | "ally" = tag === "PC" ? "pc" : tag === "N" ? "ally" : "foe";
			const name = m[2].trim();
			const changes = splitTagBody(m[3]);

			// Stats accumulate through the encounter (`HP 6` sets, `HP-3` adjusts,
			// `pos:Far` replaces the position). A foe the library defines starts
			// from the library's stats, matched by name or by its template
			// ("Goblin 2" finds "Goblin").
			let combatant = encounter.combatants.get(name);
			if (!combatant && type === "foe") {
				const base = library?.getBase("foe", name);
				if (base) {
					combatant = { name, type, stats: [...base.stats], line, fromLibrary: true };
				}
			}
			encounter.combatants.set(name, {
				...(combatant ?? {}),
				name,
				type,
				stats: this.mergeEntityTags(combatant?.stats ?? [], changes),
				line,
			});
		}
	}

	private static parseEntity(
		match: RegExpExecArray,
		content: string,
		entity: Map<string, ParsedEntity>,
		type: LibraryEntityType,
		library: LibrarySource | null = null
	) {
		if (!match[1]) return;
		const name = match[1].trim();
		const tags = splitTagBody(match[3]);
		const lineNum = this.getLineNumber(content, match.index);

		// An element the library defines starts from the library's tags; a note's
		// own tags are then applied as changes on top, exactly like a later mention.
		let existing = entity.get(name);
		if (!existing) {
			const base = library?.getBase(type, name);
			if (base) {
				existing = {
					name,
					tags: [...base.tags],
					mentions: [],
					firstMention: lineNum,
					lastMention: lineNum,
					fromLibrary: true,
				};
				entity.set(name, existing);
			}
		}

		if (existing) {
			existing.mentions.push(lineNum);
			existing.lastMention = lineNum;
			existing.tags = this.mergeEntityTags(existing.tags, tags);
		} else {
			entity.set(name, {
				name,
				tags: this.mergeEntityTags([], tags),
				mentions: [lineNum],
				firstMention: lineNum,
				lastMention: lineNum,
			});
		}
	}

	/**
	 * Apply a mention's tags to an element's existing tags using the Lonelog
	 * accumulation rules (see tag-rules.ts).
	 */
	private static mergeEntityTags(existingTags: string[], incomingTags: string[]): string[] {
		return applyTagChanges(existingTags, incomingTags);
	}

	/** Where each line break is in the last text looked up, so a lookup need not rescan it. */
	private static lineBreaks: { content: string; offsets: number[] } | null = null;

	private static getLineBreaks(content: string): number[] {
		if (this.lineBreaks?.content === content) return this.lineBreaks.offsets;
		const offsets: number[] = [];
		for (let at = content.indexOf("\n"); at !== -1; at = content.indexOf("\n", at + 1)) {
			offsets.push(at);
		}
		this.lineBreaks = { content, offsets };
		return offsets;
	}

	/**
	 * Get the 0-based line number of a character index: the count of line breaks
	 * before it, found by binary search.
	 */
	private static getLineNumber(content: string, index: number): number {
		const offsets = this.getLineBreaks(content);
		let low = 0;
		let high = offsets.length;
		while (low < high) {
			const middle = (low + high) >> 1;
			if ((offsets[middle] ?? Infinity) < index) low = middle + 1;
			else high = middle;
		}
		return low;
	}

	/**
	 * Get all entity names for auto-completion
	 */
	static getAllNames(
		parsedElements: ParsedElements,
		type: "npc" | "location" | "thread" | "pc"
	): string[] {
		switch (type) {
			case "npc":
				return Array.from(parsedElements.npcs.keys());
			case "location":
				return Array.from(parsedElements.locations.keys());
			case "thread":
				return Array.from(parsedElements.threads.keys());
			case "pc":
				return Array.from(parsedElements.pcs.keys());
			default:
				return [];
		}
	}

	/**
	 * Get suggestions for a specific entity name
	 */
	static getSuggestions(
		parsedElements: ParsedElements,
		type: "npc" | "location" | "thread" | "pc",
		query: string
	): string[] {
		const names = this.getAllNames(parsedElements, type);
		const lowerQuery = query.toLowerCase();

		// Filter by query and sort by relevance
		return names
			.filter((name) => name.toLowerCase().includes(lowerQuery))
			.sort((a, b) => {
				// Exact matches first
				const aExact = a.toLowerCase() === lowerQuery;
				const bExact = b.toLowerCase() === lowerQuery;
				if (aExact && !bExact) return -1;
				if (!aExact && bExact) return 1;

				// Starts with query next
				const aStarts = a.toLowerCase().startsWith(lowerQuery);
				const bStarts = b.toLowerCase().startsWith(lowerQuery);
				if (aStarts && !bStarts) return -1;
				if (!aStarts && bStarts) return 1;

				// Alphabetical
				return a.localeCompare(b);
			});
	}
}
