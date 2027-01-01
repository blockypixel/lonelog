import type { TFile } from "obsidian";
import { PartylogParser, type PartylogParsedDocument } from "../utils/partylog-parser";
import { mutateMarkdownFile, noteHasPartylogBlocks, readMarkdownFile } from "./files";
import { VIEW_TYPES } from "./info";
import { appendLine, escapeRegex } from "./text";
import type {
	ApiContext,
	LonelogApi,
	LonelogApiMutationResult,
	LonelogApiPartylogEntryInput,
	LonelogApiPartylogTagInput,
} from "./types";

function getPartylogBlocks(content: string): RegExpExecArray[] {
	const regex = /```partylog\b[\s\S]*?```/g;
	const matches: RegExpExecArray[] = [];
	let match: RegExpExecArray | null;
	while ((match = regex.exec(content)) !== null) {
		matches.push(match);
	}
	return matches;
}

function resolvePartylogBlock(content: string, blockIndex?: number): RegExpExecArray | null {
	const blocks = getPartylogBlocks(content);
	if (blocks.length === 0) return null;
	if (blockIndex === undefined) return blocks[blocks.length - 1] ?? null;
	return blocks[blockIndex] ?? null;
}

function appendRawPartylogLineToBlockContent(content: string, blockIndex: number | undefined, line: string): LonelogApiMutationResult<string> {
	const block = resolvePartylogBlock(content, blockIndex);
	if (!block) {
		const created = `\`\`\`partylog\n${line}\n\`\`\``;
		return {
			content: appendLine(content, created),
			value: line,
			updated: false,
			inserted: true,
		};
	}

	const blockText = block[0];
	const closingFenceIndex = blockText.lastIndexOf("```");
	const beforeFence = blockText.slice(0, closingFenceIndex).replace(/\s*$/, "");
	const updatedBlock = `${beforeFence}\n${line}\n\`\`\``;
	return {
		content: `${content.slice(0, block.index)}${updatedBlock}${content.slice(block.index + blockText.length)}`,
		value: line,
		updated: true,
		inserted: false,
	};
}

function upsertRawPartylogLineInBlockContent(
	content: string,
	blockIndex: number | undefined,
	line: string,
	matcher: RegExp
): LonelogApiMutationResult<string> {
	const block = resolvePartylogBlock(content, blockIndex);
	if (!block) {
		const created = `\`\`\`partylog\n${line}\n\`\`\``;
		return {
			content: appendLine(content, created),
			value: line,
			updated: false,
			inserted: true,
		};
	}

	const blockText = block[0];
	const inner = blockText.replace(/^```partylog\b\s*\n?/, "").replace(/\n?```$/, "");
	const lines = inner.length > 0 ? inner.split("\n") : [];
	let replaced = false;
	for (let index = lines.length - 1; index >= 0; index--) {
		if (matcher.test(lines[index] ?? "")) {
			lines[index] = line;
			replaced = true;
			break;
		}
	}
	if (!replaced) lines.push(line);
	const updatedBlock = `\`\`\`partylog\n${lines.join("\n")}\n\`\`\``;
	return {
		content: `${content.slice(0, block.index)}${updatedBlock}${content.slice(block.index + blockText.length)}`,
		value: line,
		updated: replaced,
		inserted: !replaced,
	};
}

function serializePartylogEntry(input: LonelogApiPartylogEntryInput): string {
	switch (input.type) {
		case "action":
			return input.actor ? `@(${input.actor}) ${input.text}` : `@ ${input.text}`;
		case "world-event":
			return `! ${input.text}`;
		case "question":
			return input.actor ? `?(${input.actor}) ${input.text}` : `? ${input.text}`;
		case "consequence":
			return `=> ${input.text}`;
		case "dialogue": {
			const speakerType = input.speakerType ?? "PC";
			return input.actor ? `${speakerType} (${input.actor}): "${input.text}"` : `${speakerType}: "${input.text}"`;
		}
	}
}

function appendPartylogEntryToContent(content: string, input: LonelogApiPartylogEntryInput): LonelogApiMutationResult<string> {
	const entry = serializePartylogEntry(input);
	return appendRawPartylogLineToBlockContent(content, undefined, entry);
}

function appendRawPartylogLineToContent(content: string, line: string): LonelogApiMutationResult<string> {
	return appendRawPartylogLineToBlockContent(content, undefined, line);
}

function serializePartylogTag(input: LonelogApiPartylogTagInput): string {
	switch (input.type) {
		case "party":
			return `[Party:${(input.entries ?? []).join("|")}]`;
		case "faction": {
			const parts = [input.name ?? ""];
			if (input.tier) parts.push(`tier:${input.tier}`);
			if (input.standing) parts.push(`standing:${input.standing}`);
			parts.push(...(input.tags ?? []));
			return `[Faction:${parts.filter(Boolean).join("|")}]`;
		}
		case "goal":
			return `[Goal:${[input.name, input.state].filter(Boolean).join("|")}]`;
		case "quest":
			return `[Quest:${[input.name, input.state].filter(Boolean).join("|")}]`;
		case "loot": {
			const prefix = input.active === false ? "-" : "";
			return `[Loot:${prefix}${[input.name, ...(input.tags ?? [])].filter(Boolean).join("|")}]`;
		}
		case "advance":
			return `[Advance:${[input.name, input.summary, ...(input.gains ?? [])].filter(Boolean).join("|")}]`;
		case "ooc":
			return `[OOC:${[input.label, ...(input.details ?? [])].filter(Boolean).join("|")}]`;
		case "thread":
			return `[Thread:${[input.name, input.state].filter(Boolean).join("|")}]`;
	}
}

export function createPartylogApi({ host, events }: ApiContext): LonelogApi["partylog"] {
	const partylog: LonelogApi["partylog"] = {
		parseContent(content: string): PartylogParsedDocument {
			return PartylogParser.parse(content);
		},
		async parseFile(file: TFile): Promise<PartylogParsedDocument> {
			const content = await readMarkdownFile(host, file);
			return PartylogParser.parse(content);
		},
		hasBlocks(target: TFile | string): Promise<boolean> {
			return noteHasPartylogBlocks(host, target);
		},
		getLatestBlockIndex(content: string): number | null {
			const blocks = getPartylogBlocks(content);
			return blocks.length > 0 ? blocks.length - 1 : null;
		},
		getOpenThreads(content: string): Array<{ name: string; state: string }> {
			return Array.from(PartylogParser.parse(content).threads.values())
				.filter((thread) => thread.state.toLowerCase() !== "closed")
				.map((thread) => ({ name: thread.name, state: thread.state }));
		},
		getActiveGoals(content: string): Array<{ name: string; state: string; type: "goal" | "quest" }> {
			const parsed = PartylogParser.parse(content);
			const goals = Array.from(parsed.goals.values())
				.filter((goal) => goal.state.toLowerCase() !== "closed" && goal.state.toLowerCase() !== "completed")
				.map((goal) => ({ name: goal.name, state: goal.state, type: goal.type }));
			const quests = Array.from(parsed.quests.values())
				.filter((quest) => quest.state.toLowerCase() !== "closed" && quest.state.toLowerCase() !== "completed")
				.map((quest) => ({ name: quest.name, state: quest.state, type: quest.type }));
			return [...goals, ...quests];
		},
		getPartyResource(content: string, key: string): { key: string; value: string } | null {
			const resource = PartylogParser.parse(content).partyResources.get(key);
			return resource ? { key: resource.key, value: resource.value } : null;
		},
		isEnabled(): boolean {
			return host.settings.enablePartylogAddon;
		},
		openView(): Promise<void> {
			return host.activateView(VIEW_TYPES.partylogDashboard);
		},
		serialize: {
			entry(input: LonelogApiPartylogEntryInput): string {
				return serializePartylogEntry(input);
			},
			tag(input: LonelogApiPartylogTagInput): string {
				return serializePartylogTag(input);
			},
		},
		mutate: {
			appendEntryToContent(content: string, input: LonelogApiPartylogEntryInput): LonelogApiMutationResult<string> {
				const result = appendPartylogEntryToContent(content, input);
				events.trigger("partylog-entry-appended", {
					target: "content",
					entry: result.value,
					input,
				});
				return result;
			},
			async appendEntryToFile(file: TFile, input: LonelogApiPartylogEntryInput): Promise<LonelogApiMutationResult<string>> {
				const result = await mutateMarkdownFile(host, file, (content) =>
					appendPartylogEntryToContent(content, input)
				);
				events.trigger("partylog-entry-appended", {
					target: "file",
					file,
					entry: result.value,
					input,
				});
				return result;
			},
			appendEntryToBlockInContent(content: string, blockIndex: number, input: LonelogApiPartylogEntryInput): LonelogApiMutationResult<string> {
				const entry = serializePartylogEntry(input);
				const result = appendRawPartylogLineToBlockContent(content, blockIndex, entry);
				events.trigger("partylog-entry-appended", { target: "content", entry: result.value, input });
				return result;
			},
			async appendEntryToBlockInFile(file: TFile, blockIndex: number, input: LonelogApiPartylogEntryInput): Promise<LonelogApiMutationResult<string>> {
				const result = await mutateMarkdownFile(host, file, (content) =>
					partylog.mutate.appendEntryToBlockInContent(content, blockIndex, input)
				);
				events.trigger("partylog-entry-appended", { target: "file", file, entry: result.value, input });
				return result;
			},
			appendTagToContent(content: string, input: LonelogApiPartylogTagInput): LonelogApiMutationResult<string> {
				const tag = serializePartylogTag(input);
				const result = appendRawPartylogLineToContent(content, tag);
				events.trigger("partylog-tag-appended", {
					target: "content",
					tag,
					input,
				});
				return result;
			},
			async appendTagToFile(file: TFile, input: LonelogApiPartylogTagInput): Promise<LonelogApiMutationResult<string>> {
				const result = await mutateMarkdownFile(host, file, (content) =>
					appendRawPartylogLineToContent(content, serializePartylogTag(input))
				);
				events.trigger("partylog-tag-appended", {
					target: "file",
					file,
					tag: result.value,
					input,
				});
				return result;
			},
			appendTagToBlockInContent(content: string, blockIndex: number, input: LonelogApiPartylogTagInput): LonelogApiMutationResult<string> {
				const tag = serializePartylogTag(input);
				const result = appendRawPartylogLineToBlockContent(content, blockIndex, tag);
				events.trigger("partylog-tag-appended", { target: "content", tag, input });
				return result;
			},
			async appendTagToBlockInFile(file: TFile, blockIndex: number, input: LonelogApiPartylogTagInput): Promise<LonelogApiMutationResult<string>> {
				const result = await mutateMarkdownFile(host, file, (content) =>
					partylog.mutate.appendTagToBlockInContent(content, blockIndex, input)
				);
				events.trigger("partylog-tag-appended", { target: "file", file, tag: result.value, input });
				return result;
			},
			upsertGoalInContent(content: string, input: LonelogApiPartylogTagInput, blockIndex?: number): LonelogApiMutationResult<string> {
				const tag = serializePartylogTag({ ...input, type: "goal" });
				const result = upsertRawPartylogLineInBlockContent(content, blockIndex, tag, new RegExp(`^\\[Goal:${escapeRegex(input.name ?? "")}(?:\\||\\])`, "i"));
				events.trigger("partylog-tag-mutated", { target: "content", tag, action: "upsert-goal" });
				return result;
			},
			async upsertGoalInFile(file: TFile, input: LonelogApiPartylogTagInput, blockIndex?: number): Promise<LonelogApiMutationResult<string>> {
				const result = await mutateMarkdownFile(host, file, (content) =>
					partylog.mutate.upsertGoalInContent(content, input, blockIndex)
				);
				events.trigger("partylog-tag-mutated", { target: "file", file, tag: result.value, action: "upsert-goal" });
				return result;
			},
			upsertQuestInContent(content: string, input: LonelogApiPartylogTagInput, blockIndex?: number): LonelogApiMutationResult<string> {
				const tag = serializePartylogTag({ ...input, type: "quest" });
				const result = upsertRawPartylogLineInBlockContent(content, blockIndex, tag, new RegExp(`^\\[Quest:${escapeRegex(input.name ?? "")}(?:\\||\\])`, "i"));
				events.trigger("partylog-tag-mutated", { target: "content", tag, action: "upsert-quest" });
				return result;
			},
			async upsertQuestInFile(file: TFile, input: LonelogApiPartylogTagInput, blockIndex?: number): Promise<LonelogApiMutationResult<string>> {
				const result = await mutateMarkdownFile(host, file, (content) =>
					partylog.mutate.upsertQuestInContent(content, input, blockIndex)
				);
				events.trigger("partylog-tag-mutated", { target: "file", file, tag: result.value, action: "upsert-quest" });
				return result;
			},
			upsertFactionInContent(content: string, input: LonelogApiPartylogTagInput, blockIndex?: number): LonelogApiMutationResult<string> {
				const tag = serializePartylogTag({ ...input, type: "faction" });
				const result = upsertRawPartylogLineInBlockContent(content, blockIndex, tag, new RegExp(`^\\[Faction:${escapeRegex(input.name ?? "")}(?:\\||\\])`, "i"));
				events.trigger("partylog-tag-mutated", { target: "content", tag, action: "upsert-faction" });
				return result;
			},
			async upsertFactionInFile(file: TFile, input: LonelogApiPartylogTagInput, blockIndex?: number): Promise<LonelogApiMutationResult<string>> {
				const result = await mutateMarkdownFile(host, file, (content) =>
					partylog.mutate.upsertFactionInContent(content, input, blockIndex)
				);
				events.trigger("partylog-tag-mutated", { target: "file", file, tag: result.value, action: "upsert-faction" });
				return result;
			},
			upsertThreadInContent(content: string, input: LonelogApiPartylogTagInput, blockIndex?: number): LonelogApiMutationResult<string> {
				const tag = serializePartylogTag({ ...input, type: "thread" });
				const result = upsertRawPartylogLineInBlockContent(content, blockIndex, tag, new RegExp(`^\\[Thread:${escapeRegex(input.name ?? "")}(?:\\||\\])`, "i"));
				events.trigger("partylog-tag-mutated", { target: "content", tag, action: "upsert-thread" });
				return result;
			},
			async upsertThreadInFile(file: TFile, input: LonelogApiPartylogTagInput, blockIndex?: number): Promise<LonelogApiMutationResult<string>> {
				const result = await mutateMarkdownFile(host, file, (content) =>
					partylog.mutate.upsertThreadInContent(content, input, blockIndex)
				);
				events.trigger("partylog-tag-mutated", { target: "file", file, tag: result.value, action: "upsert-thread" });
				return result;
			},
			upsertPartyInContent(content: string, input: LonelogApiPartylogTagInput, blockIndex?: number): LonelogApiMutationResult<string> {
				const tag = serializePartylogTag({ ...input, type: "party" });
				const result = upsertRawPartylogLineInBlockContent(content, blockIndex, tag, /^\[Party:/i);
				events.trigger("partylog-tag-mutated", { target: "content", tag, action: "upsert-party" });
				return result;
			},
			async upsertPartyInFile(file: TFile, input: LonelogApiPartylogTagInput, blockIndex?: number): Promise<LonelogApiMutationResult<string>> {
				const result = await mutateMarkdownFile(host, file, (content) =>
					partylog.mutate.upsertPartyInContent(content, input, blockIndex)
				);
				events.trigger("partylog-tag-mutated", { target: "file", file, tag: result.value, action: "upsert-party" });
				return result;
			},
		},
	};
	return partylog;
}
