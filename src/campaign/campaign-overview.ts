/**
 * What the campaign view shows, as plain data, so it can be tested without a DOM.
 */

import { NotationParser } from "../utils/parser";
import type { CampaignSession, CampaignSummary } from "./campaign-index";

export interface CampaignOverviewOptions {
	/** Hide NPCs carrying an archive tag (e.g. dead, retired). */
	enableNpcArchiving: boolean;
	/** Comma-separated archive tags, as in the settings. */
	npcArchiveTags: string;
}

export interface OverviewEntity {
	name: string;
	tags: string[];
}

export interface OverviewTracker {
	type: "clock" | "track" | "timer";
	name: string;
	/** "3/6" or "5". */
	value: string;
}

export interface OverviewPurse {
	/** "" for the older owner-less form. */
	owner: string;
	entries: Array<{ currency: string; amount: string }>;
}

export interface OverviewItem {
	name: string;
	quantity: string;
	properties: string[];
}

export interface CampaignOverview {
	name: string;
	sessions: CampaignSession[];
	openThreads: Array<{ name: string; state: string }>;
	closedThreads: number;
	party: OverviewEntity[];
	npcs: OverviewEntity[];
	archivedNpcs: number;
	locations: OverviewEntity[];
	trackers: OverviewTracker[];
	wealth: OverviewPurse[];
	inventory: OverviewItem[];
}

const byName = <T extends { name: string }>(a: T, b: T): number => a.name.localeCompare(b.name);

/** A thread is open until it is closed (the same rule the public API uses). */
function isOpen(state: string): boolean {
	return state.trim().toLowerCase() !== "closed";
}

export function buildCampaignOverview(
	summary: CampaignSummary,
	options: CampaignOverviewOptions
): CampaignOverview {
	const { state } = summary;

	const threads = Array.from(state.thread.values()).map((e) => ({
		name: e.data.name,
		state: e.data.state,
	}));

	const entities = (list: Iterable<{ data: { name: string; tags: string[] } }>): OverviewEntity[] =>
		Array.from(list, (e) => ({ name: e.data.name, tags: [...e.data.tags] }));

	const npcsAll = entities(state.npc.values());
	const npcs = options.enableNpcArchiving
		? npcsAll.filter((n) => !NotationParser.isArchived(n.tags, options.npcArchiveTags))
		: npcsAll;

	const order = { clock: 0, track: 1, timer: 2 } as const;
	const trackers = Array.from(state.progress.values())
		.map((e) => ({
			type: e.data.type,
			name: e.data.name,
			value: e.data.max !== undefined ? `${e.data.current}/${e.data.max}` : String(e.data.current),
		}))
		.sort((a, b) => order[a.type] - order[b.type] || a.name.localeCompare(b.name));

	const wealth = Array.from(state.wealth.values())
		.map((e) => ({
			owner: e.name,
			entries: Array.from(e.data.currencies.entries()).map(([currency, amount]) => ({ currency, amount })),
		}))
		.filter((purse) => purse.entries.length > 0)
		.sort((a, b) => a.owner.localeCompare(b.owner));

	const inventory = Array.from(state.item.values())
		.map((e) => ({ name: e.data.name, quantity: e.data.quantity, properties: [...e.data.properties] }))
		.sort(byName);

	return {
		name: summary.name,
		sessions: summary.sessions,
		openThreads: threads.filter((t) => isOpen(t.state)).sort(byName),
		closedThreads: threads.filter((t) => !isOpen(t.state)).length,
		party: entities(state.pc.values()).sort(byName),
		npcs: npcs.sort(byName),
		archivedNpcs: npcsAll.length - npcs.length,
		locations: entities(state.location.values()).sort(byName),
		trackers,
		wealth,
		inventory,
	};
}
