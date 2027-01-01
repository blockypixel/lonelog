const FRONTMATTER_KEYS = ["ruleset", "start_date", "lonelog"] as const;
const TAG_MARKER_RE = /\[(?:#?(?:N|L|PC|Thread|E|Clock|Track|Timer|F|R|Inv|Wealth|Party|Faction|Goal|Quest|Loot|Advance|OOC)):/m;
const BLOCK_MARKER_RE = /```(?:lonelog|partylog)\b/m;
const LINE_MARKER_RE = /^(?:@(?:\([^)]+\))?|!|\?|d(?:\([^)]+\))?:|=>|\[\/?COMBAT\]|\[\/?DUNGEON STATUS\]|\[\/?RESOURCES\]|(?:###\s*(?:Scene|Escena)\b|T?\d*-?S\d+(?:\.\d+|[a-z])?\b))/im;

type FrontmatterLike = Record<string, unknown> | null | undefined;

export function hasLonelogFrontmatter(frontmatter: FrontmatterLike): boolean {
	if (!frontmatter) return false;
	return FRONTMATTER_KEYS.some((key) => frontmatter[key] !== undefined);
}

export function isLonelogContent(content: string): boolean {
	return BLOCK_MARKER_RE.test(content) || TAG_MARKER_RE.test(content) || LINE_MARKER_RE.test(content);
}

export function hasPartylogBlocks(content: string): boolean {
	return /```partylog\b/m.test(content);
}
