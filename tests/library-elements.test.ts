jest.mock(
	"obsidian",
	() => ({
		EditorSuggest: class {},
		PluginSettingTab: class {},
		Setting: class {},
	}),
	{ virtual: true }
);

import {
	LibraryIndex,
	foeTemplateName,
	setActiveLibrary,
	type LibraryFile,
} from "../src/library/library-index";
import { progressKey } from "../src/library/registry";
import { NotationParser, type ParserOptions } from "../src/utils/parser";

class FakeVault {
	files = new Map<string, string>();
	set(path: string, content: string): LibraryFile {
		this.files.set(path, content);
		return { path, extension: "md" };
	}
	getMarkdownFiles(): LibraryFile[] {
		return Array.from(this.files.keys()).map((path) => ({ path, extension: "md" }));
	}
	async cachedRead(file: LibraryFile): Promise<string> {
		return this.files.get(file.path) ?? "";
	}
}

const LIB: ParserOptions = { useLibrary: true };

async function makeLibrary(files: Record<string, string>) {
	const vault = new FakeVault();
	for (const [path, content] of Object.entries(files)) vault.set(path, content);
	const index = new LibraryIndex(vault, "Library");
	await index.rebuild();
	setActiveLibrary(index);
	return { vault, index };
}

beforeEach(() => NotationParser.clearCache());
afterEach(() => setActiveLibrary(null));

const parse = (content: string, options?: ParserOptions) => NotationParser.parse(content, options);

// ---------------------------------------------------------------------------
describe("numbers and counts on entity tags (no library needed)", () => {
	it("[N:Jonah|hp +2] adds to an existing value", () => {
		expect(parse("[N:Jonah|HP 8]\n[N:Jonah|hp +2]").npcs.get("Jonah")?.tags).toEqual(["HP 10"]);
	});
	it("[N:Jonah|hp -3] removes from it", () => {
		expect(parse("[N:Jonah|HP 8]\n[N:Jonah|hp -3]").npcs.get("Jonah")?.tags).toEqual(["HP 5"]);
	});
	it("spec form HP-2 / Gold-5 in one tag", () => {
		const pc = parse("[PC:Alex|HP 12|Gold 10]\n[PC:Alex|HP-2|Gold-5]").pcs.get("Alex");
		expect(pc?.tags).toEqual(["HP 10", "Gold 5"]);
	});
	it("a first mention has nothing to adjust, so it stays as written", () => {
		expect(parse("[N:Jonah|hp +2]").npcs.get("Jonah")?.tags).toEqual(["hp +2"]);
	});
	it("applies to locations and PCs", () => {
		expect(parse("[L:Harbor|Traffic 3]\n[L:Harbor|Traffic+2]").locations.get("Harbor")?.tags).toEqual(["Traffic 5"]);
		expect(parse("[PC:Kael|Stress 1]\n[PC:Kael|Stress +1]").pcs.get("Kael")?.tags).toEqual(["Stress 2"]);
	});
	it("counts replace or adjust", () => {
		expect(parse("[N:Bandits|×6]\n[N:Bandits|×-2]").npcs.get("Bandits")?.tags).toEqual(["×4"]);
		expect(parse("[N:Bandits|×6]\n[N:Bandits|×3]").npcs.get("Bandits")?.tags).toEqual(["×3"]);
	});
	it("a category holds one state", () => {
		expect(parse("[N:Guard|status:alert]\n[N:Guard|status:down]").npcs.get("Guard")?.tags).toEqual(["status:down"]);
	});
	it("old>new replaces, and so does the arrow form", () => {
		expect(parse("[N:Jonah|friendly]\n[N:Jonah|friendly>hostile]").npcs.get("Jonah")?.tags).toEqual(["hostile"]);
		expect(parse("[N:Jonah|friendly]\n[N:Jonah|friendly->hostile]").npcs.get("Jonah")?.tags).toEqual(["hostile"]);
	});
	it("inventory properties follow the same rules", () => {
		// (With a count present; the spec's omitted-count form is not handled by inventory yet.)
		const item = parse("[Inv:Short Sword|1|rusty]\n[Inv:Short Sword|1|rusty>repaired|sharp]").inventory.get("Short Sword");
		expect(item?.properties).toEqual(["repaired", "sharp"]);
	});
});

describe("library numbers: the library's value is what a note adjusts", () => {
	it("[N:Jonah|hp +2] on top of a library HP", async () => {
		await makeLibrary({ "Library/cast.md": "[N:Jonah|HP 10|friendly]" });
		expect(parse("[N:Jonah|hp +2]", LIB).npcs.get("Jonah")?.tags).toEqual(["HP 12", "friendly"]);
		expect(parse("[N:Jonah|hp -3]", LIB).npcs.get("Jonah")?.tags).toEqual(["HP 7", "friendly"]);
	});
	it("adjustments keep accumulating across mentions", async () => {
		await makeLibrary({ "Library/cast.md": "[N:Jonah|HP 10]" });
		expect(parse("[N:Jonah|hp -3]\n[N:Jonah|hp -2]\n[N:Jonah|hp +1]", LIB).npcs.get("Jonah")?.tags).toEqual(["HP 6"]);
	});
	it("each note starts from the library again (the library is never mutated)", async () => {
		const { index } = await makeLibrary({ "Library/cast.md": "[N:Jonah|HP 10]" });
		parse("[N:Jonah|hp -9]", LIB);
		NotationParser.clearCache();
		expect(parse("[N:Jonah]", LIB).npcs.get("Jonah")?.tags).toEqual(["HP 10"]);
		expect(index.getBase("npc", "Jonah")?.tags).toEqual(["HP 10"]);
	});
});

// ---------------------------------------------------------------------------
describe("foes", () => {
	it("stats accumulate through an encounter", () => {
		const content = [
			"[COMBAT]",
			"[F:Thug A|HP 6|pos:Close]",
			"[F:Thug A|HP-3]",
			"[F:Thug A|pos:Far]",
			"[/COMBAT]",
		].join("\n");
		const foe = parse(content).combat[0]?.combatants.get("Thug A");
		expect(foe?.stats).toEqual(["HP 3", "pos:Far"]);
	});

	it("a roster line sets values again", () => {
		const content = "[COMBAT]\n[F:Boss|HP 20]\n[F:Boss|HP-5]\nRd2 [PC:Alex|HP 9] [F:Boss|HP 12]\n[/COMBAT]";
		expect(parse(content).combat[0]?.combatants.get("Boss")?.stats).toEqual(["HP 12"]);
	});

	it("PCs and allies accumulate too", () => {
		const content = "[COMBAT]\n[PC:Alex|HP 12]\n[PC:Alex|HP-4]\n[N:Jordan|HP 8]\n[N:Jordan|HP +1]\n[/COMBAT]";
		const combat = parse(content).combat[0];
		expect(combat?.combatants.get("Alex")?.stats).toEqual(["HP 8"]);
		expect(combat?.combatants.get("Jordan")?.stats).toEqual(["HP 9"]);
	});

	describe("with a library bestiary", () => {
		const BESTIARY = { "Library/bestiary.md": "[F:Goblin|HP 7|AC 12]\n[F:Orc|HP 15|AC 14]" };

		it("seeds a foe from its template and applies the note's changes", async () => {
			await makeLibrary(BESTIARY);
			const content = "[COMBAT]\n[F:Goblin 1]\n[F:Goblin 1|HP-3]\n[F:Goblin 2]\n[/COMBAT]";
			const combat = parse(content, LIB).combat[0];
			expect(combat?.combatants.get("Goblin 1")?.stats).toEqual(["HP 4", "AC 12"]);
			expect(combat?.combatants.get("Goblin 1")?.fromLibrary).toBe(true);
			// A second instance starts fresh from the template.
			expect(combat?.combatants.get("Goblin 2")?.stats).toEqual(["HP 7", "AC 12"]);
		});

		it("works without [COMBAT] blocks in the library file, and inside them", async () => {
			await makeLibrary({ "Library/a.md": "[COMBAT]\n[F:Wolf|HP 5]\n[/COMBAT]" });
			const combat = parse("[COMBAT]\n[F:Wolf B]\n[/COMBAT]", LIB).combat[0];
			expect(combat?.combatants.get("Wolf B")?.stats).toEqual(["HP 5"]);
		});

		it("starts every encounter from the template again", async () => {
			await makeLibrary(BESTIARY);
			const content = "[COMBAT]\n[F:Goblin 1|HP-6]\n[/COMBAT]\n### S2\n[COMBAT]\n[F:Goblin 1]\n[/COMBAT]";
			const encounters = parse(content, LIB).combat;
			expect(encounters[0]?.combatants.get("Goblin 1")?.stats).toEqual(["HP 1", "AC 12"]);
			expect(encounters[1]?.combatants.get("Goblin 1")?.stats).toEqual(["HP 7", "AC 12"]);
		});

		it("prefers an exact library entry over the template", async () => {
			await makeLibrary({ "Library/a.md": "[F:Goblin|HP 7]\n[F:Goblin 1|HP 20]" });
			const combat = parse("[COMBAT]\n[F:Goblin 1]\n[F:Goblin 2]\n[/COMBAT]", LIB).combat[0];
			expect(combat?.combatants.get("Goblin 1")?.stats).toEqual(["HP 20"]);
			expect(combat?.combatants.get("Goblin 2")?.stats).toEqual(["HP 7"]);
		});

		it("only seeds foes, not PCs or allies with the same name", async () => {
			await makeLibrary(BESTIARY);
			const combat = parse("[COMBAT]\n[PC:Goblin]\n[N:Orc]\n[/COMBAT]", LIB).combat[0];
			expect(combat?.combatants.get("Goblin")?.stats).toEqual([]);
			expect(combat?.combatants.get("Orc")?.stats).toEqual([]);
		});

		it("leaves foes alone without useLibrary", async () => {
			await makeLibrary(BESTIARY);
			expect(parse("[COMBAT]\n[F:Goblin 1]\n[/COMBAT]").combat[0]?.combatants.get("Goblin 1")?.stats).toEqual([]);
		});
	});

	it("foeTemplateName strips only instance suffixes", () => {
		expect(foeTemplateName("Goblin 2")).toBe("Goblin");
		expect(foeTemplateName("Thug A")).toBe("Thug");
		expect(foeTemplateName("Goblin #3")).toBe("Goblin");
		expect(foeTemplateName("Pirate Captain")).toBe("Pirate Captain");
		expect(foeTemplateName("Goblin")).toBe("Goblin");
	});
});

// ---------------------------------------------------------------------------
describe("threads", () => {
	it("hold one state, replaced by a new one", () => {
		expect(parse("[Thread:Find heir|Open]\n[Thread:Find heir|Closed]").threads.get("Find heir")?.state).toBe("Closed");
	});
	it("old>new sets the new side (also ->, →)", () => {
		expect(parse("[Thread:X|Open]\n[Thread:X|Open>Closed]").threads.get("X")?.state).toBe("Closed");
		expect(parse("[Thread:X|Open]\n[Thread:X|Open->Closed]").threads.get("X")?.state).toBe("Closed");
		expect(parse("[Thread:X|Open]\n[Thread:X|Open→Closed]").threads.get("X")?.state).toBe("Closed");
		expect(parse("[Thread:X|Open>Closed]").threads.get("X")?.state).toBe("Closed");
	});
	it("a bare mention defaults to Open the first time and never resets it later", () => {
		expect(parse("[Thread:X]").threads.get("X")?.state).toBe("Open");
		expect(parse("[Thread:X|Closed]\n[#Thread:X]\n[Thread:X]").threads.get("X")?.state).toBe("Closed");
	});

	describe("with a library", () => {
		it("starts from the library's state, which a note can change", async () => {
			await makeLibrary({ "Library/plots.md": "[Thread:Find the heir|Active]" });
			const bare = parse("[Thread:Find the heir]", LIB).threads.get("Find the heir");
			expect(bare?.state).toBe("Active");
			expect(bare?.fromLibrary).toBe(true);
			expect(parse("[Thread:Find the heir|Closed]", LIB).threads.get("Find the heir")?.state).toBe("Closed");
			expect(parse("[Thread:Find the heir|Active>Closed]", LIB).threads.get("Find the heir")?.state).toBe("Closed");
		});
		it("matches names case-insensitively", async () => {
			await makeLibrary({ "Library/plots.md": "[Thread:Find the heir|Active]" });
			expect(parse("[Thread:find the HEIR]", LIB).threads.get("find the HEIR")?.state).toBe("Active");
		});
		it("is not applied without useLibrary", async () => {
			await makeLibrary({ "Library/plots.md": "[Thread:Find the heir|Active]" });
			expect(parse("[Thread:Find the heir]").threads.get("Find the heir")?.state).toBe("Open");
		});
	});
});

// ---------------------------------------------------------------------------
describe("rooms", () => {
	it("reads the current dungeon form: status:, description, exits:", () => {
		const room = parse("[R:4|status:active|storage room, dusty shelves|exits:S R2, E R5]").rooms.get("4");
		expect(room?.status).toEqual(["active"]);
		expect(room?.description).toBe("storage room, dusty shelves");
		expect(room?.exits).toEqual(["S R2", "E R5"]);
	});
	it("status replaces; + adds and - removes one", () => {
		const content = "[R:1|status:unexplored]\n[R:1|status:cleared]\n[R:1|status:+looted]";
		expect(parse(content).rooms.get("1")?.status).toEqual(["cleared", "looted"]);
		expect(parse(content + "\n[R:1|status:-looted]").rooms.get("1")?.status).toEqual(["cleared"]);
		expect(parse("[R:1|status:cleared, looted]").rooms.get("1")?.status).toEqual(["cleared", "looted"]);
	});
	it("exits replace as a whole, + adds one", () => {
		expect(parse("[R:1|exits:N R2]\n[R:1|exits:S R3]").rooms.get("1")?.exits).toEqual(["S R3"]);
		expect(parse("[R:1|exits:N R2]\n[R:1|exits:+S R3]").rooms.get("1")?.exits).toEqual(["N R2", "S R3"]);
	});
	it("a later mention without a description keeps the earlier one", () => {
		expect(parse("[R:1|status:active|guard room]\n[R:1|status:cleared]").rooms.get("1")?.description).toBe("guard room");
	});
	it("the legacy positional form still works", () => {
		const room = parse("[R:2|active|library]\n[R:2|+looted]").rooms.get("2");
		expect(room?.status).toEqual(["active", "looted"]);
		expect(room?.description).toBe("library");
	});
	it("seeds from a library room", async () => {
		await makeLibrary({ "Library/dungeon.md": "[R:3|status:unexplored|armory|exits:N R2, W R4]" });
		const room = parse("[R:3|status:cleared]", LIB).rooms.get("3");
		expect(room?.status).toEqual(["cleared"]);
		expect(room?.description).toBe("armory");
		expect(room?.exits).toEqual(["N R2", "W R4"]);
		expect(room?.fromLibrary).toBe(true);
		expect(parse("[R:3|status:+looted]", LIB).rooms.get("3")?.status).toEqual(["unexplored", "looted"]);
	});
	it("a bare reference shows the library room", async () => {
		await makeLibrary({ "Library/dungeon.md": "[R:3|status:unexplored|armory]" });
		expect(parse("[#R:3]", LIB).rooms.get("3")?.description).toBe("armory");
	});
});

// ---------------------------------------------------------------------------
describe("progress trackers", () => {
	it("[Clock:Name+1] advances", () => {
		const clock = parse("[Clock:Suspicion 2/6]\n[Clock:Suspicion+1]").progress[0];
		expect(clock).toMatchObject({ type: "clock", name: "Suspicion", current: 3, max: 6 });
	});
	it("tracks and timers move both ways, with or without a space", () => {
		expect(parse("[Track:Escape 1/10]\n[Track:Escape +2]\n[Track:Escape-1]").progress[0]?.current).toBe(2);
		expect(parse("[Timer:Dawn 5]\n[Timer:Dawn-1]\n[Timer:Dawn -1]").progress[0]?.current).toBe(3);
	});
	it("names with spaces work", () => {
		expect(parse("[Clock:Heat level 1/4]\n[Clock:Heat level +1]").progress[0]).toMatchObject({ name: "Heat level", current: 2 });
	});
	it("fractions are kept exact", () => {
		expect(parse("[Track:Trust 0.5/5]\n[Track:Trust +0.25]").progress[0]?.current).toBe(0.75);
	});
	it("an adjustment with no value to adjust is ignored", () => {
		expect(parse("[Clock:Ghost+1]").progress).toEqual([]);
	});
	it("absolute forms behave as before: set, inline update, legacy [E:], latest wins", () => {
		expect(parse("[Clock:A 1/6 ->2/6]").progress[0]).toMatchObject({ current: 2, max: 6 });
		expect(parse("[E:Doom 1/4]").progress[0]).toMatchObject({ type: "clock", name: "Doom", current: 1, max: 4 });
		expect(parse("[Clock:A 1/6]\n[Clock:A 4/6]").progress).toHaveLength(1);
		expect(parse("[Clock:A 1/6]\n[Clock:A 4/6]").progress[0]?.current).toBe(4);
	});
	it("reports clocks, then tracks, then timers; records the latest line", () => {
		const content = "[Timer:T 1]\n[Track:K 1/2]\n[Clock:C 1/2]\n[Clock:C+1]";
		const progress = parse(content).progress;
		expect(progress.map((p) => p.type)).toEqual(["clock", "track", "timer"]);
		expect(progress[0]?.line).toBe(3);
	});

	describe("with a library", () => {
		const TRACKERS = { "Library/trackers.md": "[Clock:Doom 0/6]\n[Track:Doom 0/10]\n[Timer:Torch 60]" };

		it("starts from the library value, so +1 advances it", async () => {
			await makeLibrary(TRACKERS);
			const clock = parse("[Clock:Doom+1]\n[Clock:Doom+1]", LIB).progress.find((p) => p.type === "clock");
			expect(clock).toMatchObject({ name: "Doom", current: 2, max: 6, fromLibrary: true });
		});
		it("a bare reference shows the library tracker", async () => {
			await makeLibrary(TRACKERS);
			expect(parse("[#Clock:Doom]", LIB).progress[0]).toMatchObject({ name: "Doom", current: 0, max: 6 });
		});
		it("keeps the library's max when a note sets only a value", async () => {
			await makeLibrary(TRACKERS);
			expect(parse("[Track:Doom 4]", LIB).progress[0]).toMatchObject({ current: 4, max: 10 });
		});
		it("an explicit absolute value overrides the library", async () => {
			await makeLibrary(TRACKERS);
			expect(parse("[Clock:Doom 3/8]", LIB).progress[0]).toMatchObject({ current: 3, max: 8 });
		});
		it("treats a clock and a track with the same name as different trackers", async () => {
			await makeLibrary(TRACKERS);
			const progress = parse("[Clock:Doom+1]\n[Track:Doom+3]", LIB).progress;
			expect(progress.find((p) => p.type === "clock")?.current).toBe(1);
			expect(progress.find((p) => p.type === "track")?.current).toBe(3);
		});
		it("is not applied without useLibrary", async () => {
			await makeLibrary(TRACKERS);
			expect(parse("[Clock:Doom+1]").progress).toEqual([]);
		});
	});
});

// ---------------------------------------------------------------------------
describe("LibraryIndex across element kinds", () => {
	it("indexes every kind from a library file", async () => {
		const { index } = await makeLibrary({
			"Library/all.md": [
				"[N:Ann|friendly]",
				"[L:Bay|busy]",
				"[PC:Cal|HP 9]",
				"[Thread:Dig|Open]",
				"[F:Eel|HP 1]",
				"[R:7|status:locked]",
				"[Clock:Fog 0/4]",
			].join("\n"),
		});
		expect(index.elementCount).toBe(7);
		for (const kind of ["npc", "location", "pc", "thread", "foe", "room", "progress"] as const) {
			expect(index.list(kind)).toHaveLength(1);
		}
		expect(index.getBase("progress", progressKey("clock", "Fog"))?.max).toBe(4);
		expect(index.getBase("room", "7")?.status).toEqual(["locked"]);
		expect(index.getBase("foe", "Eel 2")?.stats).toEqual(["HP 1"]);
	});

	it("reports a collision for any kind", async () => {
		const { index } = await makeLibrary({
			"Library/a.md": "[Thread:Dig|Open]",
			"Library/b.md": "[Thread:dig|Closed]",
		});
		expect(index.getBase("thread", "Dig")?.state).toBe("Open");
		expect(index.getCollisions()).toEqual([
			{ kind: "thread", name: "Dig", winner: "Library/a.md", ignored: ["Library/b.md"] },
		]);
	});
});
