/**
 * Changes a tracker's value in the note text, for the Progress panel's buttons.
 *
 * The value a tracker shows comes from its last tag that carries a value, so
 * that is the tag to edit, whichever form it is written in.
 */

import type { ParsedProgress } from "./parser";

type Tracker = Pick<ParsedProgress, "type" | "name" | "current">;

const TYPE_OF: Record<string, ParsedProgress["type"]> = {
	E: "clock",
	Clock: "clock",
	Track: "track",
	Timer: "timer",
};

const NUM = "\\d+(?:\\.\\d+)?";
/** `Name 2/6`, `Name 3`, `Name 2/6->3/6`: the last number pair is the current value. */
const ABSOLUTE_RE = new RegExp(`^(.+?)\\s+${NUM}(?:/${NUM})?(?:\\s*->\\s*${NUM}(?:/${NUM})?)?$`);
const LAST_VALUE_RE = new RegExp(`(${NUM})((?:/${NUM})?)$`);
/** `Name+1`, `Name -2` */
const RELATIVE_RE = new RegExp(`^(.+?)(\\s*)([+-])\\s*(${NUM})$`);

/** Drops float noise and trailing zeros: 1.5 stays "1.5", 2 stays "2". */
function format(value: number): string {
	return String(parseFloat(value.toFixed(4)));
}

function signed(value: number): string {
	return value < 0 ? `-${format(-value)}` : `+${format(value)}`;
}

/**
 * Add `delta` to a tracker (never going below zero). Returns the content
 * unchanged when the note has no tag for it.
 */
export function adjustProgress(content: string, tracker: Tracker, delta: number): string {
	const change = Math.max(-tracker.current, delta);
	const tagRegex = /\[(#?)(E|Clock|Track|Timer):([^\]]+)\]/g;

	let edit: { from: number; to: number; body: string } | null = null;
	let editIsBare = true;
	let match: RegExpExecArray | null;
	while ((match = tagRegex.exec(content)) !== null) {
		const [tag, hash, word, body] = match;
		if (word === undefined || body === undefined || TYPE_OF[word] !== tracker.type) continue;
		const to = match.index + tag.length - 1;
		const from = to - body.length;

		// As in the parser, a clock always has a maximum and a timer never does.
		const hasMax = /\/[\d.]+$/.test(body);
		const fits = tracker.type === "track" || hasMax === (tracker.type === "clock");
		const absolute = hash === "" && fits ? ABSOLUTE_RE.exec(body) : null;
		if (absolute) {
			if (absolute[1]?.trim() !== tracker.name) continue;
			const next = body.replace(LAST_VALUE_RE, (_all, value: string, max: string) =>
				format(Math.max(0, parseFloat(value) + delta)) + max
			);
			edit = { from, to, body: next };
			editIsBare = false;
			continue;
		}

		// The old `E:` spelling has no relative or bare form.
		if (word === "E") continue;

		const relative = RELATIVE_RE.exec(body);
		if (relative && relative[1]?.trim() === tracker.name) {
			const value = parseFloat(relative[4] ?? "0") * (relative[3] === "-" ? -1 : 1);
			edit = { from, to, body: `${relative[1]}${relative[2] ?? ""}${signed(value + change)}` };
			editIsBare = false;
		} else if (editIsBare && body.trim() === tracker.name) {
			// Only mentioned here: its value comes from the library or an earlier session.
			edit = { from, to, body: `${body}${signed(change)}` };
		}
	}

	return edit ? content.slice(0, edit.from) + edit.body + content.slice(edit.to) : content;
}
