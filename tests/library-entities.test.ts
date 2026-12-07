jest.mock(
	"obsidian",
	() => ({
		EditorSuggest: class {},
		PluginSettingTab: class {},
		Setting: class {},
	}),
	{ virtual: true }
);

import { LibraryIndex, setActiveLibrary, type LibraryFile } from "../src/library/library-index";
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
		const content = this.files.get(file.path);
		if (content === undefined) throw new Error("ENOENT " + file.path);
		return content;
	}
}

const LIB: ParserOptions = { useLibrary: true };

async function makeLibrary(files: Record<string, string>, onChange?: () => void) {
	const vault = new FakeVault();
	for (const [path, content] of Object.entries(files)) vault.set(path, content);
	const index = new LibraryIndex(vault, "Library", onChange);
	await index.rebuild();
	setActiveLibrary(index);
	return { vault, index };
}

beforeEach(() => NotationParser.clearCache());
afterEach(() => setActiveLibrary(null));

describe("library entities seed the note's entity tags", () => {
	const BASE = {
		"Library/cast.md": "[N:Jonah|friendly|blacksmith]\n[N:Mara|HP:10|mood:calm]",
	};

	it("a bare reference starts from the library's tags", async () => {
		await makeLibrary(BASE);
		const npc = NotationParser.parse("[N:Jonah]", LIB).npcs.get("Jonah");
		expect(npc?.tags).toEqual(["friendly", "blacksmith"]);
		expect(npc?.fromLibrary).toBe(true);
	});

	it("Jonah|dead adds dead and keeps what the library had", async () => {
		await makeLibrary(BASE);
		const npc = NotationParser.parse("[N:Jonah|dead]", LIB).npcs.get("Jonah");
		expect(npc?.tags).toEqual(["friendly", "blacksmith", "dead"]);
	});

	it("Jonah|friendly is a no-op when the library already has it", async () => {
		await makeLibrary(BASE);
		const npc = NotationParser.parse("[N:Jonah|friendly]", LIB).npcs.get("Jonah");
		expect(npc?.tags).toEqual(["friendly", "blacksmith"]);
	});

	it("Jonah|-friendly removes friendly from the library's tags", async () => {
		await makeLibrary(BASE);
		const npc = NotationParser.parse("[N:Jonah|-friendly]", LIB).npcs.get("Jonah");
		expect(npc?.tags).toEqual(["blacksmith"]);
	});

	it("key:value tags replace the library's value", async () => {
		await makeLibrary(BASE);
		const npc = NotationParser.parse("[N:Mara|HP:3]", LIB).npcs.get("Mara");
		expect(npc?.tags).toEqual(["HP:3", "mood:calm"]);
	});

	it("supports +tag and a->b changes", async () => {
		await makeLibrary(BASE);
		const npc = NotationParser.parse("[N:Jonah|+wounded|friendly->hostile]", LIB).npcs.get("Jonah");
		expect(npc?.tags).toEqual(["hostile", "blacksmith", "wounded"]);
	});

	it("later mentions keep applying changes in document order", async () => {
		await makeLibrary(BASE);
		const content = "[N:Jonah]\n@ later\n[N:Jonah|-friendly]\n[N:Jonah|dead]";
		const npc = NotationParser.parse(content, LIB).npcs.get("Jonah");
		expect(npc?.tags).toEqual(["blacksmith", "dead"]);
		expect(npc?.mentions).toEqual([0, 2, 3]);
	});

	it("matches names case-insensitively but keeps the note's spelling", async () => {
		await makeLibrary(BASE);
		const npcs = NotationParser.parse("[N:jonah]", LIB).npcs;
		expect(npcs.get("jonah")?.tags).toEqual(["friendly", "blacksmith"]);
		expect(npcs.has("Jonah")).toBe(false);
	});

	it("does not touch entities the library does not define", async () => {
		await makeLibrary(BASE);
		const npc = NotationParser.parse("[N:Stranger|-odd|tall]", LIB).npcs.get("Stranger");
		// Nothing to remove on a first mention, so only "tall" remains.
		expect(npc?.tags).toEqual(["tall"]);
		expect(npc?.fromLibrary).toBeUndefined();
	});

	it("keeps entity kinds separate", async () => {
		await makeLibrary(BASE);
		const parsed = NotationParser.parse("[L:Jonah]\n[PC:Jonah]", LIB);
		expect(parsed.locations.get("Jonah")?.tags).toEqual([]);
		expect(parsed.pcs.get("Jonah")?.tags).toEqual([]);
	});

	it("seeds locations and PCs too", async () => {
		await makeLibrary({
			"Library/world.md": "[L:Harbor|busy|foggy]\n[PC:Kael|HP:12]",
		});
		const parsed = NotationParser.parse("[L:Harbor|-foggy]\n[PC:Kael|HP:9]", LIB);
		expect(parsed.locations.get("Harbor")?.tags).toEqual(["busy"]);
		expect(parsed.pcs.get("Kael")?.tags).toEqual(["HP:9"]);
	});

	it("applies archive tags that come from the library", async () => {
		await makeLibrary({ "Library/cast.md": "[N:Old Tom|retired]" });
		const options: ParserOptions = { useLibrary: true, enableNpcArchiving: true };
		expect(NotationParser.parse("[N:Old Tom]", options).npcs.get("Old Tom")?.archived).toBe(true);
	});

	it("a note can revive a library entity that the library marks dead", async () => {
		await makeLibrary({ "Library/cast.md": "[N:Jonah|dead]" });
		const options: ParserOptions = { useLibrary: true, enableNpcArchiving: true };
		const npc = NotationParser.parse("[N:Jonah|-dead|alive]", options).npcs.get("Jonah");
		expect(npc?.tags).toEqual(["alive"]);
		expect(npc?.archived).toBeUndefined();
	});

	it("ignores reference-only [#N:] tags, as before", async () => {
		await makeLibrary(BASE);
		expect(NotationParser.parse("[#N:Jonah]", LIB).npcs.size).toBe(0);
	});
});

describe("content-only parsing is unaffected", () => {
	it("does not seed unless useLibrary is set (public API behaviour)", async () => {
		await makeLibrary({ "Library/cast.md": "[N:Jonah|friendly]" });
		expect(NotationParser.parse("[N:Jonah]").npcs.get("Jonah")?.tags).toEqual([]);
		expect(NotationParser.parse("[N:Jonah]", {}).npcs.get("Jonah")?.fromLibrary).toBeUndefined();
	});

	it("does not seed when no library is active", () => {
		expect(NotationParser.parse("[N:Jonah]", LIB).npcs.get("Jonah")?.tags).toEqual([]);
	});

	it("does not reuse a seeded parse for an unseeded call on the same content", async () => {
		await makeLibrary({ "Library/cast.md": "[N:Jonah|friendly]" });
		const seeded = NotationParser.parse("[N:Jonah]", LIB);
		const plain = NotationParser.parse("[N:Jonah]");
		expect(seeded.npcs.get("Jonah")?.tags).toEqual(["friendly"]);
		expect(plain.npcs.get("Jonah")?.tags).toEqual([]);
	});
});

describe("LibraryIndex entities", () => {
	it("a library file's definition is its own merged state, never seeded by the library", async () => {
		const { index } = await makeLibrary({
			"Library/a.md": "[N:Jonah|friendly]\n[N:Jonah|-friendly|dead]",
		});
		expect(index.getBase("npc", "Jonah")?.tags).toEqual(["dead"]);
	});

	it("looks up case-insensitively and returns undefined for unknown entities", async () => {
		const { index } = await makeLibrary({ "Library/a.md": "[N:Jonah|friendly]" });
		expect(index.getBase("npc", "  JONAH ")?.tags).toEqual(["friendly"]);
		expect(index.getBase("npc", "Nobody")).toBeUndefined();
		expect(index.getBase("location", "Jonah")).toBeUndefined();
	});

	it("lists entities by type, sorted by name, with their source", async () => {
		const { index } = await makeLibrary({
			"Library/a.md": "[N:Zed|x]\n[N:Amy|y]\n[L:Harbor]",
		});
		expect(index.list("npc").map((e) => e.name)).toEqual(["Amy", "Zed"]);
		expect(index.list("npc")[0]?.source).toBe("Library/a.md");
		expect(index.list("location").map((e) => e.name)).toEqual(["Harbor"]);
		expect(index.list("pc")).toEqual([]);
		expect(index.elementCount).toBe(3);
	});

	it("reports duplicate entities with the alphabetical winner", async () => {
		const { index } = await makeLibrary({
			"Library/b.md": "[N:Jonah|from-b]",
			"Library/a.md": "[N:Jonah|from-a]",
		});
		expect(index.getBase("npc", "Jonah")?.tags).toEqual(["from-a"]);
		expect(index.getCollisions()).toEqual([
			{ kind: "npc", name: "Jonah", winner: "Library/a.md", ignored: ["Library/b.md"] },
		]);
	});

	it("counts files that only define entities", async () => {
		const { index } = await makeLibrary({ "Library/a.md": "[N:Jonah]" });
		expect(index.fileCount).toBe(1);
		expect(index.getTables().size).toBe(0);
	});

	it("picks up edits, and the parser cache follows without a manual clear", async () => {
		const { vault, index } = await makeLibrary({ "Library/a.md": "[N:Jonah|friendly]" });
		expect(NotationParser.parse("[N:Jonah]", LIB).npcs.get("Jonah")?.tags).toEqual(["friendly"]);

		const file = vault.set("Library/a.md", "[N:Jonah|grumpy]");
		await index.upsert(file);
		expect(NotationParser.parse("[N:Jonah]", LIB).npcs.get("Jonah")?.tags).toEqual(["grumpy"]);

		vault.files.delete("Library/a.md");
		index.remove("Library/a.md");
		expect(NotationParser.parse("[N:Jonah]", LIB).npcs.get("Jonah")?.tags).toEqual([]);
	});

	it("calls onChange for real changes only, not for no-op re-saves", async () => {
		const onChange = jest.fn();
		const { vault, index } = await makeLibrary({ "Library/a.md": "[N:Jonah|friendly]" }, onChange);
		expect(onChange).toHaveBeenCalledTimes(1);

		await index.upsert({ path: "Library/a.md", extension: "md" });
		expect(onChange).toHaveBeenCalledTimes(1);

		vault.set("Library/a.md", "[N:Jonah|grumpy]");
		await index.upsert({ path: "Library/a.md", extension: "md" });
		expect(onChange).toHaveBeenCalledTimes(2);

		index.remove("Library/a.md");
		expect(onChange).toHaveBeenCalledTimes(3);
	});

	it("bumps version only when contents change", async () => {
		const { vault, index } = await makeLibrary({ "Library/a.md": "[N:Jonah|friendly]" });
		const before = index.version;
		await index.upsert({ path: "Library/a.md", extension: "md" });
		expect(index.version).toBe(before);
		vault.set("Library/a.md", "[N:Jonah|friendly]\n[N:Mara]");
		await index.upsert({ path: "Library/a.md", extension: "md" });
		expect(index.version).toBe(before + 1);
	});
});
