import type { TFile } from "obsidian";
import { NotationParser, type ParsedElements } from "../utils/parser";
import { PartylogParser, type PartylogParsedDocument } from "../utils/partylog-parser";
import { isLonelogContent } from "./detect";
import { readMarkdownFile } from "./files";
import { wealthByOwnerToArray } from "./resources";
import { mapValuesToArray } from "./text";
import type {
	ApiContext,
	LonelogApi,
	LonelogApiAdapterSnapshot,
	LonelogApiCombatJsonDocument,
	LonelogApiDungeonJsonDocument,
	LonelogApiLonelogJsonDocument,
	LonelogApiPartylogJsonDocument,
	LonelogApiProgressJsonDocument,
	LonelogApiResourcesJsonDocument,
} from "./types";

function mapEntriesToKeyValueArray(map: Map<string, string>): Array<{ currency: string; amount: string }> {
	return Array.from(map.entries()).map(([currency, amount]) => ({ currency, amount }));
}

function serializeCombatEncounters(encounters: ParsedElements["combat"]): LonelogApiLonelogJsonDocument["combat"] {
	return encounters.map((encounter) => ({
		id: encounter.id,
		startLine: encounter.startLine,
		endLine: encounter.endLine,
		currentRound: encounter.currentRound,
		combatants: Array.from(encounter.combatants.values()),
		isClosed: encounter.isClosed,
	}));
}

function toLonelogJson(parsed: ParsedElements): LonelogApiLonelogJsonDocument {
	return {
		npcs: mapValuesToArray(parsed.npcs),
		locations: mapValuesToArray(parsed.locations),
		threads: mapValuesToArray(parsed.threads),
		pcs: mapValuesToArray(parsed.pcs),
		rooms: mapValuesToArray(parsed.rooms),
		inventory: mapValuesToArray(parsed.inventory),
		wealth: mapEntriesToKeyValueArray(parsed.wealth),
		wealthByOwner: wealthByOwnerToArray(parsed.wealthByOwner),
		progress: parsed.progress,
		sessions: parsed.sessions,
		combat: serializeCombatEncounters(parsed.combat),
	};
}

function toPartylogJson(parsed: PartylogParsedDocument): LonelogApiPartylogJsonDocument {
	return {
		hasPartylogBlocks: parsed.hasPartylogBlocks,
		blockCount: parsed.blockCount,
		sessions: parsed.sessions,
		pcs: mapValuesToArray(parsed.pcs),
		npcs: mapValuesToArray(parsed.npcs),
		locations: mapValuesToArray(parsed.locations),
		threads: mapValuesToArray(parsed.threads),
		rooms: mapValuesToArray(parsed.rooms),
		inventory: mapValuesToArray(parsed.inventory),
		wealth: mapEntriesToKeyValueArray(parsed.wealth),
		wealthByOwner: wealthByOwnerToArray(parsed.wealthByOwner),
		progress: parsed.progress,
		combat: serializeCombatEncounters(parsed.combat),
		timeline: parsed.timeline,
		roster: mapValuesToArray(parsed.roster),
		partyResources: mapValuesToArray(parsed.partyResources),
		factions: mapValuesToArray(parsed.factions),
		goals: mapValuesToArray(parsed.goals),
		quests: mapValuesToArray(parsed.quests),
		loot: mapValuesToArray(parsed.loot),
		advancements: parsed.advancements,
		ooc: parsed.ooc,
		dialogue: parsed.dialogue,
		meta: parsed.meta,
		narrativeBlocks: parsed.narrativeBlocks,
		campaignHeader: parsed.campaignHeader,
		tables: Array.from(parsed.tables.entries()).map(([name, definition]) => ({ name, definition })),
		generatorBlocks: parsed.generatorBlocks,
		sessionEnds: parsed.sessionEnds,
		interludes: parsed.interludes,
		authorityWarnings: parsed.authorityWarnings,
	};
}

function toDungeonJson(parsed: ParsedElements): LonelogApiDungeonJsonDocument {
	return {
		rooms: mapValuesToArray(parsed.rooms),
	};
}

function toResourcesJson(parsed: ParsedElements): LonelogApiResourcesJsonDocument {
	return {
		inventory: mapValuesToArray(parsed.inventory),
		wealth: mapEntriesToKeyValueArray(parsed.wealth),
		wealthByOwner: wealthByOwnerToArray(parsed.wealthByOwner),
	};
}

function toCombatJson(parsed: ParsedElements): LonelogApiCombatJsonDocument {
	return {
		encounters: serializeCombatEncounters(parsed.combat),
	};
}

function toProgressJson(parsed: ParsedElements): LonelogApiProgressJsonDocument {
	return {
		progress: parsed.progress,
	};
}

export function toAdapterSnapshot(content: string): LonelogApiAdapterSnapshot {
	const lonelogParsed = NotationParser.parse(content);
	const partylogParsed = PartylogParser.parse(content);
	return {
		isLonelogNote: isLonelogContent(content),
		hasPartylogBlocks: partylogParsed.hasPartylogBlocks,
		lonelog: toLonelogJson(lonelogParsed),
		partylog: toPartylogJson(partylogParsed),
		dungeon: toDungeonJson(lonelogParsed),
		resources: toResourcesJson(lonelogParsed),
		combat: toCombatJson(lonelogParsed),
		progress: toProgressJson(lonelogParsed),
	};
}

export function createJsonApi({ host }: ApiContext): LonelogApi["json"] {
	return {
		lonelog: {
			content(content: string): LonelogApiLonelogJsonDocument {
				return toLonelogJson(NotationParser.parse(content));
			},
			async file(file: TFile): Promise<LonelogApiLonelogJsonDocument> {
				const content = await readMarkdownFile(host, file);
				return toLonelogJson(NotationParser.parse(content));
			},
		},
		partylog: {
			content(content: string): LonelogApiPartylogJsonDocument {
				return toPartylogJson(PartylogParser.parse(content));
			},
			async file(file: TFile): Promise<LonelogApiPartylogJsonDocument> {
				const content = await readMarkdownFile(host, file);
				return toPartylogJson(PartylogParser.parse(content));
			},
		},
		dungeon: {
			content(content: string): LonelogApiDungeonJsonDocument {
				return toDungeonJson(NotationParser.parse(content));
			},
			async file(file: TFile): Promise<LonelogApiDungeonJsonDocument> {
				const content = await readMarkdownFile(host, file);
				return toDungeonJson(NotationParser.parse(content));
			},
		},
		resources: {
			content(content: string): LonelogApiResourcesJsonDocument {
				return toResourcesJson(NotationParser.parse(content));
			},
			async file(file: TFile): Promise<LonelogApiResourcesJsonDocument> {
				const content = await readMarkdownFile(host, file);
				return toResourcesJson(NotationParser.parse(content));
			},
		},
		combat: {
			content(content: string): LonelogApiCombatJsonDocument {
				return toCombatJson(NotationParser.parse(content));
			},
			async file(file: TFile): Promise<LonelogApiCombatJsonDocument> {
				const content = await readMarkdownFile(host, file);
				return toCombatJson(NotationParser.parse(content));
			},
		},
		progress: {
			content(content: string): LonelogApiProgressJsonDocument {
				return toProgressJson(NotationParser.parse(content));
			},
			async file(file: TFile): Promise<LonelogApiProgressJsonDocument> {
				const content = await readMarkdownFile(host, file);
				return toProgressJson(NotationParser.parse(content));
			},
		},
	};
}
