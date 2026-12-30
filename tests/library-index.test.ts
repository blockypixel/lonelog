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
	isInLibraryFolder,
	parseLibraryFolders,
	setActiveLibrary,
	withLibraryTables,
	type LibraryFile,
} from "../src/library/library-index";
import { TableResolver } from "../src/utils/table-resolver";
import { RollManager } from "../src/utils/roll-manager";
import { DEFAULT_SETTINGS } from "../src/settings";

const FOREST = [
	"tbl: Forest Encounter (d6)",
	"  1-3: Wolves",
	"  4-5: Bandits",
	"  6: A talking owl",
].join("\n");

const WEATHER = ["tbl: Weather (d4)", "  1: Rain", "  2: Fog", "  3: Sun", "  4: Storm"].join("\n");

class FakeVault {
	files = new Map<string, string>();
	reads = 0;
	set(path: string, content: string): LibraryFile {
		this.files.set(path, content);
		return { path, extension: "md" };
	}
	getMarkdownFiles(): LibraryFile[] {
		return Array.from(this.files.keys()).map((path) => ({ path, extension: "md" }));
	}
	async cachedRead(file: LibraryFile): Promise<string> {
		this.reads++;
		const content = this.files.get(file.path);
		if (content === undefined) throw new Error("ENOENT " + file.path);
		return content;
	}
}

afterEach(() => setActiveLibrary(null));

describe("parseLibraryFolders", () => {
	it("splits on newlines and commas, trims and strips slashes", () => {
		expect(parseLibraryFolders(" Lonelog/Library/ \n/Tables,  Extra ")).toEqual([
			"Lonelog/Library",
			"Tables",
			"Extra",
		]);
	});
	it("drops empties and duplicates", () => {
		expect(parseLibraryFolders("A\n\nA\n,,")).toEqual(["A"]);
		expect(parseLibraryFolders("")).toEqual([]);
	});
});

describe("isInLibraryFolder", () => {
	it("matches files under a folder, including nested", () => {
		expect(isInLibraryFolder("Library/a.md", ["Library"])).toBe(true);
		expect(isInLibraryFolder("Library/sub/a.md", ["Library"])).toBe(true);
	});
	it("does not match sibling folders sharing a prefix", () => {
		expect(isInLibraryFolder("Library2/a.md", ["Library"])).toBe(false);
		expect(isInLibraryFolder("Library.md", ["Library"])).toBe(false);
	});
	it("ignores non-markdown files and an empty folder list", () => {
		expect(isInLibraryFolder("Library/a.png", ["Library"])).toBe(false);
		expect(isInLibraryFolder("Library/a.md", [])).toBe(false);
	});
});

describe("LibraryIndex", () => {
	it("loads tables only from library folders and tags their source", async () => {
		const vault = new FakeVault();
		vault.set("Library/forest.md", FOREST);
		vault.set("Campaign/session1.md", WEATHER);
		const index = new LibraryIndex(vault, "Library");
		await index.rebuild();

		expect(Array.from(index.getTables().keys())).toEqual(["forest encounter"]);
		expect(index.getTables().get("forest encounter")?.source).toBe("Library/forest.md");
		expect(index.fileCount).toBe(1);
	});

	it("picks a deterministic winner for duplicate names and reports collisions", async () => {
		const vault = new FakeVault();
		vault.set("Library/b.md", "tbl: Weather (d2)\n  1: B-one\n  2: B-two");
		vault.set("Library/a.md", WEATHER);
		const index = new LibraryIndex(vault, "Library");
		await index.rebuild();

		expect(index.getTables().get("weather")?.source).toBe("Library/a.md");
		expect(index.getCollisions()).toEqual([
			{ kind: "table", name: "weather", winner: "Library/a.md", ignored: ["Library/b.md"] },
		]);
	});

	it("refreshes a file on upsert and drops it when it leaves the library", async () => {
		const vault = new FakeVault();
		const file = vault.set("Library/w.md", WEATHER);
		const index = new LibraryIndex(vault, "Library");
		await index.rebuild();
		expect(index.getTables().get("weather")?.entries).toHaveLength(4);

		vault.set("Library/w.md", "tbl: Weather (d2)\n  1: Rain\n  2: Sun");
		await index.upsert(file);
		expect(index.getTables().get("weather")?.entries).toHaveLength(2);

		// Moved to a non-library folder
		vault.files.delete("Library/w.md");
		const moved = vault.set("Elsewhere/w.md", WEATHER);
		await index.rename("Library/w.md", moved);
		expect(index.getTables().size).toBe(0);
	});

	it("drops a table when its definition is removed from the file", async () => {
		const vault = new FakeVault();
		const file = vault.set("Library/w.md", WEATHER);
		const index = new LibraryIndex(vault, "Library");
		await index.rebuild();
		vault.set("Library/w.md", "just prose now");
		await index.upsert(file);
		expect(index.getTables().size).toBe(0);
		expect(index.fileCount).toBe(0);
	});

	it("handles remove and rename into the library", async () => {
		const vault = new FakeVault();
		const file = vault.set("Library/w.md", WEATHER);
		const index = new LibraryIndex(vault, "Library");
		await index.rebuild();
		index.remove("Library/w.md");
		expect(index.getTables().size).toBe(0);

		vault.files.delete("Library/w.md");
		const incoming = vault.set("Library/renamed.md", WEATHER);
		await index.rename("Library/w.md", incoming);
		expect(index.getTables().get("weather")?.source).toBe("Library/renamed.md");
		expect(file.path).toBe("Library/w.md");
	});

	it("setFolders reports changes and a rebuild applies them", async () => {
		const vault = new FakeVault();
		vault.set("A/x.md", WEATHER);
		vault.set("B/y.md", FOREST);
		const index = new LibraryIndex(vault, "A");
		await index.rebuild();
		expect(Array.from(index.getTables().keys())).toEqual(["weather"]);

		expect(index.setFolders("A")).toBe(false);
		expect(index.setFolders("B")).toBe(true);
		await index.rebuild();
		expect(Array.from(index.getTables().keys())).toEqual(["forest encounter"]);
	});

	it("ignores a stale rebuild that finishes after a newer one", async () => {
		const vault = new FakeVault();
		vault.set("A/x.md", WEATHER);
		vault.set("B/y.md", FOREST);
		const index = new LibraryIndex(vault, "A");

		// Hold the first rebuild's read open so the second can overtake it.
		let release!: () => void;
		const gate = new Promise<void>((resolve) => (release = resolve));
		const realRead = vault.cachedRead.bind(vault);
		vault.cachedRead = async (file) => {
			if (file.path === "A/x.md") await gate;
			return realRead(file);
		};

		const first = index.rebuild();
		index.setFolders("B");
		const second = index.rebuild();
		await second;
		release();
		await first;

		expect(Array.from(index.getTables().keys())).toEqual(["forest encounter"]);
	});

	it("survives an unreadable file", async () => {
		const vault = new FakeVault();
		vault.set("Library/ok.md", WEATHER);
		vault.set("Library/bad.md", "x");
		const realRead = vault.cachedRead.bind(vault);
		vault.cachedRead = async (file) => {
			if (file.path === "Library/bad.md") throw new Error("boom");
			return realRead(file);
		};
		const spy = jest.spyOn(console, "error").mockImplementation(() => undefined);
		const index = new LibraryIndex(vault, "Library");
		await index.rebuild();
		spy.mockRestore();
		expect(Array.from(index.getTables().keys())).toEqual(["weather"]);
	});
});

describe("withLibraryTables", () => {
	it("returns the local map untouched when no library is active or it is empty", async () => {
		const local = TableResolver.parseTables(WEATHER);
		expect(withLibraryTables(local)).toBe(local);

		const index = new LibraryIndex(new FakeVault(), "Library");
		await index.rebuild();
		setActiveLibrary(index);
		expect(withLibraryTables(local)).toBe(local);
	});

	it("adds library tables and lets the note's own table win", async () => {
		const vault = new FakeVault();
		vault.set("Library/f.md", FOREST + "\n" + WEATHER);
		const index = new LibraryIndex(vault, "Library");
		await index.rebuild();
		setActiveLibrary(index);

		const local = TableResolver.parseTables("tbl: Weather (d2)\n  1: Local-A\n  2: Local-B");
		const merged = withLibraryTables(local);

		expect(merged.get("forest encounter")).toBeDefined();
		expect(merged.get("weather")?.entries[0]?.text).toBe("Local-A");
		// Inputs are not mutated.
		expect(local.has("forest encounter")).toBe(false);
		expect(index.getTables().get("weather")?.entries).toHaveLength(4);
	});
});

describe("library purses", () => {
	it("announces a change that only touches the amounts", async () => {
		const vault = new FakeVault();
		vault.set("Library/party.md", "[Wealth:Jonah|Gold 10]");
		const onChange = jest.fn();
		const index = new LibraryIndex(vault, "Library", onChange);
		await index.rebuild();
		const before = index.version;

		vault.set("Library/party.md", "[Wealth:Jonah|Gold 99]");
		await index.rebuild();

		expect(index.version).toBeGreaterThan(before);
		expect(onChange).toHaveBeenCalledTimes(2);
	});
});

describe("rolling a library table from another note", () => {
	it("resolves tbl: against the library", async () => {
		const vault = new FakeVault();
		vault.set("Library/forest.md", FOREST);
		const index = new LibraryIndex(vault, "Library");
		await index.rebuild();
		setActiveLibrary(index);

		const noteWithNoTables = "## Session 1\n@ Enter the woods\ntbl: Forest Encounter d6";
		const tables = withLibraryTables(TableResolver.parseTables(noteWithNoTables));
		const out = RollManager.processLine(
			"tbl: Forest Encounter d6",
			DEFAULT_SETTINGS,
			tables
		);

		expect(out).toMatch(/Wolves|Bandits|A talking owl/);
	});

	it("does not resolve it without the library", () => {
		const tables = TableResolver.parseTables("## Session 1\ntbl: Forest Encounter d6");
		const out = RollManager.processLine("tbl: Forest Encounter d6", DEFAULT_SETTINGS, tables);
		expect(out).not.toMatch(/Wolves|Bandits|A talking owl/);
	});
});
