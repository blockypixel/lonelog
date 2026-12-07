/**
 * Campaigns for Lonelog.
 *
 * A campaign is a vault folder: every Lonelog note in it is a session, read in
 * order (by file name, numbers compared as numbers, so "Session 2" comes before
 * "Session 10"). What one session leaves behind is where the next one starts:
 * Jonah's tags, a clock's value, a purse, a thread's state, an item's count.
 *
 * That is done by layering, not by joining the notes together. Each session is
 * parsed once on its own, starting from the state the sessions before it left
 * (over the shared library), and its elements are carried forward. A note
 * therefore parses alone, with a base of "what the campaign knew when this
 * session began", so line numbers stay the note's own.
 *
 *   library  ->  earlier sessions, in order  ->  this note
 *
 * Foes are not carried: every encounter starts again from its library template.
 *
 * This module avoids runtime imports from "obsidian" so it can be unit-tested
 * with a fake vault.
 */

import { isLonelogContent } from "../api";
import { NotationParser, type ParsedElements } from "../utils/parser";
import type { TableDefinition } from "../utils/table-resolver";
import {
	progressKey,
	type LibraryElement,
	type LibraryElementKind,
	type LibraryElementMap,
	type LibrarySource,
} from "../library/registry";
import type { LibraryFile, LibraryVault } from "../library/library-index";

/** One entry of the "Campaign folders" setting. */
export interface CampaignRule {
	/** Vault folder path ("" for the vault root). */
	folder: string;
	/**
	 * True for `folder/*`: each subfolder of `folder` is its own campaign.
	 * False: `folder` itself is one campaign.
	 */
	children: boolean;
}

export interface CampaignRef {
	/** The campaign's folder path. */
	id: string;
	/** The folder's name. */
	name: string;
}

/** Element kinds that carry from one session to the next. */
export type CarriedKind = Exclude<LibraryElementKind, "foe">;

export const CARRIED_KINDS: readonly CarriedKind[] = [
	"npc",
	"location",
	"pc",
	"thread",
	"room",
	"progress",
	"item",
	"wealth",
];

export type CampaignState = { [K in CarriedKind]: Map<string, LibraryElement<K>> };

export interface CampaignSession {
	path: string;
	/** File name without ".md". */
	name: string;
}

export interface CampaignSummary extends CampaignRef {
	sessions: CampaignSession[];
	/** Everything the campaign knows after its last session. */
	state: CampaignState;
}

const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });

/** Natural order: "Session 2" before "Session 10". */
export function compareSessionPaths(a: string, b: string): number {
	return collator.compare(a, b);
}

/**
 * Parse the "Campaign folders" setting: one entry per line (commas also
 * accepted). `Campaigns/Karn` is one campaign; `Campaigns/*` makes each
 * subfolder of `Campaigns` a campaign.
 */
export function parseCampaignFolders(raw: string): CampaignRule[] {
	const seen = new Set<string>();
	const rules: CampaignRule[] = [];
	for (const part of String(raw ?? "").split(/[\n,]/)) {
		let entry = part.trim().replace(/^\/+/, "");
		if (entry === "") continue;
		let children = false;
		if (entry === "*") {
			entry = "";
			children = true;
		} else if (entry.endsWith("/*")) {
			entry = entry.slice(0, -2);
			children = true;
		}
		const folder = entry.replace(/\/+$/, "");
		const key = `${children ? "*" : "="}${folder}`;
		if (!seen.has(key)) {
			seen.add(key);
			rules.push({ folder, children });
		}
	}
	return rules;
}

function baseName(path: string): string {
	return path.slice(path.lastIndexOf("/") + 1);
}

/**
 * The campaign a note belongs to, or null. A note in a subfolder of a campaign
 * folder belongs to that campaign; where campaign folders nest, the innermost
 * one wins.
 */
export function campaignOf(path: string, rules: readonly CampaignRule[]): CampaignRef | null {
	if (!path.toLowerCase().endsWith(".md")) return null;

	let best: CampaignRef | null = null;
	for (const rule of rules) {
		const prefix = rule.folder === "" ? "" : rule.folder + "/";
		if (!path.startsWith(prefix)) continue;
		const rest = path.slice(prefix.length);

		let candidate: CampaignRef | null = null;
		if (rule.children) {
			// Only notes inside a subfolder belong to a campaign.
			const slash = rest.indexOf("/");
			if (slash > 0) {
				const child = rest.slice(0, slash);
				candidate = { id: prefix + child, name: child };
			}
		} else if (rule.folder !== "") {
			candidate = { id: rule.folder, name: baseName(rule.folder) };
		}

		if (candidate && (!best || candidate.id.length > best.id.length)) best = candidate;
	}
	return best;
}

// --- state -------------------------------------------------------------------

function emptyState(): CampaignState {
	return {
		npc: new Map(),
		location: new Map(),
		pc: new Map(),
		thread: new Map(),
		room: new Map(),
		progress: new Map(),
		item: new Map(),
		wealth: new Map(),
	};
}

function copyState(state: CampaignState): CampaignState {
	return {
		npc: new Map(state.npc),
		location: new Map(state.location),
		pc: new Map(state.pc),
		thread: new Map(state.thread),
		room: new Map(state.room),
		progress: new Map(state.progress),
		item: new Map(state.item),
		wealth: new Map(state.wealth),
	};
}

function lower(name: string): string {
	return name.trim().toLowerCase();
}

/** What one session leaves behind, on top of what came before it. */
function carryForward(previous: CampaignState, parsed: ParsedElements, source: string): CampaignState {
	const next = copyState(previous);
	const put = <K extends CarriedKind>(
		kind: K,
		name: string,
		data: LibraryElementMap[K],
		key: string = name
	): void => {
		next[kind].set(lower(key), { kind, name, data, source });
	};

	for (const e of parsed.npcs.values()) put("npc", e.name, e);
	for (const e of parsed.locations.values()) put("location", e.name, e);
	for (const e of parsed.pcs.values()) put("pc", e.name, e);
	for (const e of parsed.threads.values()) put("thread", e.name, e);
	for (const e of parsed.rooms.values()) put("room", e.id, e);
	for (const e of parsed.progress) put("progress", e.name, e, progressKey(e.type, e.name));
	for (const e of parsed.inventory.values()) {
		// Slot layouts describe one character's carrying arrangement, not an item.
		if (!e.isContainer && !e.slotParent) put("item", e.name, e);
	}
	for (const [owner, purse] of parsed.wealthByOwner) {
		if (owner !== "") put("wealth", owner, purse);
	}
	return next;
}

let layerCounter = 0;

/**
 * The base a note starts from: what the campaign knew when its session began,
 * over the shared library for anything the campaign has not touched.
 */
class CampaignLayer implements LibrarySource {
	private readonly id = ++layerCounter;

	constructor(
		private readonly state: CampaignState,
		private readonly library: () => LibrarySource | null
	) {}

	get version(): number {
		return this.id;
	}

	/** Changes with the library too, so a library edit never serves a stale parse. */
	get cacheKey(): string {
		return `campaign${this.id}.${this.library()?.version ?? 0}`;
	}

	getTables(): ReadonlyMap<string, TableDefinition> {
		return this.library()?.getTables() ?? new Map();
	}

	/** What the campaign carries for a kind (foes are not carried). */
	private carried(kind: LibraryElementKind): Map<string, LibraryElement> | undefined {
		return kind === "foe" ? undefined : this.state[kind];
	}

	getBase<K extends LibraryElementKind>(kind: K, name: string): LibraryElementMap[K] | undefined {
		const carried = this.carried(kind)?.get(lower(name));
		if (carried) return carried.data as LibraryElementMap[K];
		return this.library()?.getBase(kind, name);
	}

	list<K extends LibraryElementKind>(kind: K): readonly LibraryElement<K>[] {
		const fromLibrary = this.library()?.list(kind) ?? [];
		const carriedMap = this.carried(kind);
		if (!carriedMap) return fromLibrary;

		const carried = Array.from(carriedMap.values());
		const have = new Set(carried.map((e) => lower(e.name)));
		const rest = fromLibrary.filter((e) => !have.has(lower(e.name)));
		return [...carried, ...rest].sort((a, b) =>
			a.name.localeCompare(b.name)
		) as unknown as LibraryElement<K>[];
	}
}

// --- the index ---------------------------------------------------------------

interface CampaignData extends CampaignRef {
	sessions: Array<CampaignSession & { content: string }>;
	/** states[i] is what the campaign knew before session i; the last is the final state. */
	states: CampaignState[];
	/** layers[i] is the base for session i (and for a note sorting just before session i+1...). */
	layers: CampaignLayer[];
}

export class CampaignIndex<F extends LibraryFile = LibraryFile> {
	private rules: CampaignRule[] = [];
	/** Content of every note that sits in a campaign folder. */
	private contents = new Map<string, string>();
	private campaigns = new Map<string, CampaignData>();
	private generation = 0;

	/**
	 * @param library  The shared library, read at lookup time so it can change.
	 * @param onChange Called after campaign state is recomputed.
	 */
	constructor(
		private readonly vault: LibraryVault<F>,
		initialFolders = "",
		private readonly library: () => LibrarySource | null = () => null,
		private readonly onChange?: () => void
	) {
		this.rules = parseCampaignFolders(initialFolders);
	}

	/** Update the folder rules. Returns true if they actually changed. */
	setFolders(raw: string): boolean {
		const next = parseCampaignFolders(raw);
		const changed = JSON.stringify(next) !== JSON.stringify(this.rules);
		this.rules = next;
		return changed;
	}

	getRules(): readonly CampaignRule[] {
		return this.rules;
	}

	/** Re-read every note in a campaign folder and rebuild all campaigns. */
	async rebuild(): Promise<void> {
		const gen = ++this.generation;
		const files = this.vault.getMarkdownFiles().filter((file) => campaignOf(file.path, this.rules));

		const loaded = await Promise.all(
			files.map(async (file) => {
				try {
					return [file.path, await this.vault.cachedRead(file)] as const;
				} catch (error) {
					console.error(`Lonelog campaigns: failed to read ${file.path}`, error);
					return null;
				}
			})
		);
		// A newer rebuild started while we were reading; its result wins.
		if (gen !== this.generation) return;

		this.contents.clear();
		for (const entry of loaded) if (entry) this.contents.set(entry[0], entry[1]);
		this.campaigns.clear();
		this.recomputeAll();
	}

	/** Add or refresh one note (create/modify). Notes outside campaign folders are dropped. */
	async upsert(file: F): Promise<void> {
		const ref = campaignOf(file.path, this.rules);
		if (!ref) {
			this.remove(file.path);
			return;
		}
		try {
			const content = await this.vault.cachedRead(file);
			// The note may have left its campaign while we were reading.
			if (campaignOf(file.path, this.rules)?.id !== ref.id) return;
			if (this.contents.get(file.path) === content) return;
			this.contents.set(file.path, content);
			this.recompute(ref.id);
		} catch (error) {
			console.error(`Lonelog campaigns: failed to read ${file.path}`, error);
		}
	}

	remove(path: string): void {
		if (!this.contents.delete(path)) return;
		// The campaign is derived from the path, which still names it.
		const ref = campaignOf(path, this.rules);
		if (ref) this.recompute(ref.id);
	}

	async rename(oldPath: string, file: F): Promise<void> {
		this.remove(oldPath);
		await this.upsert(file);
	}

	/** Recompute everything, e.g. after the library changed underneath the campaigns. */
	recomputeAll(): void {
		const ids = new Set<string>();
		for (const path of this.contents.keys()) {
			const ref = campaignOf(path, this.rules);
			if (ref) ids.add(ref.id);
		}
		this.campaigns.clear();
		for (const id of ids) this.build(id);
		this.onChange?.();
	}

	/** All campaigns, by name. */
	getCampaigns(): CampaignSummary[] {
		return Array.from(this.campaigns.values())
			.map((c) => this.summarize(c))
			.sort((a, b) => a.name.localeCompare(b.name));
	}

	/** The campaign a note belongs to, with its sessions and final state. */
	getCampaign(path: string): CampaignSummary | null {
		const ref = campaignOf(path, this.rules);
		const data = ref ? this.campaigns.get(ref.id) : undefined;
		return data ? this.summarize(data) : null;
	}

	/**
	 * The base source for a note: what its campaign knew when the note's session
	 * began. Null when the note is not in a campaign. A note that is not a
	 * session yet (new, or still empty) starts from the sessions sorting before it.
	 */
	layerFor(path: string): LibrarySource | null {
		const ref = campaignOf(path, this.rules);
		const data = ref ? this.campaigns.get(ref.id) : undefined;
		if (!data) return null;

		const at = data.sessions.findIndex((s) => s.path === path);
		if (at >= 0) return data.layers[at] ?? null;

		const before = data.sessions.filter((s) => compareSessionPaths(s.path, path) < 0).length;
		return data.layers[before] ?? null;
	}

	private summarize(data: CampaignData): CampaignSummary {
		return {
			id: data.id,
			name: data.name,
			sessions: data.sessions.map(({ path, name }) => ({ path, name })),
			state: data.states[data.states.length - 1] ?? emptyState(),
		};
	}

	private recompute(id: string): void {
		this.build(id);
		this.onChange?.();
	}

	/** Parse a campaign's sessions in order, carrying state from one to the next. */
	private build(id: string): void {
		const paths = Array.from(this.contents.keys())
			.filter((path) => campaignOf(path, this.rules)?.id === id)
			.sort(compareSessionPaths);

		const sessions = paths
			.map((path) => ({ path, content: this.contents.get(path) ?? "" }))
			.filter((s) => isLonelogContent(s.content))
			.map((s) => ({ ...s, name: baseName(s.path).replace(/\.md$/i, "") }));

		if (sessions.length === 0) {
			this.campaigns.delete(id);
			return;
		}

		// A session's base depends only on the sessions before it, so everything
		// up to the first session that changed is reused as it is.
		const previous = this.campaigns.get(id);
		let reuse = 0;
		if (previous) {
			while (
				reuse < sessions.length &&
				reuse < previous.sessions.length &&
				previous.sessions[reuse]?.path === sessions[reuse]?.path &&
				previous.sessions[reuse]?.content === sessions[reuse]?.content
			) {
				reuse++;
			}
		}

		const states: CampaignState[] = previous
			? previous.states.slice(0, reuse + 1)
			: [emptyState()];
		const layers: CampaignLayer[] = previous
			? previous.layers.slice(0, reuse + 1)
			: [new CampaignLayer(states[0] as CampaignState, this.library)];

		for (const [index, session] of sessions.entries()) {
			if (index < reuse) continue;
			const layer = layers[index] as CampaignLayer;
			let next = states[index] as CampaignState;
			try {
				const parsed = NotationParser.parse(session.content, { useLibrary: true, source: layer });
				next = carryForward(next, parsed, session.path);
			} catch (error) {
				// One unreadable session must not lose the ones before it.
				console.error(`Lonelog campaigns: failed to parse ${session.path}`, error);
			}
			states.push(next);
			layers.push(new CampaignLayer(next, this.library));
		}

		this.campaigns.set(id, { id, name: baseName(id), sessions, states, layers });
	}
}
