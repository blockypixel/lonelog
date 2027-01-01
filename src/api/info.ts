import type { LonelogSettings } from "../settings";
import {
	LONELOG_API_VERSION,
	type LonelogApi,
	type LonelogApiAddonStatus,
	type LonelogApiCapabilities,
	type LonelogApiModuleInfo,
	type LonelogApiStabilityPolicy,
} from "./types";

export const VIEW_TYPES = {
	dashboard: "blocky-lonelog-dashboard",
	progress: "blocky-lonelog-progress-view",
	threads: "blocky-lonelog-thread-view",
	scenes: "blocky-lonelog-scene-nav",
	combat: "blocky-lonelog-combat-view",
	dungeon: "blocky-lonelog-dungeon-view",
	resources: "blocky-lonelog-resource-view",
	partylogDashboard: "blocky-lonelog-partylog-dashboard",
} as const;

export function cloneSettings(settings: LonelogSettings): Readonly<LonelogSettings> {
	return { ...settings };
}

export function getAddonStatus(settings: LonelogSettings): LonelogApiAddonStatus {
	return {
		dungeon: settings.enableDungeonAddon,
		resources: settings.enableResourceAddon,
		partylog: settings.enablePartylogAddon,
	};
}

export function getModuleInfo(): Record<string, LonelogApiModuleInfo> {
	return {
		addons: { name: "addons", version: "1", stability: "stable", deprecated: false, replacement: null },
		adapters: { name: "adapters", version: "1", stability: "stable", deprecated: false, replacement: null },
		dungeon: { name: "dungeon", version: "1", stability: "stable", deprecated: false, replacement: null },
		resources: { name: "resources", version: "1", stability: "stable", deprecated: false, replacement: null },
		combat: { name: "combat", version: "1", stability: "stable", deprecated: false, replacement: null },
		progress: { name: "progress", version: "1", stability: "stable", deprecated: false, replacement: null },
		partylog: { name: "partylog", version: "1", stability: "stable", deprecated: false, replacement: null },
		info: { name: "info", version: "1", stability: "stable", deprecated: false, replacement: null },
		capabilities: { name: "capabilities", version: "1", stability: "stable", deprecated: false, replacement: null },
		errors: { name: "errors", version: "1", stability: "stable", deprecated: false, replacement: null },
		events: { name: "events", version: "1", stability: "stable", deprecated: false, replacement: null },
		parse: { name: "parse", version: "1", stability: "stable", deprecated: false, replacement: null },
		tokenize: { name: "tokenize", version: "1", stability: "stable", deprecated: false, replacement: null },
		settings: { name: "settings", version: "1", stability: "stable", deprecated: false, replacement: null },
		views: { name: "views", version: "1", stability: "stable", deprecated: false, replacement: null },
	};
}

export function getStabilityPolicy(): LonelogApiStabilityPolicy {
	return {
		apiVersion: LONELOG_API_VERSION,
		defaultStability: "stable",
		additiveChangesWithinV1: true,
		breakingChangesRequireNewApiVersion: true,
		deprecatedSurfaceRemainsUntilNextApiVersion: true,
	};
}

export function createCapabilitiesApi(): LonelogApi["capabilities"] {
	return {
		get(): LonelogApiCapabilities {
			return {
				apiVersion: LONELOG_API_VERSION,
				adapters: {
					content: true,
					file: true,
					activeFile: true,
				},
				addons: {
					getStatus: true,
					dungeon: true,
					resources: true,
					combat: true,
					progress: true,
					partylog: true,
				},
				errors: {
					lonelogApiError: true,
					fileReadFailed: true,
					fileWriteFailed: true,
					invalidFileType: true,
					invalidInput: true,
				},
				info: {
					get: true,
					getModules: true,
					getStabilityPolicy: true,
				},
				events: {
					settingsChanged: true,
					noteChanged: true,
					viewOpened: true,
					progressMutated: true,
					resourcesInventoryAppended: true,
					resourcesWealthUpserted: true,
					dungeonRoomUpserted: true,
					partylogEntryAppended: true,
					partylogTagAppended: true,
					partylogTagMutated: true,
					resourcesInventoryMutated: true,
					combatEncounterCreated: true,
					combatCombatantAdded: true,
					combatCombatantUpdated: true,
					combatCombatantRemoved: true,
					combatRoundAdvanced: true,
					combatEncounterClosed: true,
				},
				json: {
					lonelog: true,
					partylog: true,
					dungeon: true,
					resources: true,
					combat: true,
					progress: true,
				},
				parsers: {
					lonelog: true,
					partylog: true,
				},
				tokenize: {
					line: true,
					lines: true,
				},
				settings: {
					get: true,
				},
				views: {
					dashboard: true,
					progressTracker: true,
					threadBrowser: true,
					sceneNavigator: true,
					combatTracker: true,
					dungeonStatus: true,
					resources: true,
					partylogDashboard: true,
					viewSelector: true,
				},
			};
		},
	};
}
