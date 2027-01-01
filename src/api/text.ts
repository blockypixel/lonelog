export function escapeRegex(value: string): string {
	return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function appendLine(content: string, line: string): string {
	if (!content.trim()) return line;
	return content.endsWith("\n") ? `${content}${line}` : `${content}\n${line}`;
}

export function findLastMatch(content: string, regex: RegExp): RegExpExecArray | null {
	regex.lastIndex = 0;
	let lastMatch: RegExpExecArray | null = null;
	let match: RegExpExecArray | null;
	while ((match = regex.exec(content)) !== null) {
		lastMatch = match;
	}
	return lastMatch;
}

export function mapValuesToArray<TValue>(map: Map<string, TValue>): TValue[] {
	return Array.from(map.values());
}
