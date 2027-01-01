import type { TFile } from "obsidian";
import { createCombatApi } from "./api/combat";
import { hasLonelogFrontmatter, hasPartylogBlocks, isLonelogContent } from "./api/detect";
import { createDungeonApi } from "./api/dungeon";
import { isLonelogApiError, LONELOG_API_ERROR_CODES } from "./api/errors";
import { LonelogApiEvents } from "./api/events";
import { noteHasPartylogBlocks, readMarkdownFile } from "./api/files";
import {
	cloneSettings,
	createCapabilitiesApi,
	getAddonStatus,
	getModuleInfo,
	getStabilityPolicy,
	VIEW_TYPES,
} from "./api/info";
import { createJsonApi, toAdapterSnapshot } from "./api/json";
import { createPartylogApi } from "./api/partylog";
import { createProgressApi } from "./api/progress";
import { createResourcesApi } from "./api/resources";
import {
	LONELOG_API_VERSION,
	type ApiContext,
	type LonelogApi,
	type LonelogApiAdapterSnapshot,
	type LonelogApiAddonStatus,
	type LonelogApiEventMap,
	type LonelogApiEventRef,
	type LonelogApiFileAdapterSnapshot,
	type LonelogApiHost,
	type LonelogApiInfo,
	type LonelogApiModuleInfo,
	type LonelogApiStabilityPolicy,
} from "./api/types";
import type { LonelogSettings } from "./settings";
import { tokenizeLine, tokenizeLines, type Token } from "./utils/lonelog-tokenizer";
import { NotationParser, type ParsedElements } from "./utils/parser";
import { PartylogParser, type PartylogParsedDocument } from "./utils/partylog-parser";

export type { ParsedElements, PartylogParsedDocument, Token };
export { hasPartylogBlocks, isLonelogContent } from "./api/detect";
export { isLonelogApiError, LONELOG_API_ERROR_CODES, LonelogApiError, type LonelogApiErrorCode } from "./api/errors";
export { LONELOG_API_VERSION } from "./api/types";
export type {
	LonelogApiHost,
	LonelogApiInfo,
	LonelogApiModuleInfo,
	LonelogApiStabilityPolicy,
	LonelogApiEventRef,
	LonelogApiEventMap,
	LonelogApi,
	LonelogApiCapabilities,
	LonelogApiAddonStatus,
	LonelogApiLonelogJsonDocument,
	LonelogApiPartylogJsonDocument,
	LonelogApiDungeonJsonDocument,
	LonelogApiResourcesJsonDocument,
	LonelogApiCombatJsonDocument,
	LonelogApiProgressJsonDocument,
	LonelogApiAdapterSnapshot,
	LonelogApiFileAdapterSnapshot,
	LonelogApiMutationResult,
	LonelogApiInventoryTagInput,
	LonelogApiInventoryDeltaInput,
	LonelogApiInventoryPropertyMutationInput,
	LonelogApiInventoryMoveInput,
	LonelogApiWealthTagInput,
	LonelogApiWealthCurrencyInput,
	LonelogApiWealthOwnerEntry,
	LonelogApiProgressTagInput,
	LonelogApiRoomTagInput,
	LonelogApiCombatantInput,
	LonelogApiCombatantUpdateInput,
	LonelogApiPartylogEntryInput,
	LonelogApiPartylogTagInput,
} from "./api/types";

interface LonelogApiInternalController {
	emitSettingsChanged(): void;
	emitNoteChanged(file: TFile): Promise<void>;
	emitViewOpened(viewType: string): void;
}

export function createLonelogApi(host: LonelogApiHost): {
	api: LonelogApi;
	internal: LonelogApiInternalController;
} {
	const events = new LonelogApiEvents();
	const context: ApiContext = { host, events };

	const internal: LonelogApiInternalController = {
		emitSettingsChanged(): void {
			events.trigger("settings-changed", {
				settings: cloneSettings(host.settings),
			} satisfies LonelogApiEventMap["settings-changed"]);
		},
		async emitNoteChanged(file: TFile): Promise<void> {
			if (file.extension !== "md") return;
			try {
				const content = await readMarkdownFile(host, file);
				events.trigger("note-changed", {
					file,
					isLonelogNote: isLonelogContent(content),
					hasPartylogBlocks: hasPartylogBlocks(content),
				} satisfies LonelogApiEventMap["note-changed"]);
			} catch {
				// Intentionally swallow: note-change hooks should not break the plugin lifecycle.
			}
		},
		emitViewOpened(viewType: string): void {
			events.trigger("view-opened", {
				viewType,
			} satisfies LonelogApiEventMap["view-opened"]);
		},
	};

	const api: LonelogApi = {
		apiVersion: LONELOG_API_VERSION,
		capabilities: createCapabilitiesApi(),
		adapters: {
			content(content: string): LonelogApiAdapterSnapshot {
				return toAdapterSnapshot(content);
			},
			async file(file: TFile): Promise<LonelogApiFileAdapterSnapshot> {
				const content = await readMarkdownFile(host, file);
				return {
					file,
					...toAdapterSnapshot(content),
				};
			},
			async activeFile(): Promise<LonelogApiFileAdapterSnapshot | null> {
				const file = host.app.workspace.getActiveFile();
				if (!file) return null;
				return api.adapters.file(file);
			},
		},
		json: createJsonApi(context),
		addons: {
			getStatus(): LonelogApiAddonStatus {
				return getAddonStatus(host.settings);
			},
		},
		dungeon: createDungeonApi(context),
		resources: createResourcesApi(context),
		combat: createCombatApi(context),
		progress: createProgressApi(context),
		partylog: createPartylogApi(context),
		info: {
			get(): LonelogApiInfo {
				return {
					id: host.manifest?.id ?? "blocky-lonelog",
					name: host.manifest?.name ?? "BlockyLoneLog",
					version: host.manifest?.version ?? "unknown",
					minAppVersion: host.manifest?.minAppVersion ?? "unknown",
					apiVersion: LONELOG_API_VERSION,
				};
			},
			getModules(): Record<string, LonelogApiModuleInfo> {
				return getModuleInfo();
			},
			getStabilityPolicy(): LonelogApiStabilityPolicy {
				return getStabilityPolicy();
			},
		},
		errors: {
			codes: LONELOG_API_ERROR_CODES,
			isLonelogApiError,
		},
		events: {
			on(name, callback): LonelogApiEventRef {
				return events.on(name, callback);
			},
			off(name, callback): void {
				events.off(name, callback);
			},
			offref(ref: LonelogApiEventRef): void {
				events.offref(ref);
			},
		},
		parse: {
			content(content: string): ParsedElements {
				return NotationParser.parse(content);
			},
			async file(file: TFile): Promise<ParsedElements> {
				const content = await readMarkdownFile(host, file);
				return NotationParser.parse(content);
			},
			async isLonelogNote(target: TFile | string): Promise<boolean> {
				if (typeof target === "string") {
					return isLonelogContent(target);
				}

				if (target.extension !== "md") return false;

				const cache = host.app.metadataCache?.getFileCache?.(target);
				if (hasLonelogFrontmatter(cache?.frontmatter)) {
					return true;
				}

				const content = await readMarkdownFile(host, target);
				return isLonelogContent(content);
			},
			partylog: {
				content(content: string): PartylogParsedDocument {
					return PartylogParser.parse(content);
				},
				async file(file: TFile): Promise<PartylogParsedDocument> {
					const content = await readMarkdownFile(host, file);
					return PartylogParser.parse(content);
				},
				hasBlocks(target: TFile | string): Promise<boolean> {
					return noteHasPartylogBlocks(host, target);
				},
			},
		},
		tokenize: {
			line(line: string): Token[] {
				return tokenizeLine(line);
			},
			lines(lines: string[]): Token[][] {
				return tokenizeLines(lines);
			},
		},
		settings: {
			get(): Readonly<LonelogSettings> {
				return { ...host.settings };
			},
		},
		views: {
			openDashboard(): Promise<void> {
				return host.activateView(VIEW_TYPES.dashboard);
			},
			openProgressTracker(): Promise<void> {
				return host.activateView(VIEW_TYPES.progress);
			},
			openThreadBrowser(): Promise<void> {
				return host.activateView(VIEW_TYPES.threads);
			},
			openSceneNavigator(): Promise<void> {
				return host.activateView(VIEW_TYPES.scenes);
			},
			openCombatTracker(): Promise<void> {
				return host.activateView(VIEW_TYPES.combat);
			},
			openDungeonStatus(): Promise<void> {
				return host.activateView(VIEW_TYPES.dungeon);
			},
			openResources(): Promise<void> {
				return host.activateView(VIEW_TYPES.resources);
			},
			openPartylogDashboard(): Promise<void> {
				return host.activateView(VIEW_TYPES.partylogDashboard);
			},
			openViewSelector(): void {
				host.showViewSelectorMenu(undefined);
			},
		},
	};

	return { api, internal };
}
