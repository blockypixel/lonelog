import type { TFile } from "obsidian";
import { NotationParser, type ParsedElements, type ParsedProgress } from "../utils/parser";
import { LONELOG_API_ERROR_CODES, LonelogApiError } from "./errors";
import { mutateMarkdownFile, readMarkdownFile } from "./files";
import { VIEW_TYPES } from "./info";
import { appendLine, escapeRegex, findLastMatch } from "./text";
import type { ApiContext, LonelogApi, LonelogApiMutationResult, LonelogApiProgressTagInput } from "./types";

function serializeProgressTag(input: LonelogApiProgressTagInput): string {
	switch (input.kind) {
		case "timer":
			return `[Timer:${input.name} ${input.current}]`;
		case "event":
			if (input.max === undefined) {
				throw new LonelogApiError(
					LONELOG_API_ERROR_CODES.INVALID_INPUT,
					"Event clocks require a max value."
				);
			}
			return `[E:${input.name} ${input.current}/${input.max}]`;
		case "track":
			if (input.max === undefined) {
				throw new LonelogApiError(
					LONELOG_API_ERROR_CODES.INVALID_INPUT,
					"Tracks require a max value."
				);
			}
			return `[Track:${input.name} ${input.current}/${input.max}]`;
		case "clock":
			if (input.max === undefined) {
				throw new LonelogApiError(
					LONELOG_API_ERROR_CODES.INVALID_INPUT,
					"Clocks require a max value."
				);
			}
			return `[Clock:${input.name} ${input.current}/${input.max}]`;
	}
}

function upsertProgressInContent(content: string, input: LonelogApiProgressTagInput): LonelogApiMutationResult<string> {
	const tag = serializeProgressTag(input);
	let regex: RegExp;

	switch (input.kind) {
		case "timer":
			regex = new RegExp(`\\[Timer:${escapeRegex(input.name)}\\s+\\d+(?:\\s*->\\s*\\d+)?\\]`, "g");
			break;
		case "event":
			regex = new RegExp(`\\[E:${escapeRegex(input.name)}\\s+\\d+(?:\\.\\d+)?\\/\\d+(?:\\.\\d+)?(?:\\s*->\\s*\\d+(?:\\.\\d+)?\\/\\d+(?:\\.\\d+)?)?\\]`, "g");
			break;
		case "track":
			regex = new RegExp(`\\[Track:${escapeRegex(input.name)}\\s+\\d+(?:\\.\\d+)?\\/\\d+(?:\\.\\d+)?(?:\\s*->\\s*\\d+(?:\\.\\d+)?\\/\\d+(?:\\.\\d+)?)?\\]`, "g");
			break;
		case "clock":
			regex = new RegExp(`\\[Clock:${escapeRegex(input.name)}\\s+\\d+(?:\\.\\d+)?\\/\\d+(?:\\.\\d+)?(?:\\s*->\\s*\\d+(?:\\.\\d+)?\\/\\d+(?:\\.\\d+)?)?\\]`, "g");
			break;
	}

	const lastMatch = findLastMatch(content, regex);
	if (!lastMatch) {
		return {
			content: appendLine(content, tag),
			value: tag,
			updated: false,
			inserted: true,
		};
	}

	const nextContent = `${content.slice(0, lastMatch.index)}${tag}${content.slice(lastMatch.index + lastMatch[0].length)}`;
	return {
		content: nextContent,
		value: tag,
		updated: true,
		inserted: false,
	};
}

export function createProgressApi({ host, events }: ApiContext): LonelogApi["progress"] {
	return {
		parseContent(content: string): ParsedElements["progress"] {
			return NotationParser.parse(content).progress;
		},
		async parseFile(file: TFile): Promise<ParsedElements["progress"]> {
			const content = await readMarkdownFile(host, file);
			return NotationParser.parse(content).progress;
		},
		list(content: string): ParsedProgress[] {
			return NotationParser.parse(content).progress;
		},
		get(content: string, name: string, kind?: ParsedProgress["type"]): ParsedProgress | null {
			return NotationParser.parse(content).progress.find((item) =>
				item.name === name && (kind ? item.type === kind : true)
			) ?? null;
		},
		getLatestTrack(content: string, name?: string): ParsedProgress | null {
			const items = NotationParser.parse(content).progress.filter((item) =>
				item.type === "track" && (name ? item.name === name : true)
			);
			if (items.length === 0) return null;
			return items.reduce((latest, item) => item.line > latest.line ? item : latest);
		},
		openView(): Promise<void> {
			return host.activateView(VIEW_TYPES.progress);
		},
		serialize: {
			tag(input: LonelogApiProgressTagInput): string {
				return serializeProgressTag(input);
			},
		},
		mutate: {
			upsertInContent(content: string, input: LonelogApiProgressTagInput): LonelogApiMutationResult<string> {
				const result = upsertProgressInContent(content, input);
				events.trigger("progress-mutated", {
					target: "content",
					tag: result.value,
					updated: result.updated,
					inserted: result.inserted,
					input,
				});
				return result;
			},
			async upsertInFile(file: TFile, input: LonelogApiProgressTagInput): Promise<LonelogApiMutationResult<string>> {
				const result = await mutateMarkdownFile(host, file, (content) =>
					upsertProgressInContent(content, input)
				);
				events.trigger("progress-mutated", {
					target: "file",
					file,
					tag: result.value,
					updated: result.updated,
					inserted: result.inserted,
					input,
				});
				return result;
			},
		},
	};
}
