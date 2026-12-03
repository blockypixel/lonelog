jest.mock(
	"obsidian",
	() => ({
		EditorSuggest: class {
			app: unknown;
			constructor(app: unknown) {
				this.app = app;
			}
		},
		PluginSettingTab: class {},
		Setting: class {},
	}),
	{ virtual: true }
);

import type { Editor, EditorSuggestContext } from "obsidian";
import { LonelogAutoComplete } from "../src/utils/autocomplete";
import { LibraryIndex, setActiveLibrary, type LibraryFile } from "../src/library/library-index";
import { NotationParser } from "../src/utils/parser";
import { DEFAULT_SETTINGS, type LonelogSettings } from "../src/settings";
import type LonelogPlugin from "../src/main";

class FakeVault {
	constructor(private files: Record<string, string>) {}
	getMarkdownFiles(): LibraryFile[] {
		return Object.keys(this.files).map((path) => ({ path, extension: "md" }));
	}
	async cachedRead(file: LibraryFile): Promise<string> {
		return this.files[file.path] ?? "";
	}
}

async function useLibrary(files: Record<string, string>) {
	const index = new LibraryIndex(new FakeVault(files), "Library");
	await index.rebuild();
	setActiveLibrary(index);
}

function createPlugin(overrides: Partial<LonelogSettings> = {}): LonelogPlugin {
	return { settings: { ...DEFAULT_SETTINGS, ...overrides } } as unknown as LonelogPlugin;
}

interface Harness {
	autoComplete: LonelogAutoComplete;
	replaceRange: jest.Mock;
	setCursor: jest.Mock;
	suggestions: ReturnType<LonelogAutoComplete["getSuggestions"]>;
	context: EditorSuggestContext;
}

/** Cursor sits at the end of the last line of `content`. */
function open(content: string, overrides: Partial<LonelogSettings> = {}): Harness {
	const lines = content.split("\n");
	const replaceRange = jest.fn();
	const setCursor = jest.fn();
	const editor = {
		getValue: () => content,
		getLine: (n: number) => lines[n] ?? "",
		replaceRange,
		setCursor,
	} as unknown as Editor;

	const autoComplete = new LonelogAutoComplete({} as never, createPlugin(overrides));
	const line = lines.length - 1;
	const trigger = autoComplete.onTrigger(
		{ line, ch: (lines[line] ?? "").length },
		editor,
		{ path: "session.md" } as never
	);
	if (!trigger) throw new Error("expected a trigger");
	const context = { ...trigger, editor, file: { path: "session.md" } } as EditorSuggestContext;
	(autoComplete as unknown as { context: EditorSuggestContext }).context = context;
	return {
		autoComplete,
		replaceRange,
		setCursor,
		suggestions: autoComplete.getSuggestions(context),
		context,
	};
}

beforeEach(() => NotationParser.clearCache());
afterEach(() => setActiveLibrary(null));

describe("library entities in autocomplete", () => {
	const CAST = {
		"Library/cast.md": "[N:Jonah|friendly|blacksmith]\n[N:Old Tom|retired]\n[L:Harbor|busy]\n[PC:Kael|HP:12]",
	};

	it("suggests library NPCs the note has not mentioned yet", async () => {
		await useLibrary(CAST);
		const { suggestions } = open("[N:");
		const jonah = (suggestions as Array<{ name: string }>).find((s) => s.name === "Jonah");
		expect(jonah).toMatchObject({
			type: "npc",
			tags: ["friendly", "blacksmith"],
			fromLibrary: true,
		});
	});

	it("inserts library entities as a bare name, without copying their tags", async () => {
		await useLibrary(CAST);
		const h = open("[N:Jo");
		const jonah = (h.suggestions as Array<{ name: string }>).find((s) => s.name === "Jonah");
		expect(jonah).toBeDefined();
		h.autoComplete.selectSuggestion(jonah as never, {} as KeyboardEvent);
		expect(h.replaceRange).toHaveBeenCalledWith("Jonah", h.context.start, h.context.end);
	});

	it("does not list a library NPC twice when the note already mentions it", async () => {
		await useLibrary(CAST);
		const { suggestions } = open("[N:Jonah|dead]\n[N:");
		const matches = (suggestions as Array<{ name: string }>).filter((s) => s.name === "Jonah");
		expect(matches).toHaveLength(1);
		expect(matches[0]).toMatchObject({
			fromLibrary: true,
			tags: ["friendly", "blacksmith", "dead"],
		});
	});

	it("still inserts a note-only NPC with its tags, as before", async () => {
		await useLibrary(CAST);
		const h = open("[N:Stranger|tall|odd]\n[N:Str");
		const stranger = (h.suggestions as Array<{ name: string }>).find((s) => s.name === "Stranger");
		expect(stranger).toBeDefined();
		expect(stranger).not.toHaveProperty("fromLibrary");
		h.autoComplete.selectSuggestion(stranger as never, {} as KeyboardEvent);
		expect(h.replaceRange).toHaveBeenCalledWith("Stranger|tall|odd", h.context.start, h.context.end);
	});

	it("filters library suggestions by what has been typed", async () => {
		await useLibrary(CAST);
		const names = (open("[N:old").suggestions as Array<{ name: string }>).map((s) => s.name);
		expect(names).toEqual(["Old Tom"]);
	});

	it("suggests library locations and PCs", async () => {
		await useLibrary(CAST);
		expect((open("[L:").suggestions as Array<{ name: string }>).map((s) => s.name)).toEqual(["Harbor"]);
		expect((open("[PC:").suggestions as Array<{ name: string }>).map((s) => s.name)).toEqual(["Kael"]);
	});

	it("hides archived library NPCs when archiving is on, shows them when off", async () => {
		await useLibrary(CAST);
		const on = (open("[N:", { enableNpcArchiving: true }).suggestions as Array<{ name: string }>).map((s) => s.name);
		expect(on).toEqual(["Jonah"]);
		const off = (open("[N:", { enableNpcArchiving: false }).suggestions as Array<{ name: string }>).map((s) => s.name);
		expect(off).toEqual(expect.arrayContaining(["Jonah", "Old Tom"]));
	});

	it("also suggests library entities for [#N: references, inserted as a bare name", async () => {
		await useLibrary(CAST);
		const h = open("[#N:Jo");
		const jonah = (h.suggestions as Array<{ name: string }>).find((s) => s.name === "Jonah");
		expect(jonah).toBeDefined();
		h.autoComplete.selectSuggestion(jonah as never, {} as KeyboardEvent);
		expect(h.replaceRange).toHaveBeenCalledWith("Jonah", h.context.start, h.context.end);
	});

	it("behaves exactly as before when no library is active", () => {
		const { suggestions } = open("[N:Stranger|tall]\n[N:");
		expect((suggestions as Array<{ name: string }>).map((s) => s.name)).toEqual(["Stranger"]);
	});
});

type Row = { name: string; type: string; tags?: string[]; fromLibrary?: boolean; current?: number; max?: number };

function insertionFor(h: ReturnType<typeof open>, name: string): string | undefined {
	const row = (h.suggestions as Row[]).find((s) => s.name === name);
	expect(row).toBeDefined();
	h.autoComplete.selectSuggestion(row as never, {} as KeyboardEvent);
	const firstCall = h.replaceRange.mock.calls[0] as unknown[] | undefined;
	return firstCall?.[0] as string | undefined;
}

describe("library threads, foes, rooms and trackers in autocomplete", () => {
	const WORLD = {
		"Library/world.md": [
			"[Thread:Find the heir|Active]",
			"[F:Goblin|HP 7|AC 12]",
			"[R:3|status:unexplored|armory]",
			"[Clock:Doom 0/6]",
			"[Track:Escape 0/10]",
			"[Timer:Torch 60]",
		].join("\n"),
	};

	it("threads: offered with their state, inserted as a bare name (no |Open)", async () => {
		await useLibrary(WORLD);
		const h = open("[Thread:Fi");
		const row = (h.suggestions as Row[]).find((s) => s.name === "Find the heir");
		expect(row).toMatchObject({ type: "thread", fromLibrary: true });
		expect(insertionFor(h, "Find the heir")).toBe("Find the heir");
	});

	it("threads: a note-defined thread still inserts |Open", async () => {
		await useLibrary(WORLD);
		const h = open("[Thread:Dig|Open]\n[Thread:Di");
		expect(insertionFor(h, "Dig")).toBe("Dig|Open");
	});

	it("threads: one already in the note is listed once and still inserts bare", async () => {
		await useLibrary(WORLD);
		const h = open("[Thread:Find the heir|Closed]\n[Thread:");
		expect((h.suggestions as Row[]).filter((s) => s.name === "Find the heir")).toHaveLength(1);
		expect(insertionFor(h, "Find the heir")).toBe("Find the heir");
	});

	it("foes: library templates are offered inside a combat block, inserted bare", async () => {
		await useLibrary(WORLD);
		const h = open("[COMBAT]\n[F:Gob");
		const row = (h.suggestions as Row[]).find((s) => s.name === "Goblin");
		expect(row).toMatchObject({ type: "foe", tags: ["HP 7", "AC 12"], fromLibrary: true });
		expect(insertionFor(h, "Goblin")).toBe("Goblin");
	});

	it("foes: still offered when combat foes are isolated per encounter", async () => {
		await useLibrary(WORLD);
		const h = open("[COMBAT]\n[F:Gob", { isolateCombatFoes: true });
		expect((h.suggestions as Row[]).map((s) => s.name)).toContain("Goblin");
	});

	it("foes: a foe in the encounter keeps carrying its tags when it is not from the library", async () => {
		await useLibrary(WORLD);
		const h = open("[COMBAT]\n[F:Bandit|HP 5]\n[F:Ban");
		expect(insertionFor(h, "Bandit")).toBe("Bandit|HP 5");
	});

	it("rooms: offered by id, inserted bare (no |active); note-defined rooms keep |active", async () => {
		await useLibrary(WORLD);
		const lib = open("[R:");
		expect((lib.suggestions as Row[]).find((s) => s.name === "3")).toMatchObject({ type: "room", fromLibrary: true });
		expect(insertionFor(lib, "3")).toBe("3");

		const local = open("[R:9|status:active]\n[R:");
		expect(insertionFor(local, "9")).toBe("9|active");
	});

	it("clocks, tracks and timers: offered per type, inserted without resetting their value", async () => {
		await useLibrary(WORLD);
		const clock = open("[Clock:");
		expect((clock.suggestions as Row[]).map((s) => s.name)).toEqual(["Doom"]);
		expect(insertionFor(clock, "Doom")).toBe("Doom");

		const track = open("[Track:");
		expect((track.suggestions as Row[]).map((s) => s.name)).toEqual(["Escape"]);
		expect(insertionFor(track, "Escape")).toBe("Escape");

		const timer = open("[Timer:");
		expect((timer.suggestions as Row[]).map((s) => s.name)).toEqual(["Torch"]);
		expect(insertionFor(timer, "Torch")).toBe("Torch");
	});

	it("trackers defined in the note still insert their value", async () => {
		await useLibrary(WORLD);
		const h = open("[Clock:Fog 1/4]\n[Clock:Fo");
		expect(insertionFor(h, "Fog")).toBe("Fog 1/4");
	});
});

describe("library items in autocomplete", () => {
	const GEAR = { "Library/gear.md": "[Inv:Healing Potion|×2|magical]\n[Inv:Rope|×1|50ft]" };

	it("offers library items with their count and properties, inserted as a bare name", async () => {
		await useLibrary(GEAR);
		const h = open("[Inv:Hea");
		const row = (h.suggestions as Row[]).find((s) => s.name === "Healing Potion");
		expect(row).toMatchObject({ type: "inventory", fromLibrary: true });
		expect(insertionFor(h, "Healing Potion")).toBe("Healing Potion");
	});

	it("lists an item once when the note already tracks it", async () => {
		await useLibrary(GEAR);
		const h = open("[Inv:Rope|×1|50ft]\n[Inv:Ro");
		expect((h.suggestions as Row[]).filter((s) => s.name === "Rope")).toHaveLength(1);
	});
});
