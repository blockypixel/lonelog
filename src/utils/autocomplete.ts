/**
 * Lonelog Auto-completion
 * Provides intelligent suggestions for Lonelog notation tags
 */

import {
	App,
	Editor,
	EditorPosition,
	EditorSuggest,
	EditorSuggestContext,
	EditorSuggestTriggerInfo,
	TFile,
} from "obsidian";
import { NotationParser, ParsedElements } from "./parser";
import { getLibrarySourceFor, type LibraryElementKind } from "../library/registry";
import { t } from "../i18n/i18n";
import { getParserOptions } from "../settings";
import type LonelogPlugin from "../main";

interface TagSuggestion {
	name: string;
	type: "npc" | "location" | "thread" | "pc" | "clock" | "track" | "timer" | "room" | "inventory" | "wealth" | "foe";
	tags?: string[];
	current?: number;
	max?: number;
	archived?: boolean;
	/** Defined in the shared library: inserted as a bare name reference. */
	fromLibrary?: boolean;
	displayText: string;
}

export class LonelogAutoComplete extends EditorSuggest<TagSuggestion> {
	private parsedElements: ParsedElements | null = null;
	private lastContent: string = "";
	/** The note being edited: its campaign, if any, supplies the base state. */
	private currentPath: string | undefined;
	private activeSessionKey: string | null = null;
	private plugin?: LonelogPlugin;

	constructor(app: App, plugin?: LonelogPlugin) {
		super(app);
		this.plugin = plugin;
	}

	/**
	 * Reset cached parse results (e.g., when plugin settings change).
	 */
	invalidateCache(): void {
		this.parsedElements = null;
		this.activeSessionKey = null;
	}

	/**
	 * Trigger auto-completion on specific patterns
	 */
	onTrigger(
		cursor: EditorPosition,
		editor: Editor,
		file: TFile | null
	): EditorSuggestTriggerInfo | null {
		if (!file) return null;

		const line = editor.getLine(cursor.line);
		const beforeCursor = line.substring(0, cursor.ch);

		// Single regex for all tags supporting optional '#' prefix
		const tagMatch = beforeCursor.match(/\[(#)?(N|L|Thread|PC|E|Clock|Track|Timer|R|Inv|Wealth|F):([^\]|]*)$/i);
		if (tagMatch) {
			const query = tagMatch[3] || "";
			const start = cursor.ch - query.length;
			const sessionKey = `${file.path}:${cursor.line}:${start}:${tagMatch[2]?.toUpperCase() || ""}`;

			// Parse once when entering a new autocomplete session and reuse the result
			// while the user keeps typing inside the same tag context.
			if (sessionKey !== this.activeSessionKey) {
				const content = editor.getValue();
				const options = this.plugin ? getParserOptions(this.plugin.settings, file.path) : undefined;
				this.parsedElements = NotationParser.parse(content, options);
				this.lastContent = content;
				this.currentPath = file.path;
				this.activeSessionKey = sessionKey;
			}

			return {
				start: { line: cursor.line, ch: start },
				end: cursor,
				query,
			};
		}

		this.activeSessionKey = null;

		return null;
	}


	/**
	 * Get suggestions based on current context
	 */
	getSuggestions(
		context: EditorSuggestContext
	): TagSuggestion[] | Promise<TagSuggestion[]> {
		// Avoid reparsing the full document during IME composition.
		// Composition generates many transient states that are not useful for suggestions.
		if ((this.context as { editor?: Editor & { cm?: { composing?: boolean } } } | null)?.editor?.cm?.composing) {
			return [];
		}

		// Parse document if needed. In the common case, onTrigger already parsed
		// once for the active autocomplete session, so query updates don't keep
		// reparsing the full document.
		if (!this.parsedElements) {
			const content = context.editor.getValue();
			const options = this.plugin ? getParserOptions(this.plugin.settings, context.file?.path) : undefined;
			this.parsedElements = NotationParser.parse(content, options);
			this.lastContent = content;
			this.currentPath = context.file?.path;
		}

		if (!this.parsedElements) {
			return [];
		}

		const line = context.editor.getLine(context.start.line);
		const beforeCursor = line.substring(0, context.end.ch);
		const query = context.query.toLowerCase();

		// Determine which type of tag we're completing using regex to ensure we're at the current tag
		if (/\[(#)?N:[^\]|]*$/i.test(beforeCursor)) {
			return this.getNPCSuggestions(query);
		} else if (/\[(#)?L:[^\]|]*$/i.test(beforeCursor)) {
			return this.getLocationSuggestions(query);
		} else if (/\[(#)?Thread:[^\]|]*$/i.test(beforeCursor)) {
			return this.getThreadSuggestions(query);
		} else if (/\[(#)?PC:[^\]|]*$/i.test(beforeCursor)) {
			return this.getPCSuggestions(query);
		} else if (/\[(#)?(E|Clock):[^\]|]*$/i.test(beforeCursor)) {
			return this.getProgressSuggestions(query, "clock");
		} else if (/\[(#)?Track:[^\]|]*$/i.test(beforeCursor)) {
			return this.getProgressSuggestions(query, "track");
		} else if (/\[(#)?Timer:[^\]|]*$/i.test(beforeCursor)) {
			return this.getProgressSuggestions(query, "timer");
		} else if (/\[(#)?R:[^\]|]*$/i.test(beforeCursor)) {
			return this.getRoomSuggestions(query);
		} else if (/\[(#)?Inv:[^\]|]*$/i.test(beforeCursor)) {
			return this.getInventorySuggestions(query);
		} else if (/\[(#)?Wealth:[^\]|]*$/i.test(beforeCursor)) {
			return this.getWealthSuggestions(query);
		} else if (/\[(#)?F:[^\]|]*$/i.test(beforeCursor)) {
			return this.getFoeSuggestions(query, context.start.line);
		}

		return [];
	}


	/**
	 * Get NPC suggestions
	 */
	private getNPCSuggestions(query: string): TagSuggestion[] {
		if (!this.parsedElements) return [];

		const hideArchivedNpcs = Boolean(this.plugin?.settings.enableNpcArchiving);
		const suggestions: TagSuggestion[] = [];

		for (const [name, npc] of this.parsedElements.npcs.entries()) {
			if (hideArchivedNpcs && npc.archived) continue;
			if (query === "" || name.toLowerCase().includes(query)) {
				const tagsDisplay =
					npc.tags.length > 0 ? ` (${npc.tags.join(", ")})` : "";
				suggestions.push({
					name,
					type: "npc",
					tags: npc.tags,
					archived: npc.archived,
					...(npc.fromLibrary ? { fromLibrary: true } : {}),
					displayText: `${name}${tagsDisplay}`,
				});
			}
		}

		this.addLibrarySuggestions("npc", this.parsedElements.npcs.keys(), query, suggestions);

		// Sort by relevance
		return this.sortSuggestions(suggestions, query);
	}

	/**
	 * Get location suggestions
	 */
	private getLocationSuggestions(query: string): TagSuggestion[] {
		if (!this.parsedElements) return [];

		const suggestions: TagSuggestion[] = [];

		for (const [name, location] of this.parsedElements.locations.entries()) {
			if (query === "" || name.toLowerCase().includes(query)) {
				const tagsDisplay =
					location.tags.length > 0
						? ` (${location.tags.join(", ")})`
						: "";
				suggestions.push({
					name,
					type: "location",
					tags: location.tags,
					...(location.fromLibrary ? { fromLibrary: true } : {}),
					displayText: `${name}${tagsDisplay}`,
				});
			}
		}

		this.addLibrarySuggestions("location", this.parsedElements.locations.keys(), query, suggestions);

		return this.sortSuggestions(suggestions, query);
	}

	/**
	 * Add elements that the shared library defines but this note has not
	 * mentioned yet. Names the note already uses are skipped (case-insensitive),
	 * since their library state is already part of the note's own entry.
	 * Library elements are always inserted as a bare name (see selectSuggestion).
	 */
	private addLibrarySuggestions(
		kind: LibraryElementKind,
		localNames: Iterable<string>,
		query: string,
		suggestions: TagSuggestion[],
		progressType?: "clock" | "track" | "timer"
	): void {
		// The note's campaign (earlier sessions over the library), else the library.
		const library = getLibrarySourceFor(this.currentPath);
		if (!library) return;

		const local = new Set(Array.from(localNames, (name) => name.toLowerCase()));
		const wanted = (name: string): boolean =>
			!local.has(name.toLowerCase()) && (query === "" || name.toLowerCase().includes(query));
		const withTags = (tags: readonly string[]): string => (tags.length > 0 ? ` (${tags.join(", ")})` : "");

		switch (kind) {
			case "npc":
			case "location":
			case "pc": {
				const settings = this.plugin?.settings;
				const archiving = Boolean(settings?.enableNpcArchiving) && kind === "npc";
				for (const { name, data } of library.list(kind)) {
					if (!wanted(name)) continue;
					if (archiving && NotationParser.isArchived(data.tags, settings?.npcArchiveTags)) continue;
					suggestions.push({
						name,
						type: kind,
						tags: [...data.tags],
						fromLibrary: true,
						displayText: `${name}${withTags(data.tags)}`,
					});
				}
				return;
			}
			case "thread":
				for (const { name, data } of library.list("thread")) {
					if (!wanted(name)) continue;
					suggestions.push({
						name,
						type: "thread",
						fromLibrary: true,
						displayText: `${name} [${data.state}]`,
					});
				}
				return;
			case "foe":
				for (const { name, data } of library.list("foe")) {
					if (!wanted(name)) continue;
					suggestions.push({
						name,
						type: "foe",
						tags: [...data.stats],
						fromLibrary: true,
						displayText: `${name}${withTags(data.stats)}`,
					});
				}
				return;
			case "room":
				for (const { name, data } of library.list("room")) {
					if (!wanted(name)) continue;
					let displayText = `R${name}`;
					if (data.description) displayText += ` (${data.description})`;
					if (data.status.length > 0) displayText += ` [${data.status.join(", ")}]`;
					suggestions.push({ name, type: "room", fromLibrary: true, displayText });
				}
				return;
			case "item":
				for (const { name, data } of library.list("item")) {
					if (!wanted(name)) continue;
					let displayText = name;
					if (data.quantity && data.quantity !== "1") displayText += ` (x${data.quantity})`;
					if (data.properties.length > 0) displayText += ` [${data.properties.join(", ")}]`;
					suggestions.push({ name, type: "inventory", fromLibrary: true, displayText });
				}
				return;
			case "progress":
				for (const { name, data } of library.list("progress")) {
					if (data.type !== progressType || !wanted(name)) continue;
					const value = data.max !== undefined ? `${data.current}/${data.max}` : `${data.current}`;
					suggestions.push({
						name,
						type: data.type,
						current: data.current,
						max: data.max,
						fromLibrary: true,
						displayText: `${name} [${value}]`,
					});
				}
				return;
		}
	}

	/**
	 * Get thread suggestions
	 */
	private getThreadSuggestions(query: string): TagSuggestion[] {
		if (!this.parsedElements) return [];

		const suggestions: TagSuggestion[] = [];

		for (const [name, thread] of this.parsedElements.threads.entries()) {
			if (query === "" || name.toLowerCase().includes(query)) {
				suggestions.push({
					name,
					type: "thread",
					...(thread.fromLibrary ? { fromLibrary: true } : {}),
					displayText: `${name} [${thread.state}]`,
				});
			}
		}

		this.addLibrarySuggestions("thread", this.parsedElements.threads.keys(), query, suggestions);

		return this.sortSuggestions(suggestions, query);
	}

	/**
	 * Get PC suggestions
	 */
	private getPCSuggestions(query: string): TagSuggestion[] {
		if (!this.parsedElements) return [];

		const suggestions: TagSuggestion[] = [];

		for (const [name, pc] of this.parsedElements.pcs.entries()) {
			if (query === "" || name.toLowerCase().includes(query)) {
				const tagsDisplay =
					pc.tags.length > 0 ? ` (${pc.tags.join(", ")})` : "";
				suggestions.push({
					name,
					type: "pc",
					tags: pc.tags,
					...(pc.fromLibrary ? { fromLibrary: true } : {}),
					displayText: `${name}${tagsDisplay}`,
				});
			}
		}

		this.addLibrarySuggestions("pc", this.parsedElements.pcs.keys(), query, suggestions);

		return this.sortSuggestions(suggestions, query);
	}

	/**
	 * Get progress suggestions (clocks, tracks, timers)
	 */
	private getProgressSuggestions(
		query: string,
		type: "clock" | "track" | "timer"
	): TagSuggestion[] {
		if (!this.parsedElements) return [];

		const suggestions: TagSuggestion[] = [];

		for (const item of this.parsedElements.progress) {
			if (item.type !== type) continue;

			if (query === "" || item.name.toLowerCase().includes(query)) {
				let displayText = item.name;
				if (item.max !== undefined) {
					displayText += ` [${item.current}/${item.max}]`;
				} else {
					displayText += ` [${item.current}]`;
				}

				suggestions.push({
					name: item.name,
					type: item.type,
					current: item.current,
					max: item.max,
					...(item.fromLibrary ? { fromLibrary: true } : {}),
					displayText,
				});
			}
		}

		this.addLibrarySuggestions(
			"progress",
			this.parsedElements.progress.filter((item) => item.type === type).map((item) => item.name),
			query,
			suggestions,
			type
		);

		return this.sortSuggestions(suggestions, query);
	}

	/**
	 * Get Room suggestions
	 */
	private getRoomSuggestions(query: string): TagSuggestion[] {
		if (!this.parsedElements) return [];

		const suggestions: TagSuggestion[] = [];

		for (const [id, room] of this.parsedElements.rooms.entries()) {
			if (query === "" || id.toLowerCase().includes(query)) {
				let displayText = `R${id}`;
				if (room.description) displayText += ` (${room.description})`;
				if (room.status.length > 0) displayText += ` [${room.status.join(", ")}]`;

				suggestions.push({
					name: id,
					type: "room",
					...(room.fromLibrary ? { fromLibrary: true } : {}),
					displayText,
				});
			}
		}

		this.addLibrarySuggestions("room", this.parsedElements.rooms.keys(), query, suggestions);

		return this.sortSuggestions(suggestions, query);
	}

	/**
	 * Get Inventory suggestions
	 */
	private getInventorySuggestions(query: string): TagSuggestion[] {
		if (!this.parsedElements) return [];

		const suggestions: TagSuggestion[] = [];

		for (const [name, item] of this.parsedElements.inventory.entries()) {
			if (query === "" || name.toLowerCase().includes(query)) {
				let displayText = name;
				if (item.quantity && item.quantity !== "1" && item.quantity !== "") {
					displayText += ` (x${item.quantity})`;
				}
				
				if (item.properties && item.properties.length > 0) {
					displayText += ` [${item.properties.join(", ")}]`;
				}

				suggestions.push({
					name,
					type: "inventory",
					...(item.fromLibrary ? { fromLibrary: true } : {}),
					displayText,
				});
			}
		}

		this.addLibrarySuggestions("item", this.parsedElements.inventory.keys(), query, suggestions);

		return this.sortSuggestions(suggestions, query);
	}

	/**
	 * Get Wealth suggestions
	 */
	private getWealthSuggestions(query: string): TagSuggestion[] {
		if (!this.parsedElements) return [];

		const suggestions: TagSuggestion[] = [];

		for (const [name, qty] of this.parsedElements.wealth.entries()) {
			if (query === "" || name.toLowerCase().includes(query)) {
				let displayText = `${name} (${qty})`;

				suggestions.push({
					name,
					type: "wealth",
					displayText,
				});
			}
		}

		return this.sortSuggestions(suggestions, query);
	}

	/**
	 * Get Foe suggestions
	 */
	private getFoeSuggestions(query: string, cursorLine: number): TagSuggestion[] {
		if (!this.parsedElements) return [];

		const isolateCombatFoes = Boolean(this.plugin?.settings.isolateCombatFoes);
		let encounters = this.parsedElements.combat;

		if (isolateCombatFoes) {
			const activeEncounter = NotationParser.getCombatEncounterAtLine(
				this.parsedElements.combat,
				cursorLine
			);
			encounters = activeEncounter ? [activeEncounter] : [];
		}

		const suggestions: TagSuggestion[] = [];
		const seenFoes = new Set<string>();

		for (const encounter of encounters) {
			for (const [name, combatant] of encounter.combatants.entries()) {
				if (combatant.type === "foe" && !seenFoes.has(name)) {
					seenFoes.add(name);
					if (query === "" || name.toLowerCase().includes(query)) {
						suggestions.push({
							name,
							type: "foe",
							tags: combatant.stats,
							...(combatant.fromLibrary ? { fromLibrary: true } : {}),
							displayText: `${name}${combatant.stats.length > 0 ? ` (${combatant.stats.join(", ")})` : ""}`,
						});
					}
				}
			}
		}

		// Library foes are templates, so they are offered in every encounter.
		this.addLibrarySuggestions("foe", seenFoes, query, suggestions);

		return this.sortSuggestions(suggestions, query);
	}

	/**
	 * Sort suggestions by relevance
	 */
	private sortSuggestions(
		suggestions: TagSuggestion[],
		query: string
	): TagSuggestion[] {
		const lowerQuery = query.toLowerCase();

		return suggestions.sort((a, b) => {
			const aName = a.name.toLowerCase();
			const bName = b.name.toLowerCase();

			// Exact match first
			if (aName === lowerQuery && bName !== lowerQuery) return -1;
			if (aName !== lowerQuery && bName === lowerQuery) return 1;

			// Active entries before archived entries
			if (Boolean(a.archived) !== Boolean(b.archived)) {
				return a.archived ? 1 : -1;
			}

			// Starts with query
			const aStarts = aName.startsWith(lowerQuery);
			const bStarts = bName.startsWith(lowerQuery);
			if (aStarts && !bStarts) return -1;
			if (!aStarts && bStarts) return 1;

			// Alphabetical
			return a.name.localeCompare(b.name);
		});
	}

	/**
	 * Render suggestion in popup
	 */
	renderSuggestion(suggestion: TagSuggestion, el: HTMLElement): void {
		const container = el.createDiv({
			cls: suggestion.archived ? "lonelog-suggestion is-archived" : "lonelog-suggestion",
		});

		// Name and type
		const nameEl = container.createDiv({ cls: "lonelog-suggestion-name" });
		nameEl.setText(suggestion.name);

		// Tags/state info or progress info
		if (suggestion.tags && suggestion.tags.length > 0) {
			const tagsEl = container.createDiv({
				cls: "lonelog-suggestion-tags",
			});
			tagsEl.setText(suggestion.tags.join(" | "));
		} else if (suggestion.current !== undefined) {
			const progressEl = container.createDiv({
				cls: "lonelog-suggestion-tags",
			});
			if (suggestion.max !== undefined) {
				progressEl.setText(`${suggestion.current} / ${suggestion.max}`);
			} else {
				progressEl.setText(`${suggestion.current}`);
			}
		}

		// Type indicator
		const typeEl = container.createDiv({ cls: "lonelog-suggestion-type" });
		typeEl.setText(
			suggestion.fromLibrary
				? `${suggestion.type.toUpperCase()} · ${t("autocomplete.source-library")}`
				: suggestion.type.toUpperCase()
		);
	}


	/**
	 * Handle suggestion selection
	 */
	selectSuggestion(
		suggestion: TagSuggestion,
		evt: MouseEvent | KeyboardEvent
	): void {
		if (!this.context) return;

		const editor = this.context.editor;
		const line = editor.getLine(this.context.start.line);
		const beforeCursor = line.substring(0, this.context.end.ch);

		// Determine what to insert based on tag type
		let insertion = "";

		// Check if we're completing a reference [#N:
		const isReference = /\[#\w+:/.test(beforeCursor);

		if (isReference) {
			// Just close the reference tag
			insertion = `${suggestion.name}`;
		} else {
			// Complete the tag with placeholder for additional info
			switch (suggestion.type) {
				case "npc":
				case "location":
				case "pc":
				case "foe":
					// Library entities are referenced by name only: the note starts
					// from the library's tags, so copying them would just be noise.
					// Anything else carries its existing tags along.
					if (suggestion.tags && suggestion.tags.length > 0 && !suggestion.fromLibrary) {
						insertion = `${suggestion.name}|${suggestion.tags.join("|")}`;
					} else {
						insertion = `${suggestion.name}`;
					}
					break;
				case "thread":
					// A library thread already has its state; `|Open` would overwrite it.
					insertion = suggestion.fromLibrary ? suggestion.name : `${suggestion.name}|Open`;
					break;
				case "clock": {
					// Detect prefix (E: or Clock:). A library tracker is referenced by
					// name: writing its value again would reset it.
					insertion = suggestion.fromLibrary
						? suggestion.name
						: `${suggestion.name} ${suggestion.current}/${suggestion.max}`;
					break;
				}
				case "track":
					insertion = suggestion.fromLibrary
						? suggestion.name
						: `${suggestion.name} ${suggestion.current}/${suggestion.max}`;
					break;
				case "timer":
					insertion = suggestion.fromLibrary
						? suggestion.name
						: `${suggestion.name} ${suggestion.current}`;
					break;
				case "room":
					insertion = suggestion.fromLibrary ? suggestion.name : `${suggestion.name}|active`;
					break;
				case "inventory":
				case "wealth":
					insertion = `${suggestion.name}`;
					break;
			}
		}


		// Replace the query with the insertion
		editor.replaceRange(
			insertion,
			this.context.start,
			this.context.end
		);

		// Position cursor before the closing bracket for easy editing
		if (!isReference) {
			const newPos = {
				line: this.context.start.line,
				ch: this.context.start.ch + insertion.length - 1,
			};
			editor.setCursor(newPos);
		}
	}
}
