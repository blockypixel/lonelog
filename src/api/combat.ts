import type { TFile } from "obsidian";
import { NotationParser, type ParsedElements } from "../utils/parser";
import { LONELOG_API_ERROR_CODES, LonelogApiError } from "./errors";
import { mutateMarkdownFile, readMarkdownFile } from "./files";
import { VIEW_TYPES } from "./info";
import { appendLine, findLastMatch } from "./text";
import type {
	ApiContext,
	LonelogApi,
	LonelogApiCombatantInput,
	LonelogApiCombatantUpdateInput,
	LonelogApiMutationResult,
} from "./types";

function serializeCombatantTag(input: LonelogApiCombatantInput): string {
	const prefix = input.type === "pc" ? "PC" : "F";
	const stats = input.stats && input.stats.length > 0 ? `|${input.stats.join("|")}` : "";
	return `[${prefix}:${input.name}${stats}]`;
}

function serializeCombatEncounterBlock(): string {
	return "[COMBAT]\n\n[/COMBAT]";
}

function serializeCombatRoundLine(round: number): string {
	return `Rd${round}`;
}

function appendBeforeLastCombatClosing(content: string, line: string): LonelogApiMutationResult<string> {
	const closingRegex = /\[\/COMBAT\]/gi;
	const lastClosing = findLastMatch(content, closingRegex);
	if (!lastClosing) {
		return {
			content: appendLine(content, line),
			value: line,
			updated: false,
			inserted: true,
		};
	}

	const insertion = `${line}\n`;
	const nextContent = `${content.slice(0, lastClosing.index)}${insertion}${content.slice(lastClosing.index)}`;
	return {
		content: nextContent,
		value: line,
		updated: true,
		inserted: false,
	};
}

function splitContentLines(content: string): string[] {
	return content.split("\n");
}

function joinContentLines(lines: string[]): string {
	return lines.join("\n");
}

function getEncounterById(content: string, encounterId?: string): ParsedElements["combat"][number] | null {
	const encounters = NotationParser.parse(content).combat;
	if (encounterId) return encounters.find((encounter) => encounter.id === encounterId) ?? null;
	return encounters.length > 0 ? encounters[encounters.length - 1] ?? null : null;
}

function insertLineInEncounter(content: string, encounterId: string | undefined, line: string): LonelogApiMutationResult<string> {
	const encounter = getEncounterById(content, encounterId);
	if (!encounter) {
		throw new LonelogApiError(LONELOG_API_ERROR_CODES.INVALID_INPUT, "Combat encounter not found.");
	}

	const lines = splitContentLines(content);
	const insertIndex = encounter.endLine ?? lines.length;
	lines.splice(insertIndex, 0, line);
	return {
		content: joinContentLines(lines),
		value: line,
		updated: true,
		inserted: false,
	};
}

function updateCombatantInEncounterContent(
	content: string,
	encounterId: string,
	input: LonelogApiCombatantUpdateInput
): LonelogApiMutationResult<string> {
	const encounter = getEncounterById(content, encounterId);
	const combatant = encounter?.combatants.get(input.name);
	if (!encounter || !combatant) {
		throw new LonelogApiError(LONELOG_API_ERROR_CODES.INVALID_INPUT, `Combatant "${input.name}" not found in encounter.`);
	}

	const nextTag = serializeCombatantTag({
		type: input.type ?? combatant.type,
		name: input.name,
		stats: input.stats ?? combatant.stats,
	});
	const lines = splitContentLines(content);
	const lineIndex = combatant.line;
	lines[lineIndex] = lines[lineIndex]?.replace(/\[(?:PC|F):[^\]]+\]/, nextTag) ?? nextTag;
	return {
		content: joinContentLines(lines),
		value: nextTag,
		updated: true,
		inserted: false,
	};
}

function removeCombatantInEncounterContent(content: string, encounterId: string, name: string): LonelogApiMutationResult<string> {
	const encounter = getEncounterById(content, encounterId);
	const combatant = encounter?.combatants.get(name);
	if (!encounter || !combatant) {
		throw new LonelogApiError(LONELOG_API_ERROR_CODES.INVALID_INPUT, `Combatant "${name}" not found in encounter.`);
	}

	const lines = splitContentLines(content);
	lines.splice(combatant.line, 1);
	return {
		content: joinContentLines(lines),
		value: name,
		updated: true,
		inserted: false,
	};
}

function closeEncounterByIdInContent(content: string, encounterId: string): LonelogApiMutationResult<string> {
	return insertLineInEncounter(content, encounterId, "[/COMBAT]");
}

export function createCombatApi({ host, events }: ApiContext): LonelogApi["combat"] {
	const combat: LonelogApi["combat"] = {
		parseContent(content: string): ParsedElements["combat"] {
			return NotationParser.parse(content).combat;
		},
		async parseFile(file: TFile): Promise<ParsedElements["combat"]> {
			const content = await readMarkdownFile(host, file);
			return NotationParser.parse(content).combat;
		},
		listEncounters(content: string): ParsedElements["combat"] {
			return NotationParser.parse(content).combat;
		},
		getEncounter(content: string, id: string): ParsedElements["combat"][number] | null {
			return getEncounterById(content, id);
		},
		getLatestEncounter(content: string): ParsedElements["combat"][number] | null {
			return getEncounterById(content);
		},
		openView(): Promise<void> {
			return host.activateView(VIEW_TYPES.combat);
		},
		serialize: {
			encounterBlock(): string {
				return serializeCombatEncounterBlock();
			},
			combatantTag(input: LonelogApiCombatantInput): string {
				return serializeCombatantTag(input);
			},
			roundLine(round: number): string {
				return serializeCombatRoundLine(round);
			},
			closeBlock(): string {
				return "[/COMBAT]";
			},
		},
		mutate: {
			createEncounterInContent(content: string): LonelogApiMutationResult<string> {
				const block = serializeCombatEncounterBlock();
				const result = {
					content: appendLine(content, block),
					value: block,
					updated: false,
					inserted: true,
				};
				events.trigger("combat-encounter-created", {
					target: "content",
					block,
				});
				return result;
			},
			async createEncounterInFile(file: TFile): Promise<LonelogApiMutationResult<string>> {
				const result = await mutateMarkdownFile(host, file, (content) =>
					combat.mutate.createEncounterInContent(content)
				);
				events.trigger("combat-encounter-created", {
					target: "file",
					file,
					block: result.value,
				});
				return result;
			},
			addCombatantInContent(content: string, input: LonelogApiCombatantInput): LonelogApiMutationResult<string> {
				const tag = serializeCombatantTag(input);
				const result = appendBeforeLastCombatClosing(content, tag);
				events.trigger("combat-combatant-added", {
					target: "content",
					tag,
				});
				return result;
			},
			async addCombatantInFile(file: TFile, input: LonelogApiCombatantInput): Promise<LonelogApiMutationResult<string>> {
				const result = await mutateMarkdownFile(host, file, (content) =>
					combat.mutate.addCombatantInContent(content, input)
				);
				events.trigger("combat-combatant-added", {
					target: "file",
					file,
					tag: result.value,
				});
				return result;
			},
			addCombatantToEncounterInContent(content: string, encounterId: string, input: LonelogApiCombatantInput): LonelogApiMutationResult<string> {
				const tag = serializeCombatantTag(input);
				const result = insertLineInEncounter(content, encounterId, tag);
				events.trigger("combat-combatant-added", { target: "content", tag });
				return result;
			},
			async addCombatantToEncounterInFile(file: TFile, encounterId: string, input: LonelogApiCombatantInput): Promise<LonelogApiMutationResult<string>> {
				const result = await mutateMarkdownFile(host, file, (content) =>
					combat.mutate.addCombatantToEncounterInContent(content, encounterId, input)
				);
				events.trigger("combat-combatant-added", { target: "file", file, tag: result.value });
				return result;
			},
			updateCombatantInContent(content: string, encounterId: string, input: LonelogApiCombatantUpdateInput): LonelogApiMutationResult<string> {
				const result = updateCombatantInEncounterContent(content, encounterId, input);
				events.trigger("combat-combatant-updated", { target: "content", tag: result.value });
				return result;
			},
			async updateCombatantInFile(file: TFile, encounterId: string, input: LonelogApiCombatantUpdateInput): Promise<LonelogApiMutationResult<string>> {
				const result = await mutateMarkdownFile(host, file, (content) =>
					combat.mutate.updateCombatantInContent(content, encounterId, input)
				);
				events.trigger("combat-combatant-updated", { target: "file", file, tag: result.value });
				return result;
			},
			removeCombatantInContent(content: string, encounterId: string, name: string): LonelogApiMutationResult<string> {
				const result = removeCombatantInEncounterContent(content, encounterId, name);
				events.trigger("combat-combatant-removed", { target: "content", name });
				return result;
			},
			async removeCombatantInFile(file: TFile, encounterId: string, name: string): Promise<LonelogApiMutationResult<string>> {
				const result = await mutateMarkdownFile(host, file, (content) =>
					combat.mutate.removeCombatantInContent(content, encounterId, name)
				);
				events.trigger("combat-combatant-removed", { target: "file", file, name });
				return result;
			},
			advanceRoundInContent(content: string, round: number): LonelogApiMutationResult<string> {
				const roundLine = serializeCombatRoundLine(round);
				const result = appendBeforeLastCombatClosing(content, roundLine);
				events.trigger("combat-round-advanced", {
					target: "content",
					roundLine,
				});
				return result;
			},
			async advanceRoundInFile(file: TFile, round: number): Promise<LonelogApiMutationResult<string>> {
				const result = await mutateMarkdownFile(host, file, (content) =>
					combat.mutate.advanceRoundInContent(content, round)
				);
				events.trigger("combat-round-advanced", {
					target: "file",
					file,
					roundLine: result.value,
				});
				return result;
			},
			advanceRoundInEncounterInContent(content: string, encounterId: string, round: number): LonelogApiMutationResult<string> {
				const roundLine = serializeCombatRoundLine(round);
				const result = insertLineInEncounter(content, encounterId, roundLine);
				events.trigger("combat-round-advanced", { target: "content", roundLine });
				return result;
			},
			async advanceRoundInEncounterInFile(file: TFile, encounterId: string, round: number): Promise<LonelogApiMutationResult<string>> {
				const result = await mutateMarkdownFile(host, file, (content) =>
					combat.mutate.advanceRoundInEncounterInContent(content, encounterId, round)
				);
				events.trigger("combat-round-advanced", { target: "file", file, roundLine: result.value });
				return result;
			},
			closeEncounterInContent(content: string): LonelogApiMutationResult<string> {
				const block = "[/COMBAT]";
				const result = {
					content: appendLine(content, block),
					value: block,
					updated: false,
					inserted: true,
				};
				events.trigger("combat-encounter-closed", {
					target: "content",
					block,
				});
				return result;
			},
			async closeEncounterInFile(file: TFile): Promise<LonelogApiMutationResult<string>> {
				const result = await mutateMarkdownFile(host, file, (content) =>
					combat.mutate.closeEncounterInContent(content)
				);
				events.trigger("combat-encounter-closed", {
					target: "file",
					file,
					block: result.value,
				});
				return result;
			},
			closeEncounterByIdInContent(content: string, encounterId: string): LonelogApiMutationResult<string> {
				const result = closeEncounterByIdInContent(content, encounterId);
				events.trigger("combat-encounter-closed", { target: "content", block: result.value });
				return result;
			},
			async closeEncounterByIdInFile(file: TFile, encounterId: string): Promise<LonelogApiMutationResult<string>> {
				const result = await mutateMarkdownFile(host, file, (content) =>
					combat.mutate.closeEncounterByIdInContent(content, encounterId)
				);
				events.trigger("combat-encounter-closed", { target: "file", file, block: result.value });
				return result;
			},
		},
	};
	return combat;
}
