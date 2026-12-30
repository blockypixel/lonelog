/**
 * Rolls dice and draws cards on one line of a note's text, for the
 * reading-mode buttons, which only know the rendered text they sit on.
 */

import { withLibraryTables } from "../library/registry";
import type { LonelogSettings } from "../settings";
import { CardRoller } from "./card-roller";
import { RollManager } from "./roll-manager";
import { TableResolver } from "./table-resolver";

/** Removes what Markdown hides when it renders a line: quote, list and task markers. */
function renderedText(sourceLine: string): string {
	return sourceLine.replace(/^[\s>]*(?:(?:[-*+]|\d+[.)])\s+(?:\[.\]\s+)?)?/, "").trim();
}

/**
 * Line number of the `occurrence`th (from 0) line between `from` and `to` that
 * renders as `text`, or -1.
 */
export function findRenderedLine(
	content: string,
	from: number,
	to: number,
	text: string,
	occurrence = 0
): number {
	const lines = content.split("\n");
	const wanted = text.trim();
	let seen = 0;
	for (let index = from; index <= to && index < lines.length; index++) {
		if (renderedText(lines[index] ?? "") === wanted && seen++ === occurrence) return index;
	}
	return -1;
}

/** Roll the dice on a line, or on every line below it when it is a `gen:` header. */
export function rollAtLine(content: string, lineNum: number, settings: LonelogSettings): string {
	const lines = content.split("\n");
	const line = lines[lineNum];
	if (line === undefined) return content;
	const tables = withLibraryTables(TableResolver.parseTables(content));

	if (!line.trimStart().toLowerCase().startsWith("gen:")) {
		lines[lineNum] = RollManager.processLine(line, settings, tables);
		return lines.join("\n");
	}

	for (let index = lineNum + 1; index < lines.length; index++) {
		const next = lines[index] ?? "";
		if (/^[ \t]/.test(next)) lines[index] = RollManager.processLine(next, settings, tables);
		else if (next.trim() !== "") break;
	}
	return lines.join("\n");
}

/** Draw the cards a line asks for. */
export function drawAtLine(content: string, lineNum: number, settings: LonelogSettings): string {
	const lines = content.split("\n");
	const line = lines[lineNum];
	if (line === undefined) return content;
	lines[lineNum] = CardRoller.processLine(line, settings.inlineCardDescriptions) ?? line;
	return lines.join("\n");
}
