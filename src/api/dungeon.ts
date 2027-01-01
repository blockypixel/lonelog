import type { TFile } from "obsidian";
import { NotationParser, type ParsedElements, type ParsedRoom } from "../utils/parser";
import { mutateMarkdownFile, readMarkdownFile } from "./files";
import { VIEW_TYPES } from "./info";
import { appendLine, escapeRegex, findLastMatch, mapValuesToArray } from "./text";
import type { ApiContext, LonelogApi, LonelogApiMutationResult, LonelogApiRoomTagInput } from "./types";

function serializeRoomTag(input: LonelogApiRoomTagInput): string {
	const parts: string[] = [`[R:${input.id}`];
	if (input.status && input.status.length > 0) {
		parts.push(`|${input.status.join(", ")}`);
	}
	if (input.description !== undefined) {
		if (!input.status || input.status.length === 0) parts.push("|");
		parts.push(`|${input.description}`);
	}
	if (input.exits && input.exits.length > 0) {
		if ((!input.status || input.status.length === 0) && input.description === undefined) parts.push("|");
		if (input.description === undefined) parts.push("|");
		parts.push(`|exits ${input.exits.join(", ")}`);
	}
	parts.push("]");
	return parts.join("");
}

function upsertRoomInContent(content: string, input: LonelogApiRoomTagInput): LonelogApiMutationResult<string> {
	const tag = serializeRoomTag(input);
	const regex = new RegExp(`\\[#?R:${escapeRegex(input.id)}(?:\\|[^\\]]*)?\\]`, "g");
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

function updateRoomWith(content: string, roomId: string, updater: (room: ParsedRoom | null) => LonelogApiRoomTagInput): LonelogApiMutationResult<string> {
	const room = NotationParser.parse(content).rooms.get(roomId) ?? null;
	return upsertRoomInContent(content, updater(room));
}

export function createDungeonApi({ host, events }: ApiContext): LonelogApi["dungeon"] {
	const dungeon: LonelogApi["dungeon"] = {
		parseContent(content: string): ParsedElements["rooms"] {
			return NotationParser.parse(content).rooms;
		},
		async parseFile(file: TFile): Promise<ParsedElements["rooms"]> {
			const content = await readMarkdownFile(host, file);
			return NotationParser.parse(content).rooms;
		},
		listRooms(content: string): ParsedRoom[] {
			return mapValuesToArray(NotationParser.parse(content).rooms);
		},
		getRoom(content: string, id: string): ParsedRoom | null {
			return NotationParser.parse(content).rooms.get(id) ?? null;
		},
		getLatestRoom(content: string, id?: string): ParsedRoom | null {
			const rooms = mapValuesToArray(NotationParser.parse(content).rooms);
			if (rooms.length === 0) return null;
			if (id) return NotationParser.parse(content).rooms.get(id) ?? null;
			return rooms.reduce((latest, room) => room.lastMention > latest.lastMention ? room : latest);
		},
		isEnabled(): boolean {
			return host.settings.enableDungeonAddon;
		},
		openView(): Promise<void> {
			return host.activateView(VIEW_TYPES.dungeon);
		},
		serialize: {
			roomTag(input: LonelogApiRoomTagInput): string {
				return serializeRoomTag(input);
			},
		},
		mutate: {
			upsertRoomInContent(content: string, input: LonelogApiRoomTagInput): LonelogApiMutationResult<string> {
				const result = upsertRoomInContent(content, input);
				events.trigger("dungeon-room-upserted", {
					target: "content",
					tag: result.value,
					updated: result.updated,
					inserted: result.inserted,
					input,
				});
				return result;
			},
			async upsertRoomInFile(file: TFile, input: LonelogApiRoomTagInput): Promise<LonelogApiMutationResult<string>> {
				const result = await mutateMarkdownFile(host, file, (content) =>
					upsertRoomInContent(content, input)
				);
				events.trigger("dungeon-room-upserted", {
					target: "file",
					file,
					tag: result.value,
					updated: result.updated,
					inserted: result.inserted,
					input,
				});
				return result;
			},
			addStatusInContent(content: string, roomId: string, status: string): LonelogApiMutationResult<string> {
				const result = updateRoomWith(content, roomId, (room) => ({
					id: roomId,
					status: room ? Array.from(new Set([...room.status, status])) : [status],
					description: room?.description,
					exits: room?.exits ?? [],
				}));
				events.trigger("dungeon-room-upserted", {
					target: "content",
					tag: result.value,
					updated: result.updated,
					inserted: result.inserted,
					input: {
						id: roomId,
						status: NotationParser.parse(result.content).rooms.get(roomId)?.status ?? [],
						description: NotationParser.parse(result.content).rooms.get(roomId)?.description,
						exits: NotationParser.parse(result.content).rooms.get(roomId)?.exits ?? [],
					},
				});
				return result;
			},
			async addStatusInFile(file: TFile, roomId: string, status: string): Promise<LonelogApiMutationResult<string>> {
				const result = await mutateMarkdownFile(host, file, (content) =>
					dungeon.mutate.addStatusInContent(content, roomId, status)
				);
				return result;
			},
			removeStatusInContent(content: string, roomId: string, status: string): LonelogApiMutationResult<string> {
				const result = updateRoomWith(content, roomId, (room) => ({
					id: roomId,
					status: (room?.status ?? []).filter((value) => value !== status),
					description: room?.description,
					exits: room?.exits ?? [],
				}));
				events.trigger("dungeon-room-upserted", {
					target: "content",
					tag: result.value,
					updated: result.updated,
					inserted: result.inserted,
					input: {
						id: roomId,
						status: NotationParser.parse(result.content).rooms.get(roomId)?.status ?? [],
						description: NotationParser.parse(result.content).rooms.get(roomId)?.description,
						exits: NotationParser.parse(result.content).rooms.get(roomId)?.exits ?? [],
					},
				});
				return result;
			},
			async removeStatusInFile(file: TFile, roomId: string, status: string): Promise<LonelogApiMutationResult<string>> {
				const result = await mutateMarkdownFile(host, file, (content) =>
					dungeon.mutate.removeStatusInContent(content, roomId, status)
				);
				return result;
			},
			addExitInContent(content: string, roomId: string, exit: string): LonelogApiMutationResult<string> {
				const result = updateRoomWith(content, roomId, (room) => ({
					id: roomId,
					status: room?.status ?? [],
					description: room?.description,
					exits: room ? Array.from(new Set([...room.exits, exit])) : [exit],
				}));
				events.trigger("dungeon-room-upserted", {
					target: "content",
					tag: result.value,
					updated: result.updated,
					inserted: result.inserted,
					input: {
						id: roomId,
						status: NotationParser.parse(result.content).rooms.get(roomId)?.status ?? [],
						description: NotationParser.parse(result.content).rooms.get(roomId)?.description,
						exits: NotationParser.parse(result.content).rooms.get(roomId)?.exits ?? [],
					},
				});
				return result;
			},
			async addExitInFile(file: TFile, roomId: string, exit: string): Promise<LonelogApiMutationResult<string>> {
				const result = await mutateMarkdownFile(host, file, (content) =>
					dungeon.mutate.addExitInContent(content, roomId, exit)
				);
				return result;
			},
			removeExitInContent(content: string, roomId: string, exit: string): LonelogApiMutationResult<string> {
				const result = updateRoomWith(content, roomId, (room) => ({
					id: roomId,
					status: room?.status ?? [],
					description: room?.description,
					exits: (room?.exits ?? []).filter((value) => value !== exit),
				}));
				events.trigger("dungeon-room-upserted", {
					target: "content",
					tag: result.value,
					updated: result.updated,
					inserted: result.inserted,
					input: {
						id: roomId,
						status: NotationParser.parse(result.content).rooms.get(roomId)?.status ?? [],
						description: NotationParser.parse(result.content).rooms.get(roomId)?.description,
						exits: NotationParser.parse(result.content).rooms.get(roomId)?.exits ?? [],
					},
				});
				return result;
			},
			async removeExitInFile(file: TFile, roomId: string, exit: string): Promise<LonelogApiMutationResult<string>> {
				const result = await mutateMarkdownFile(host, file, (content) =>
					dungeon.mutate.removeExitInContent(content, roomId, exit)
				);
				return result;
			},
		},
	};
	return dungeon;
}
