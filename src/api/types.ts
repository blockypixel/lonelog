import type { App, TFile } from "obsidian";
import type { LonelogSettings } from "../settings";
import type { Token } from "../utils/lonelog-tokenizer";
import type { ParsedElements, ParsedItem, ParsedProgress, ParsedRoom } from "../utils/parser";
import type { PartylogParsedDocument } from "../utils/partylog-parser";
import type { LONELOG_API_ERROR_CODES, LonelogApiError } from "./errors";
import type { LonelogApiEvents } from "./events";

export const LONELOG_API_VERSION = "1" as const;

export interface LonelogApiHost {
	app: Pick<App, "vault" | "metadataCache" | "workspace">;
	manifest?: {
		id: string;
		name: string;
		version: string;
		minAppVersion: string;
	};
	settings: LonelogSettings;
	activateView(viewType: string): Promise<void>;
	showViewSelectorMenu(evt?: MouseEvent): void;
}

export interface LonelogApiInfo {
	id: string;
	name: string;
	version: string;
	minAppVersion: string;
	apiVersion: typeof LONELOG_API_VERSION;
}

export interface LonelogApiModuleInfo {
	name: string;
	version: "1";
	stability: "stable";
	deprecated: false;
	replacement?: null;
}

export interface LonelogApiStabilityPolicy {
	apiVersion: typeof LONELOG_API_VERSION;
	defaultStability: "stable";
	additiveChangesWithinV1: true;
	breakingChangesRequireNewApiVersion: true;
	deprecatedSurfaceRemainsUntilNextApiVersion: true;
}

export interface LonelogApiEventRef {
	name: keyof LonelogApiEventMap;
	id: number;
}

export interface LonelogApiEventMap {
	"settings-changed": {
		settings: Readonly<LonelogSettings>;
	};
	"note-changed": {
		file: TFile;
		isLonelogNote: boolean;
		hasPartylogBlocks: boolean;
	};
	"view-opened": {
		viewType: string;
	};
	"progress-mutated": {
		target: "content" | "file";
		file?: TFile;
		tag: string;
		updated: boolean;
		inserted: boolean;
		input: LonelogApiProgressTagInput;
	};
	"resources-inventory-appended": {
		target: "content" | "file";
		file?: TFile;
		tag: string;
		input: LonelogApiInventoryTagInput;
	};
	"resources-wealth-upserted": {
		target: "content" | "file";
		file?: TFile;
		tag: string;
		updated: boolean;
		inserted: boolean;
		input: LonelogApiWealthCurrencyInput;
	};
	"dungeon-room-upserted": {
		target: "content" | "file";
		file?: TFile;
		tag: string;
		updated: boolean;
		inserted: boolean;
		input: LonelogApiRoomTagInput;
	};
	"partylog-entry-appended": {
		target: "content" | "file";
		file?: TFile;
		entry: string;
		input: LonelogApiPartylogEntryInput;
	};
	"partylog-tag-appended": {
		target: "content" | "file";
		file?: TFile;
		tag: string;
		input: LonelogApiPartylogTagInput;
	};
	"partylog-tag-mutated": {
		target: "content" | "file";
		file?: TFile;
		tag: string;
		action: "upsert-goal" | "upsert-quest" | "upsert-faction" | "upsert-thread" | "upsert-party";
	};
	"resources-inventory-mutated": {
		target: "content" | "file";
		file?: TFile;
		tag: string;
		action: "set" | "delta" | "properties" | "move";
	};
	"combat-encounter-created": {
		target: "content" | "file";
		file?: TFile;
		block: string;
	};
	"combat-combatant-added": {
		target: "content" | "file";
		file?: TFile;
		tag: string;
	};
	"combat-combatant-updated": {
		target: "content" | "file";
		file?: TFile;
		tag: string;
	};
	"combat-combatant-removed": {
		target: "content" | "file";
		file?: TFile;
		name: string;
	};
	"combat-round-advanced": {
		target: "content" | "file";
		file?: TFile;
		roundLine: string;
	};
	"combat-encounter-closed": {
		target: "content" | "file";
		file?: TFile;
		block: string;
	};
}

export interface LonelogApi {
	apiVersion: typeof LONELOG_API_VERSION;
	capabilities: {
		get(): LonelogApiCapabilities;
	};
	adapters: {
		content(content: string): LonelogApiAdapterSnapshot;
		file(file: TFile): Promise<LonelogApiFileAdapterSnapshot>;
		activeFile(): Promise<LonelogApiFileAdapterSnapshot | null>;
	};
	json: {
		lonelog: {
			content(content: string): LonelogApiLonelogJsonDocument;
			file(file: TFile): Promise<LonelogApiLonelogJsonDocument>;
		};
		partylog: {
			content(content: string): LonelogApiPartylogJsonDocument;
			file(file: TFile): Promise<LonelogApiPartylogJsonDocument>;
		};
		dungeon: {
			content(content: string): LonelogApiDungeonJsonDocument;
			file(file: TFile): Promise<LonelogApiDungeonJsonDocument>;
		};
		resources: {
			content(content: string): LonelogApiResourcesJsonDocument;
			file(file: TFile): Promise<LonelogApiResourcesJsonDocument>;
		};
		combat: {
			content(content: string): LonelogApiCombatJsonDocument;
			file(file: TFile): Promise<LonelogApiCombatJsonDocument>;
		};
		progress: {
			content(content: string): LonelogApiProgressJsonDocument;
			file(file: TFile): Promise<LonelogApiProgressJsonDocument>;
		};
	};
	addons: {
		getStatus(): LonelogApiAddonStatus;
	};
	dungeon: {
		parseContent(content: string): ParsedElements["rooms"];
		parseFile(file: TFile): Promise<ParsedElements["rooms"]>;
		listRooms(content: string): ParsedRoom[];
		getRoom(content: string, id: string): ParsedRoom | null;
		getLatestRoom(content: string, id?: string): ParsedRoom | null;
		isEnabled(): boolean;
		openView(): Promise<void>;
		serialize: {
			roomTag(input: LonelogApiRoomTagInput): string;
		};
		mutate: {
			upsertRoomInContent(content: string, input: LonelogApiRoomTagInput): LonelogApiMutationResult<string>;
			upsertRoomInFile(file: TFile, input: LonelogApiRoomTagInput): Promise<LonelogApiMutationResult<string>>;
			addStatusInContent(content: string, roomId: string, status: string): LonelogApiMutationResult<string>;
			addStatusInFile(file: TFile, roomId: string, status: string): Promise<LonelogApiMutationResult<string>>;
			removeStatusInContent(content: string, roomId: string, status: string): LonelogApiMutationResult<string>;
			removeStatusInFile(file: TFile, roomId: string, status: string): Promise<LonelogApiMutationResult<string>>;
			addExitInContent(content: string, roomId: string, exit: string): LonelogApiMutationResult<string>;
			addExitInFile(file: TFile, roomId: string, exit: string): Promise<LonelogApiMutationResult<string>>;
			removeExitInContent(content: string, roomId: string, exit: string): LonelogApiMutationResult<string>;
			removeExitInFile(file: TFile, roomId: string, exit: string): Promise<LonelogApiMutationResult<string>>;
		};
	};
	resources: {
		parseContent(content: string): {
			inventory: ParsedElements["inventory"];
			wealth: ParsedElements["wealth"];
			wealthByOwner: ParsedElements["wealthByOwner"];
		};
		parseFile(file: TFile): Promise<{
			inventory: ParsedElements["inventory"];
			wealth: ParsedElements["wealth"];
			wealthByOwner: ParsedElements["wealthByOwner"];
		}>;
		listInventory(content: string): ParsedItem[];
		getInventoryItem(content: string, name: string): ParsedItem | null;
		listWealth(content: string): Array<{ currency: string; amount: string }>;
		listWealthByOwner(content: string): LonelogApiWealthOwnerEntry[];
		isEnabled(): boolean;
		openView(): Promise<void>;
		serialize: {
			inventoryTag(input: LonelogApiInventoryTagInput): string;
			wealthTag(input: LonelogApiWealthTagInput): string;
			inventoryDeltaTag(input: LonelogApiInventoryDeltaInput): string;
			inventoryPropertyTag(input: LonelogApiInventoryPropertyMutationInput): string;
		};
		mutate: {
			appendInventoryToContent(content: string, input: LonelogApiInventoryTagInput): LonelogApiMutationResult<string>;
			appendInventoryToFile(file: TFile, input: LonelogApiInventoryTagInput): Promise<LonelogApiMutationResult<string>>;
			setInventoryItemInContent(content: string, input: LonelogApiInventoryTagInput): LonelogApiMutationResult<string>;
			setInventoryItemInFile(file: TFile, input: LonelogApiInventoryTagInput): Promise<LonelogApiMutationResult<string>>;
			adjustInventoryItemInContent(content: string, input: LonelogApiInventoryDeltaInput): LonelogApiMutationResult<string>;
			adjustInventoryItemInFile(file: TFile, input: LonelogApiInventoryDeltaInput): Promise<LonelogApiMutationResult<string>>;
			updateInventoryPropertiesInContent(content: string, input: LonelogApiInventoryPropertyMutationInput): LonelogApiMutationResult<string>;
			updateInventoryPropertiesInFile(file: TFile, input: LonelogApiInventoryPropertyMutationInput): Promise<LonelogApiMutationResult<string>>;
			moveInventoryItemInContent(content: string, input: LonelogApiInventoryMoveInput): LonelogApiMutationResult<string>;
			moveInventoryItemInFile(file: TFile, input: LonelogApiInventoryMoveInput): Promise<LonelogApiMutationResult<string>>;
			upsertWealthInContent(content: string, input: LonelogApiWealthCurrencyInput): LonelogApiMutationResult<string>;
			upsertWealthInFile(file: TFile, input: LonelogApiWealthCurrencyInput): Promise<LonelogApiMutationResult<string>>;
		};
	};
	combat: {
		parseContent(content: string): ParsedElements["combat"];
		parseFile(file: TFile): Promise<ParsedElements["combat"]>;
		listEncounters(content: string): ParsedElements["combat"];
		getEncounter(content: string, id: string): ParsedElements["combat"][number] | null;
		getLatestEncounter(content: string): ParsedElements["combat"][number] | null;
		openView(): Promise<void>;
		serialize: {
			encounterBlock(): string;
			combatantTag(input: LonelogApiCombatantInput): string;
			roundLine(round: number): string;
			closeBlock(): string;
		};
		mutate: {
			createEncounterInContent(content: string): LonelogApiMutationResult<string>;
			createEncounterInFile(file: TFile): Promise<LonelogApiMutationResult<string>>;
			addCombatantInContent(content: string, input: LonelogApiCombatantInput): LonelogApiMutationResult<string>;
			addCombatantInFile(file: TFile, input: LonelogApiCombatantInput): Promise<LonelogApiMutationResult<string>>;
			addCombatantToEncounterInContent(content: string, encounterId: string, input: LonelogApiCombatantInput): LonelogApiMutationResult<string>;
			addCombatantToEncounterInFile(file: TFile, encounterId: string, input: LonelogApiCombatantInput): Promise<LonelogApiMutationResult<string>>;
			updateCombatantInContent(content: string, encounterId: string, input: LonelogApiCombatantUpdateInput): LonelogApiMutationResult<string>;
			updateCombatantInFile(file: TFile, encounterId: string, input: LonelogApiCombatantUpdateInput): Promise<LonelogApiMutationResult<string>>;
			removeCombatantInContent(content: string, encounterId: string, name: string): LonelogApiMutationResult<string>;
			removeCombatantInFile(file: TFile, encounterId: string, name: string): Promise<LonelogApiMutationResult<string>>;
			advanceRoundInContent(content: string, round: number): LonelogApiMutationResult<string>;
			advanceRoundInFile(file: TFile, round: number): Promise<LonelogApiMutationResult<string>>;
			advanceRoundInEncounterInContent(content: string, encounterId: string, round: number): LonelogApiMutationResult<string>;
			advanceRoundInEncounterInFile(file: TFile, encounterId: string, round: number): Promise<LonelogApiMutationResult<string>>;
			closeEncounterInContent(content: string): LonelogApiMutationResult<string>;
			closeEncounterInFile(file: TFile): Promise<LonelogApiMutationResult<string>>;
			closeEncounterByIdInContent(content: string, encounterId: string): LonelogApiMutationResult<string>;
			closeEncounterByIdInFile(file: TFile, encounterId: string): Promise<LonelogApiMutationResult<string>>;
		};
	};
	progress: {
		parseContent(content: string): ParsedElements["progress"];
		parseFile(file: TFile): Promise<ParsedElements["progress"]>;
		list(content: string): ParsedProgress[];
		get(content: string, name: string, kind?: ParsedProgress["type"]): ParsedProgress | null;
		getLatestTrack(content: string, name?: string): ParsedProgress | null;
		openView(): Promise<void>;
		serialize: {
			tag(input: LonelogApiProgressTagInput): string;
		};
		mutate: {
			upsertInContent(content: string, input: LonelogApiProgressTagInput): LonelogApiMutationResult<string>;
			upsertInFile(file: TFile, input: LonelogApiProgressTagInput): Promise<LonelogApiMutationResult<string>>;
		};
	};
	partylog: {
		parseContent(content: string): PartylogParsedDocument;
		parseFile(file: TFile): Promise<PartylogParsedDocument>;
		hasBlocks(target: TFile | string): Promise<boolean>;
		getLatestBlockIndex(content: string): number | null;
		getOpenThreads(content: string): Array<{ name: string; state: string }>;
		getActiveGoals(content: string): Array<{ name: string; state: string; type: "goal" | "quest" }>;
		getPartyResource(content: string, key: string): { key: string; value: string } | null;
		isEnabled(): boolean;
		openView(): Promise<void>;
		serialize: {
			entry(input: LonelogApiPartylogEntryInput): string;
			tag(input: LonelogApiPartylogTagInput): string;
		};
		mutate: {
			appendEntryToContent(content: string, input: LonelogApiPartylogEntryInput): LonelogApiMutationResult<string>;
			appendEntryToFile(file: TFile, input: LonelogApiPartylogEntryInput): Promise<LonelogApiMutationResult<string>>;
			appendEntryToBlockInContent(content: string, blockIndex: number, input: LonelogApiPartylogEntryInput): LonelogApiMutationResult<string>;
			appendEntryToBlockInFile(file: TFile, blockIndex: number, input: LonelogApiPartylogEntryInput): Promise<LonelogApiMutationResult<string>>;
			appendTagToContent(content: string, input: LonelogApiPartylogTagInput): LonelogApiMutationResult<string>;
			appendTagToFile(file: TFile, input: LonelogApiPartylogTagInput): Promise<LonelogApiMutationResult<string>>;
			appendTagToBlockInContent(content: string, blockIndex: number, input: LonelogApiPartylogTagInput): LonelogApiMutationResult<string>;
			appendTagToBlockInFile(file: TFile, blockIndex: number, input: LonelogApiPartylogTagInput): Promise<LonelogApiMutationResult<string>>;
			upsertGoalInContent(content: string, input: LonelogApiPartylogTagInput, blockIndex?: number): LonelogApiMutationResult<string>;
			upsertGoalInFile(file: TFile, input: LonelogApiPartylogTagInput, blockIndex?: number): Promise<LonelogApiMutationResult<string>>;
			upsertQuestInContent(content: string, input: LonelogApiPartylogTagInput, blockIndex?: number): LonelogApiMutationResult<string>;
			upsertQuestInFile(file: TFile, input: LonelogApiPartylogTagInput, blockIndex?: number): Promise<LonelogApiMutationResult<string>>;
			upsertFactionInContent(content: string, input: LonelogApiPartylogTagInput, blockIndex?: number): LonelogApiMutationResult<string>;
			upsertFactionInFile(file: TFile, input: LonelogApiPartylogTagInput, blockIndex?: number): Promise<LonelogApiMutationResult<string>>;
			upsertThreadInContent(content: string, input: LonelogApiPartylogTagInput, blockIndex?: number): LonelogApiMutationResult<string>;
			upsertThreadInFile(file: TFile, input: LonelogApiPartylogTagInput, blockIndex?: number): Promise<LonelogApiMutationResult<string>>;
			upsertPartyInContent(content: string, input: LonelogApiPartylogTagInput, blockIndex?: number): LonelogApiMutationResult<string>;
			upsertPartyInFile(file: TFile, input: LonelogApiPartylogTagInput, blockIndex?: number): Promise<LonelogApiMutationResult<string>>;
		};
	};
	info: {
		get(): LonelogApiInfo;
		getModules(): Record<string, LonelogApiModuleInfo>;
		getStabilityPolicy(): LonelogApiStabilityPolicy;
	};
	errors: {
		codes: typeof LONELOG_API_ERROR_CODES;
		isLonelogApiError(error: unknown): error is LonelogApiError;
	};
	events: {
		on<K extends keyof LonelogApiEventMap>(
			name: K,
			callback: (payload: LonelogApiEventMap[K]) => unknown
		): LonelogApiEventRef;
		off<K extends keyof LonelogApiEventMap>(
			name: K,
			callback: (payload: LonelogApiEventMap[K]) => unknown
		): void;
		offref(ref: LonelogApiEventRef): void;
	};
	parse: {
		content(content: string): ParsedElements;
		file(file: TFile): Promise<ParsedElements>;
		isLonelogNote(target: TFile | string): Promise<boolean>;
		partylog: {
			content(content: string): PartylogParsedDocument;
			file(file: TFile): Promise<PartylogParsedDocument>;
			hasBlocks(target: TFile | string): Promise<boolean>;
		};
	};
	tokenize: {
		line(line: string): Token[];
		lines(lines: string[]): Token[][];
	};
	settings: {
		get(): Readonly<LonelogSettings>;
	};
	views: {
		openDashboard(): Promise<void>;
		openProgressTracker(): Promise<void>;
		openThreadBrowser(): Promise<void>;
		openSceneNavigator(): Promise<void>;
		openCombatTracker(): Promise<void>;
		openDungeonStatus(): Promise<void>;
		openResources(): Promise<void>;
		openPartylogDashboard(): Promise<void>;
		openViewSelector(): void;
	};
}

export interface LonelogApiCapabilities {
	apiVersion: typeof LONELOG_API_VERSION;
	adapters: {
		content: true;
		file: true;
		activeFile: true;
	};
	addons: {
		getStatus: true;
		dungeon: true;
		resources: true;
		combat: true;
		progress: true;
		partylog: true;
	};
	errors: {
		lonelogApiError: true;
		fileReadFailed: true;
		fileWriteFailed: true;
		invalidFileType: true;
		invalidInput: true;
	};
	info: {
		get: true;
		getModules: true;
		getStabilityPolicy: true;
	};
	events: {
		settingsChanged: true;
		noteChanged: true;
		viewOpened: true;
		progressMutated: true;
		resourcesInventoryAppended: true;
		resourcesWealthUpserted: true;
		dungeonRoomUpserted: true;
		partylogEntryAppended: true;
		partylogTagAppended: true;
		partylogTagMutated: true;
		resourcesInventoryMutated: true;
		combatEncounterCreated: true;
		combatCombatantAdded: true;
		combatCombatantUpdated: true;
		combatCombatantRemoved: true;
		combatRoundAdvanced: true;
		combatEncounterClosed: true;
	};
	json: {
		lonelog: true;
		partylog: true;
		dungeon: true;
		resources: true;
		combat: true;
		progress: true;
	};
	parsers: {
		lonelog: true;
		partylog: true;
	};
	tokenize: {
		line: true;
		lines: true;
	};
	settings: {
		get: true;
	};
	views: {
		dashboard: true;
		progressTracker: true;
		threadBrowser: true;
		sceneNavigator: true;
		combatTracker: true;
		dungeonStatus: true;
		resources: true;
		partylogDashboard: true;
		viewSelector: true;
	};
}

export interface LonelogApiAddonStatus {
	dungeon: boolean;
	resources: boolean;
	partylog: boolean;
}

export interface LonelogApiLonelogJsonDocument {
	npcs: ParsedElements["npcs"] extends Map<unknown, infer TValue> ? TValue[] : never;
	locations: ParsedElements["locations"] extends Map<unknown, infer TValue> ? TValue[] : never;
	threads: ParsedElements["threads"] extends Map<unknown, infer TValue> ? TValue[] : never;
	pcs: ParsedElements["pcs"] extends Map<unknown, infer TValue> ? TValue[] : never;
	rooms: ParsedElements["rooms"] extends Map<unknown, infer TValue> ? TValue[] : never;
	inventory: ParsedElements["inventory"] extends Map<unknown, infer TValue> ? TValue[] : never;
	wealth: Array<{ currency: string; amount: string }>;
	/** Wealth per owner; owner is "" for the older owner-less form. */
	wealthByOwner: LonelogApiWealthOwnerEntry[];
	progress: ParsedProgress[];
	sessions: ParsedElements["sessions"];
	combat: Array<{
		id: string;
		startLine: number;
		endLine?: number;
		currentRound: number;
		combatants: Array<{
			name: string;
			type: "pc" | "foe" | "ally";
			stats: string[];
			line: number;
		}>;
		isClosed: boolean;
	}>;
}

export interface LonelogApiPartylogJsonDocument {
	hasPartylogBlocks: boolean;
	blockCount: number;
	sessions: PartylogParsedDocument["sessions"];
	pcs: PartylogParsedDocument["pcs"] extends Map<unknown, infer TValue> ? TValue[] : never;
	npcs: PartylogParsedDocument["npcs"] extends Map<unknown, infer TValue> ? TValue[] : never;
	locations: PartylogParsedDocument["locations"] extends Map<unknown, infer TValue> ? TValue[] : never;
	threads: PartylogParsedDocument["threads"] extends Map<unknown, infer TValue> ? TValue[] : never;
	rooms: PartylogParsedDocument["rooms"] extends Map<unknown, infer TValue> ? TValue[] : never;
	inventory: PartylogParsedDocument["inventory"] extends Map<unknown, infer TValue> ? TValue[] : never;
	wealth: Array<{ currency: string; amount: string }>;
	/** Wealth per owner; owner is "" for the older owner-less form. */
	wealthByOwner: LonelogApiWealthOwnerEntry[];
	progress: PartylogParsedDocument["progress"];
	combat: LonelogApiLonelogJsonDocument["combat"];
	timeline: PartylogParsedDocument["timeline"];
	roster: PartylogParsedDocument["roster"] extends Map<unknown, infer TValue> ? TValue[] : never;
	partyResources: PartylogParsedDocument["partyResources"] extends Map<unknown, infer TValue> ? TValue[] : never;
	factions: PartylogParsedDocument["factions"] extends Map<unknown, infer TValue> ? TValue[] : never;
	goals: PartylogParsedDocument["goals"] extends Map<unknown, infer TValue> ? TValue[] : never;
	quests: PartylogParsedDocument["quests"] extends Map<unknown, infer TValue> ? TValue[] : never;
	loot: PartylogParsedDocument["loot"] extends Map<unknown, infer TValue> ? TValue[] : never;
	advancements: PartylogParsedDocument["advancements"];
	ooc: PartylogParsedDocument["ooc"];
	dialogue: PartylogParsedDocument["dialogue"];
	meta: PartylogParsedDocument["meta"];
	narrativeBlocks: PartylogParsedDocument["narrativeBlocks"];
	campaignHeader: PartylogParsedDocument["campaignHeader"];
	tables: Array<{ name: string; definition: unknown }>;
	generatorBlocks: PartylogParsedDocument["generatorBlocks"];
	sessionEnds: PartylogParsedDocument["sessionEnds"];
	interludes: PartylogParsedDocument["interludes"];
	authorityWarnings: PartylogParsedDocument["authorityWarnings"];
}

export interface LonelogApiDungeonJsonDocument {
	rooms: ParsedRoom[];
}

export interface LonelogApiResourcesJsonDocument {
	inventory: ParsedItem[];
	wealth: Array<{ currency: string; amount: string }>;
	/** Wealth per owner; owner is "" for the older owner-less form. */
	wealthByOwner: LonelogApiWealthOwnerEntry[];
}

export interface LonelogApiCombatJsonDocument {
	encounters: LonelogApiLonelogJsonDocument["combat"];
}

export interface LonelogApiProgressJsonDocument {
	progress: ParsedProgress[];
}

export interface LonelogApiAdapterSnapshot {
	isLonelogNote: boolean;
	hasPartylogBlocks: boolean;
	lonelog: LonelogApiLonelogJsonDocument;
	partylog: LonelogApiPartylogJsonDocument;
	dungeon: LonelogApiDungeonJsonDocument;
	resources: LonelogApiResourcesJsonDocument;
	combat: LonelogApiCombatJsonDocument;
	progress: LonelogApiProgressJsonDocument;
}

export interface LonelogApiFileAdapterSnapshot extends LonelogApiAdapterSnapshot {
	file: TFile;
}

export interface LonelogApiMutationResult<TValue> {
	content: string;
	value: TValue;
	updated: boolean;
	inserted: boolean;
}

export interface LonelogApiInventoryTagInput {
	name: string;
	quantity?: string | number;
	properties?: string[];
	slotParent?: string;
}

export interface LonelogApiInventoryDeltaInput {
	name: string;
	delta: number;
}

export interface LonelogApiInventoryPropertyMutationInput {
	name: string;
	add?: string[];
	remove?: string[];
	replace?: Array<{ from: string; to: string }>;
}

export interface LonelogApiInventoryMoveInput {
	name: string;
	fromSlot: string;
	toSlot: string;
	quantity?: number;
	properties?: string[];
}

export interface LonelogApiWealthTagInput {
	/** Whose purse this is (`[Wealth:Kael|Gold 45]`). Omit for the older owner-less form. */
	owner?: string;
	currencies: Record<string, string | number>;
}

export interface LonelogApiWealthCurrencyInput {
	/**
	 * Whose purse to change. Omit to change the purse of the last wealth tag in
	 * the content, keeping its owner (or none).
	 */
	owner?: string;
	currency: string;
	amount: string | number;
}

export interface LonelogApiWealthOwnerEntry {
	/** "" for the older owner-less form. */
	owner: string;
	currency: string;
	amount: string;
}

export interface LonelogApiProgressTagInput {
	kind: "clock" | "event" | "track" | "timer";
	name: string;
	current: number;
	max?: number;
}

export interface LonelogApiRoomTagInput {
	id: string;
	status?: string[];
	description?: string;
	exits?: string[];
}

export interface LonelogApiCombatantInput {
	type: "pc" | "foe" | "ally";
	name: string;
	stats?: string[];
}

export interface LonelogApiCombatantUpdateInput {
	name: string;
	type?: "pc" | "foe" | "ally";
	stats?: string[];
}

export interface LonelogApiPartylogEntryInput {
	type: "action" | "world-event" | "question" | "consequence" | "dialogue";
	text: string;
	actor?: string;
	speakerType?: string;
}

export interface LonelogApiPartylogTagInput {
	type: "party" | "faction" | "goal" | "quest" | "loot" | "advance" | "ooc" | "thread";
	name?: string;
	state?: string;
	tags?: string[];
	tier?: string;
	standing?: string;
	summary?: string;
	gains?: string[];
	label?: string;
	details?: string[];
	active?: boolean;
	entries?: string[];
}

/** What each module of the API gets to work with. */
export interface ApiContext {
	host: LonelogApiHost;
	events: LonelogApiEvents;
}
