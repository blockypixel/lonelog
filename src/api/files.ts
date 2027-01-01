import type { TFile } from "obsidian";
import { hasPartylogBlocks } from "./detect";
import { LONELOG_API_ERROR_CODES, LonelogApiError, type LonelogApiErrorCode } from "./errors";
import type { LonelogApiHost, LonelogApiMutationResult } from "./types";

function assertMarkdownFile(file: TFile): void {
	if (file.extension !== "md") {
		throw new LonelogApiError(
			LONELOG_API_ERROR_CODES.INVALID_FILE_TYPE,
			`Expected a markdown file, received ".${file.extension}".`
		);
	}
}

function fileError(code: LonelogApiErrorCode, action: "read" | "write", file: TFile, cause?: unknown): LonelogApiError {
	return new LonelogApiError(code, `Failed to ${action} markdown file "${file.path ?? file.name ?? "unknown"}".`, cause);
}

export async function readMarkdownFile(host: LonelogApiHost, file: TFile): Promise<string> {
	assertMarkdownFile(file);

	try {
		return await host.app.vault.read(file);
	} catch (error) {
		throw fileError(LONELOG_API_ERROR_CODES.FILE_READ_FAILED, "read", file, error);
	}
}

/**
 * Changes a note in one step: `mutate` gets the text as it is at the moment of
 * writing, so overlapping calls and typing in between are not overwritten.
 */
export async function mutateMarkdownFile(
	host: LonelogApiHost,
	file: TFile,
	mutate: (content: string) => LonelogApiMutationResult<string>
): Promise<LonelogApiMutationResult<string>> {
	assertMarkdownFile(file);

	let wasRead = false;
	let mutateFailed = false;
	let result: LonelogApiMutationResult<string> | undefined;
	try {
		await host.app.vault.process(file, (content) => {
			wasRead = true;
			mutateFailed = true;
			result = mutate(content);
			mutateFailed = false;
			return result.content;
		});
	} catch (error) {
		// Bad input is the caller's error, not a file error.
		if (mutateFailed) throw error;
		throw wasRead
			? fileError(LONELOG_API_ERROR_CODES.FILE_WRITE_FAILED, "write", file, error)
			: fileError(LONELOG_API_ERROR_CODES.FILE_READ_FAILED, "read", file, error);
	}
	if (!result) throw fileError(LONELOG_API_ERROR_CODES.FILE_WRITE_FAILED, "write", file);
	return result;
}

export async function noteHasPartylogBlocks(host: LonelogApiHost, target: TFile | string): Promise<boolean> {
	if (typeof target === "string") {
		return hasPartylogBlocks(target);
	}

	if (target.extension !== "md") return false;
	const content = await readMarkdownFile(host, target);
	return hasPartylogBlocks(content);
}
