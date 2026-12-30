/**
 * Lonelog Syntax Highlighter — Reading Mode
 * Handles reading-mode highlighting for ```lonelog code blocks AND global document notation.
 * Uses shared tokenizer for consistent highlighting across modes.
 */

import { App, MarkdownPostProcessorContext, TFile } from "obsidian";
import { tokenizeLines, getTokenClass, Token } from "./lonelog-tokenizer";
import { DiceRoller } from "./dice-roller";
import { CardRoller } from "./card-roller";
import { drawAtLine, findRenderedLine, rollAtLine } from "./line-edits";
import { LonelogSettings, getParserOptions } from "../settings";

function asString(value: unknown): string {
	return typeof value === "string" ? value : typeof value === "number" || typeof value === "boolean" ? String(value) : "";
}

/** Finds a rendered line in the note's current text; -1 when it is not there. */
type LineLocator = (content: string, section: { lineStart: number; lineEnd: number }) => number;

/**
 * Renders a single line of Lonelog notation into a target element.
 * Adds interactive dice buttons if enabled.
 */
function renderLine(
	app: App,
	settings: LonelogSettings,
	rawLine: string,
	tokens: Token[],
	container: HTMLElement,
	ctx: MarkdownPostProcessorContext,
	locate: LineLocator,
	blockEl: HTMLElement // The element that defines the context for line number mapping
): void {
	const lineEl = container.createDiv({ cls: "ll-line" });

	/** Apply an edit to this line in the note, or do nothing if the line is not there any more. */
	const edit = async (
		change: (content: string, lineNum: number, settings: LonelogSettings) => string
	): Promise<void> => {
		const section = ctx.getSectionInfo(blockEl);
		const file = app.vault.getAbstractFileByPath(ctx.sourcePath);
		if (!section || !(file instanceof TFile)) return;
		await app.vault.process(file, (content) => {
			const lineNum = locate(content, section);
			return lineNum === -1 ? content : change(content, lineNum, settings);
		});
	};

	// Render each token as a span (or text node if plain text)
	for (const token of tokens) {
		if (token.type === "text") {
			lineEl.appendChild(container.ownerDocument.createTextNode(token.text));
		} else {
			lineEl.createSpan({
				cls: getTokenClass(token.type, "ll"),
				text: token.text,
			});
		}
	}

	// Add 🎲 button if it's a rollable line (d:, ?, tbl:, or gen:)
	const trimmedLine = asString(rawLine).trimStart().toLowerCase();
	const isIndented = rawLine.startsWith(" ") || rawLine.startsWith("\t");
	
	if (
		settings.enableDiceRoller &&
		(trimmedLine.startsWith("d:") ||
			trimmedLine.startsWith("?") ||
			trimmedLine.startsWith("tbl:") ||
			trimmedLine.startsWith("gen:") ||
			isIndented)
	) {
		const notation = DiceRoller.extractNotation(rawLine);
		// A gen: header rolls the lines below it, so it needs no dice of its own.
		if (notation && (trimmedLine.startsWith("gen:") || DiceRoller.canRoll(notation))) {
			const btn = lineEl.createSpan({
				cls: "lonelog-dice-widget",
				text: "🎲",
				attr: { title: `Roll ${notation} (inserts result)`, role: "button", tabindex: "0" },
			});

			const doRoll = async (): Promise<void> => {
				await edit(rollAtLine);
			};

			btn.addEventListener("click", (e) => {
				e.stopPropagation();
				void doRoll();
			});
			btn.addEventListener("keydown", (e: KeyboardEvent) => {
				if (e.key === "Enter" || e.key === " ") {
					e.preventDefault();
					e.stopPropagation();
					void doRoll();
				}
			});
		}
	}
	
	// Add 🎴 button if it's a card notation directly on the line
	if (settings.enableCardAddon) {
		const cardRequests = CardRoller.extractCardRequests(rawLine);
		if (cardRequests.length > 0) {
			const notation = cardRequests.map(c => c.original).join(", ");
			const btn = lineEl.createSpan({
				cls: "lonelog-card-widget lonelog-dice-widget",
				text: "🎴",
				attr: { title: `Draw ${notation}`, role: "button", tabindex: "0" },
			});

			const doDraw = async (): Promise<void> => {
				await edit(drawAtLine);
			};

			btn.addEventListener("click", (e) => {
				e.stopPropagation();
				void doDraw();
			});
			btn.addEventListener("keydown", (e: KeyboardEvent) => {
				if (e.key === "Enter" || e.key === " ") {
					e.preventDefault();
					e.stopPropagation();
					void doDraw();
				}
			});
		}
	}
}

/**
 * Markdown code block processor for ```lonelog blocks.
 */
export const lonelogBlockProcessor = (app: App, settings: LonelogSettings) => (
	source: string,
	el: HTMLElement,
	ctx: MarkdownPostProcessorContext
): void => {
	const pre = el.createEl("pre", { cls: "ll-block" });
	const lines = source.split("\n");

	if (lines.length > 0 && lines[lines.length - 1]?.trim() === "") {
		lines.pop();
	}

	const tokenLines = tokenizeLines(lines, getParserOptions(settings));

	lines.forEach((rawLine, index) => {
		// In a code block, line 0 is the fence, so first content line is offset 1
		const locate: LineLocator = (content, section) => {
			const lineNum = section.lineStart + index + 1;
			return content.split("\n")[lineNum]?.trimEnd() === rawLine.trimEnd() ? lineNum : -1;
		};
		renderLine(app, settings, rawLine, tokenLines[index] || [], pre, ctx, locate, el);
	});
};

/**
 * Global Markdown post-processor for standard document elements.
 * Scans paragraphs, list items, etc. for Lonelog notation.
 */
export const lonelogGlobalProcessor = (app: App, settings: LonelogSettings) => (
	el: HTMLElement,
	ctx: MarkdownPostProcessorContext
): void => {
	// Skip if inside a code block (already handled by specialized processor or ignored)
	if (el.tagName === "PRE" || el.closest("pre")) return;

	// How many times each line has been rendered in this section, to tell repeated lines apart.
	const seen = new Map<string, number>();

	// Target elements that typically contain single-line notation
	const targets = el.querySelectorAll("p, li, blockquote");
	if (targets.length === 0 && (el.tagName === "P" || el.tagName === "LI" || el.tagName === "BLOCKQUOTE")) {
		// el itself might be a target depending on how Obsidian calls the processor
		processTarget(el, app, settings, ctx, el, seen);
	} else {
		targets.forEach(target => {
			// Rendering an outer element replaces the ones nested in it.
			if (el.contains(target)) processTarget(target as HTMLElement, app, settings, ctx, el, seen);
		});
	}
};

function processTarget(
	target: HTMLElement,
	app: App,
	settings: LonelogSettings,
	ctx: MarkdownPostProcessorContext,
	sectionEl: HTMLElement,
	seen: Map<string, number>
): void {
	// Only process if the text content starts with a Lonelog symbol or contains inline tags
	const text = typeof target.innerText === "string" ? target.innerText : target.textContent ?? "";
	const trimmed = text.trimStart();
	
	// Fast check: does it look like Lonelog?
	const isLonelog = /^[?@d:]|=>|->|\[\w+:/.test(trimmed);
	if (!isLonelog) return;

	// We'll replace the content with rendered Lonelog lines
	// Warning: This might break other Obsidian plugins that rely on the original DOM structure
	// but for plain text notation it is generally safe.
	const rawLines = text.split("\n");
	const tokenLines = tokenizeLines(rawLines);
	target.empty();
	target.addClass("ll-global-container");
	
	rawLines.forEach((line, idx) => {
		const key = line.trim();
		const occurrence = seen.get(key) ?? 0;
		seen.set(key, occurrence + 1);
		const locate: LineLocator = (content, section) =>
			findRenderedLine(content, section.lineStart, section.lineEnd, line, occurrence);
		renderLine(app, settings, line, tokenLines[idx] || [], target, ctx, locate, sectionEl);
	});
}
