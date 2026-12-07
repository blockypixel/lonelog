/**
 * Lonelog tag accumulation rules (core spec §4.1).
 *
 * Tags on a persistent element accumulate: a later tag adds to what is already
 * known, so it never has to restate everything. Four rules cover every change:
 *
 *  1. Plain values add up. `-value` removes one, `old>new` replaces one
 *     (`->` and `→` mean the same as `>`; a leading `+` is optional).
 *  2. A category holds one state. `category:value` replaces whatever that
 *     category held. For a list, rewrite it or use `+` / `-` / `>` per entry:
 *     `trait:+reckless`, `trait:-curious`.
 *  3. Numbers are set or adjusted. `HP 6` sets, `HP-2` / `HP +3` adjusts.
 *  4. Counts are numbers too. `×12` replaces the count, `×-1` / `×+2` adjusts.
 *
 * This module is pure (no imports) so every element type can share it.
 */

const NUM = String.raw`\d+(?:\.\d+)?`;
/**
 * Label of a numeric tag: starts with a letter-ish char, no signs/colons, and
 * does not end in a space. Lazy so "Gold 10" is label "Gold", value 10 (not "Gold 1" and 0).
 */
const LABEL = String.raw`[^\d\s+\-:>×](?:[^+\-:>×]*?[^\s+\-:>×])?`;

const COUNT_RE = new RegExp(String.raw`^×\s*([+-]?)\s*(${NUM})$`);
const ADJUST_RE = new RegExp(String.raw`^(${LABEL})\s*([+-])\s*(${NUM})$`);
const SET_RE = new RegExp(String.raw`^(${LABEL})\s+(${NUM})$`);
/**
 * An existing numeric tag: `HP 6`, `HP:6`, `HP: 6`, `HP-2`, `HP +3`, and with a
 * maximum, `charges 2/5` (only the current value changes; the max is kept).
 */
const EXISTING_NUMERIC_RE = new RegExp(
	String.raw`^(${LABEL})(\s*:\s*|\s*)([+-]?)\s*(${NUM})(?:\s*\/\s*(${NUM}))?$`
);

function formatNumber(value: number): string {
	if (Number.isInteger(value)) return String(value);
	return String(parseFloat(value.toFixed(10)));
}

function sameText(a: string, b: string): boolean {
	return a.trim().toLowerCase() === b.trim().toLowerCase();
}

/**
 * Key that decides which existing tag a new value replaces: the category
 * before a colon, or the text before a trailing number ("HP 6" -> "hp").
 */
export function tagKey(tag: string): string {
	const trimmed = tag.trim();
	const colon = trimmed.indexOf(":");
	if (colon !== -1) return trimmed.slice(0, colon).trim().toLowerCase();

	const withoutValue = trimmed
		.replace(/\s+[-+]?\d+(?:\.\d+)?(?:\s*\/\s*[-+]?\d+(?:\.\d+)?)?$/, "")
		.trim();
	return (withoutValue || trimmed).toLowerCase();
}

/** Add a plain tag, replacing an existing one with the same key. */
function upsert(tags: string[], tag: string): void {
	const text = tag.trim();
	if (!text) return;
	const key = tagKey(text);
	const index = tags.findIndex((existing) => tagKey(existing) === key);
	if (index !== -1) {
		tags[index] = text;
	} else if (!tags.includes(text)) {
		tags.push(text);
	}
}

// --- numbers -----------------------------------------------------------------

interface NumericHit {
	/** Index into the tag array. */
	index: number;
	/** Set when the number lives inside a category list (`stat:HP 8, Stress 2`). */
	itemIndex?: number;
	label: string;
	separator: string;
	value: number;
	/** The `/5` of `charges 2/5`, kept as written. */
	max?: string;
}

function parseNumeric(
	text: string,
	label: string
): { label: string; separator: string; value: number; max?: string } | null {
	const match = text.trim().match(EXISTING_NUMERIC_RE);
	if (!match || !match[1] || !sameText(match[1], label)) return null;
	const value = parseFloat(match[4] ?? "");
	if (Number.isNaN(value)) return null;
	return {
		label: match[1],
		separator: match[2] ?? " ",
		value: match[3] === "-" ? -value : value,
		...(match[5] !== undefined ? { max: match[5] } : {}),
	};
}

/** Split a category tag into its label, separator after the colon and entries. */
function parseCategory(tag: string): { label: string; separator: string; entries: string[]; joiner: string } | null {
	const colon = tag.indexOf(":");
	if (colon === -1) return null;
	const label = tag.slice(0, colon).trim();
	if (!label) return null;
	const rest = tag.slice(colon + 1);
	const separator = /^\s+/.test(rest) ? ": " : ":";
	const entries = rest
		.split(",")
		.map((entry) => entry.trim())
		.filter((entry) => entry !== "");
	return { label, separator, entries, joiner: /,\s/.test(rest) ? ", " : "," };
}

function findNumeric(tags: string[], label: string): NumericHit | null {
	for (let index = 0; index < tags.length; index++) {
		const tag = tags[index] as string;
		const direct = parseNumeric(tag, label);
		if (direct) return { index, ...direct };
	}
	// A number can also live inside a category list: `stat: HP 8, Stress 2`.
	for (let index = 0; index < tags.length; index++) {
		const category = parseCategory(tags[index] as string);
		if (!category || category.entries.length < 2) continue;
		for (let itemIndex = 0; itemIndex < category.entries.length; itemIndex++) {
			const item = parseNumeric(category.entries[itemIndex] as string, label);
			if (item) return { index, itemIndex, ...item };
		}
	}
	return null;
}

function writeNumeric(tags: string[], hit: NumericHit, value: number): void {
	// "HP-2" has no separator to keep; fall back to a plain space.
	const separator = hit.separator === "" ? " " : hit.separator;
	const text = `${hit.label}${separator}${formatNumber(value)}${hit.max !== undefined ? `/${hit.max}` : ""}`;

	if (hit.itemIndex === undefined) {
		tags[hit.index] = text;
		return;
	}
	const category = parseCategory(tags[hit.index] as string);
	if (!category) return;
	const entries = [...category.entries];
	entries[hit.itemIndex] = text;
	tags[hit.index] = `${category.label}${category.separator}${entries.join(category.joiner)}`;
}

/** Set a numeric tag; returns false if no numeric tag with that label exists. */
function setNumeric(tags: string[], label: string, value: number): boolean {
	const hit = findNumeric(tags, label);
	if (!hit) return false;
	writeNumeric(tags, hit, value);
	return true;
}

/** Adjust a numeric tag; returns false if no numeric tag with that label exists. */
function adjustNumeric(tags: string[], label: string, delta: number): boolean {
	const hit = findNumeric(tags, label);
	if (!hit) return false;
	writeNumeric(tags, hit, hit.value + delta);
	return true;
}

// --- counts ------------------------------------------------------------------

function findCount(tags: string[]): { index: number; value: number } | null {
	for (let index = 0; index < tags.length; index++) {
		const match = (tags[index] as string).trim().match(COUNT_RE);
		if (match) {
			const value = parseFloat(match[2] ?? "");
			return { index, value: match[1] === "-" ? -value : value };
		}
	}
	return null;
}

function setCount(tags: string[], value: number): void {
	const text = `×${formatNumber(value)}`;
	const hit = findCount(tags);
	if (hit) tags[hit.index] = text;
	else tags.push(text);
}

// --- categories --------------------------------------------------------------

/** Apply `+x`, `-x` and `old>new` entries to a category list. */
function applyListEntries(list: string[], entries: string[]): string[] {
	const next = [...list];
	for (const entry of entries) {
		if (entry.startsWith("-")) {
			const target = entry.slice(1).trim();
			const at = next.findIndex((item) => sameText(item, target));
			if (at !== -1) next.splice(at, 1);
		} else if (entry.includes(">")) {
			const [from = "", to = ""] = entry.split(">").map((part) => part.trim());
			const at = next.findIndex((item) => sameText(item, from));
			if (at !== -1 && to) next[at] = to;
			else if (to && !next.some((item) => sameText(item, to))) next.push(to);
		} else {
			const value = entry.startsWith("+") ? entry.slice(1).trim() : entry;
			if (value && !next.some((item) => sameText(item, value))) next.push(value);
		}
	}
	return next;
}

function applyCategory(tags: string[], tag: string): void {
	const incoming = parseCategory(tag);
	if (!incoming) {
		upsert(tags, tag);
		return;
	}

	const key = incoming.label.toLowerCase();
	const index = tags.findIndex((existing) => tagKey(existing) === key && existing.includes(":"));
	const existing = index !== -1 ? parseCategory(tags[index] as string) : null;

	// `HP:+2` adjusts an existing number held in a category tag.
	if (incoming.entries.length === 1) {
		const signed = (incoming.entries[0] as string).match(new RegExp(String.raw`^([+-])\s*(${NUM})$`));
		if (signed && adjustNumeric(tags, incoming.label, parseFloat(signed[2] ?? "") * (signed[1] === "-" ? -1 : 1))) {
			return;
		}
	}

	const isModifier = (entry: string): boolean =>
		entry.startsWith("+") || entry.startsWith("-") || entry.includes(">");
	const patch = incoming.entries.length > 0 && incoming.entries.every(isModifier);

	// Rewrite replaces the list; a patch edits the existing one.
	const base = patch && existing ? existing.entries : [];
	const list = applyListEntries(base, incoming.entries);

	if (list.length === 0) {
		if (index !== -1) tags.splice(index, 1);
		return;
	}

	const separator = existing?.separator ?? incoming.separator;
	const joiner = existing?.joiner ?? incoming.joiner;
	const label = existing?.label ?? incoming.label;
	const text = `${label}${separator}${list.join(joiner)}`;
	if (index !== -1) tags[index] = text;
	else tags.push(text);
}

// --- replace -----------------------------------------------------------------

function applyReplace(tags: string[], from: string, to: string): void {
	if (!to) return;

	// `×3>1` and `Gold 45>52`: the new side may be a bare number.
	if (COUNT_RE.test(from) && new RegExp(`^×?\\s*(${NUM})$`).test(to)) {
		setCount(tags, parseFloat(to.replace("×", "")));
		return;
	}
	const fromSet = from.match(SET_RE);
	if (fromSet && /^\d+(?:\.\d+)?$/.test(to)) {
		const label = fromSet[1] as string;
		if (!setNumeric(tags, label, parseFloat(to))) upsert(tags, `${label} ${to}`);
		return;
	}

	const at = tags.findIndex((tag) => sameText(tag, from));
	if (at !== -1) tags[at] = to;
	else upsert(tags, to);
}

// --- public API --------------------------------------------------------------

/**
 * Apply a list of incoming tag changes to an element's existing tags and
 * return the resulting tags. `existing` is not modified.
 */
export function applyTagChanges(existing: readonly string[], changes: readonly string[]): string[] {
	const tags = [...existing];

	for (const raw of changes) {
		let change = raw.trim().replace(/→|->/g, ">");
		if (!change) continue;

		// Rule 1: `-value` removes.
		if (change.startsWith("-")) {
			const target = change.slice(1).trim();
			if (!target) continue;
			const at = tags.findIndex((tag) => tag === target || tagKey(tag) === tagKey(target));
			if (at !== -1) tags.splice(at, 1);
			continue;
		}

		// A leading `+` only stresses that something is new.
		if (change.startsWith("+")) {
			change = change.slice(1).trim();
			if (!change) continue;
		}

		// Rule 2: categories (checked first so `cat:a>b` stays a list edit).
		if (/^[^:>]+:/.test(change)) {
			applyCategory(tags, change);
			continue;
		}

		// Rule 1: `old>new` replaces.
		if (change.includes(">")) {
			const [from = "", to = ""] = change.split(">").map((part) => part.trim());
			applyReplace(tags, from, to);
			continue;
		}

		// Rule 4: counts.
		const count = change.match(COUNT_RE);
		if (count) {
			const value = parseFloat(count[2] ?? "");
			if (count[1] === "") {
				setCount(tags, value);
			} else {
				const hit = findCount(tags);
				const delta = count[1] === "-" ? -value : value;
				if (hit) tags[hit.index] = `×${formatNumber(hit.value + delta)}`;
				else tags.push(change);
			}
			continue;
		}

		// Rule 3: numbers are adjusted (`HP-2`, `HP +3`) ...
		const adjust = change.match(ADJUST_RE);
		if (adjust) {
			const delta = parseFloat(adjust[3] ?? "") * (adjust[2] === "-" ? -1 : 1);
			// Only arithmetic when there is a number to adjust: otherwise this is
			// just a plain tag that happens to look like one ("T-800", "B-52").
			if (!adjustNumeric(tags, adjust[1] as string, delta)) upsert(tags, change);
			continue;
		}

		// ... or set (`HP 6`).
		const set = change.match(SET_RE);
		if (set) {
			if (!setNumeric(tags, set[1] as string, parseFloat(set[2] ?? ""))) upsert(tags, change);
			continue;
		}

		// Rule 1: plain values add up.
		upsert(tags, change);
	}

	return tags;
}

/**
 * Split a tag's raw `a|b|c` body into trimmed, non-empty changes. Multi-line
 * tags (continuation lines) read the same as single-line ones.
 */
export function splitTagBody(body: string | undefined): string[] {
	return (body ?? "")
		.split("|")
		.map((part) => part.trim())
		.filter((part) => part !== "");
}
