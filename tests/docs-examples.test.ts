/**
 * Keeps the README honest: every example it shows (the quick start, the tag-rule table, the other
 * element types, the library example and the campaign example) is run through
 * the real parser. If behaviour changes, either this test or the README is
 * wrong, and one of them has to be fixed.
 */
jest.mock("obsidian", () => ({ EditorSuggest: class {}, PluginSettingTab: class {}, Setting: class {} }), { virtual: true });
import { createLonelogApi } from "../src/api";
import { CampaignIndex } from "../src/campaign/campaign-index";
import { LibraryIndex, type LibraryFile } from "../src/library/library-index";
import { setActiveLibrary, setCampaignResolver } from "../src/library/registry";
import { NotationParser } from "../src/utils/parser";
import { applyTagChanges } from "../src/utils/tag-rules";

const a = (before: string[], change: string) => applyTagChanges(before, [change]);
const p = (s: string, o = {}) => { NotationParser.clearCache(); return NotationParser.parse(s, o); };

describe("README quick start", () => {
	it("English", () => {
		const parsed = p([
			"## Session 1",
			"### S1 *Old mill, dusk*",
			"",
			"```lonelog",
			"@ Search the mill for the missing courier",
			"d: 2d6",
			"=> A bloodstained satchel. [Thread:Missing courier|Open]",
			"",
			"? Is anyone still here?",
			"-> Yes, but they are scared",
			"=> [N:Jonah|HP 8|wary] steps out. [Clock:Nightfall 1/4]",
			"",
			"@ Talk him down",
			"=> [N:Jonah|wary>friendly] saw riders heading north. [Clock:Nightfall+1]",
			"```",
		].join("\n"));
		expect(parsed.npcs.get("Jonah")?.tags).toEqual(["HP 8", "friendly"]);
		expect(parsed.threads.get("Missing courier")?.state).toBe("Open");
		expect(parsed.progress).toHaveLength(1);
		expect(parsed.progress[0]).toMatchObject({ name: "Nightfall", current: 2, max: 4 });
	});
	it("Spanish", () => {
		const parsed = p([
			"## Session 1",
			"### S1 *Viejo molino, anochecer*",
			"",
			"```lonelog",
			"@ Busco en el molino al mensajero desaparecido",
			"d: 2d6",
			"=> Una bolsa manchada de sangre. [Thread:Mensajero desaparecido|Open]",
			"",
			"? ¿Queda alguien aquí?",
			"-> Sí, pero tiene miedo",
			"=> [N:Jonah|HP 8|receloso] sale a la luz. [Clock:Noche 1/4]",
			"",
			"@ Intento calmarlo",
			"=> [N:Jonah|receloso>amistoso] vio jinetes hacia el norte. [Clock:Noche+1]",
			"```",
		].join("\n"));
		expect(parsed.npcs.get("Jonah")?.tags).toEqual(["HP 8", "amistoso"]);
		expect(parsed.threads.get("Mensajero desaparecido")?.state).toBe("Open");
		expect(parsed.progress).toHaveLength(1);
		expect(parsed.progress[0]).toMatchObject({ name: "Noche", current: 2, max: 4 });
	});
});

describe("README tag-rule table", () => {
	it.each([
		[["friendly"], "captured", ["friendly", "captured"]],
		[["friendly"], "+captured", ["friendly", "captured"]],
		[["friendly", "injured"], "-injured", ["friendly"]],
		[["friendly"], "friendly>hostile", ["hostile"]],
		[["friendly"], "friendly->hostile", ["hostile"]],
		[["friendly"], "friendly→hostile", ["hostile"]],
		[["status:alert"], "status:down", ["status:down"]],
		[["trait:friendly,curious"], "trait:+reckless", ["trait:friendly,curious,reckless"]],
		[["trait:friendly,curious"], "trait:-curious", ["trait:friendly"]],
		[["HP 8"], "HP 6", ["HP 6"]],
		[["HP 8"], "HP-2", ["HP 6"]],
		[["HP 8"], "HP+3", ["HP 11"]],
		[["HP 8"], "hp +2", ["HP 10"]],
		[["charges 2/5"], "charges-1", ["charges 1/5"]],
		[["×12"], "×4", ["×4"]],
		[["×12"], "×-1", ["×11"]],
		[["×12"], "×+2", ["×14"]],
		[["stat: HP 8, Stress 2"], "HP-2", ["stat: HP 6, Stress 2"]],
		[["Gold 5"], "T-800", ["Gold 5", "T-800"]],
		[[], "-tag", []],
		[[], "+tag", ["tag"]],
	] as Array<[string[], string, string[]]>)("%j + %s", (before, change, after) => expect(a(before, change)).toEqual(after));
});

describe("README other element types", () => {
	it("thread", () => {
		expect(p("[Thread:Escape|Open]\n[Thread:Escape|Open>Closed]").threads.get("Escape")?.state).toBe("Closed");
		expect(p("[Thread:Escape|Closed]\n[#Thread:Escape]\n[Thread:Escape]").threads.get("Escape")?.state).toBe("Closed");
	});
	it("room", () => {
		const r = p("[R:4|status:active|storage room, dusty shelves|exits:S R2, E R5]\n[R:4|status:+looted]\n[R:4|exits:+N R3]").rooms.get("4");
		expect(r).toMatchObject({ status: ["active", "looted"], description: "storage room, dusty shelves", exits: ["S R2", "E R5", "N R3"] });
		expect(p("[R:4|status:active|a]\n[R:4|status:-active]").rooms.get("4")?.status).toEqual([]);
		expect(p("[R:1|cleared|library]").rooms.get("1")).toMatchObject({ status: ["cleared"], description: "library" });
	});
	it("trackers", () => {
		expect(p("[Clock:Suspicion 2/6]\n[Clock:Suspicion+1]").progress[0]).toMatchObject({ current: 3, max: 6 });
		expect(p("[Track:Escape 1/10]\n[Track:Escape +2]").progress[0]?.current).toBe(3);
		expect(p("[Timer:Dawn 5]\n[Timer:Dawn-1]").progress[0]?.current).toBe(4);
		expect(p("[Clock:A 1/6 ->2/6]").progress[0]?.current).toBe(2);
		expect(p("[E:Doom 1/4]").progress[0]).toMatchObject({ type: "clock", name: "Doom" });
		expect(p("[Clock:Ghost+1]").progress).toEqual([]);
	});
	it("inventory", () => {
		expect(p("[Inv:Torch|×4]\n[Inv:Torch|×-1]").inventory.get("Torch")?.quantity).toBe("×3");
		expect(p("[Inv:Torch|×4]\n[Inv:Torch|×3>1]").inventory.get("Torch")?.quantity).toBe("×1");
		expect(p("[Inv:Torch|3]\n[Inv:Torch-1]").inventory.get("Torch")?.quantity).toBe("2");
		expect(p("[Inv:Short Sword|×1|rusty]\n[Inv:Short Sword|rusty>repaired]").inventory.get("Short Sword")?.properties).toEqual(["repaired"]);
		expect(p("[Inv:Spare Torches|×6|where:base camp]\n[Inv:Spare Torches|where:cave mouth]").inventory.get("Spare Torches")?.properties).toEqual(["where:cave mouth"]);
		expect(p("[Inv:Wand|×1|charges 2/5]\n[Inv:Wand|charges-1]").inventory.get("Wand")?.properties).toEqual(["charges 1/5"]);
		expect(p("[Inv:Skeleton Key|unique]").inventory.get("Skeleton Key")?.quantity).toBe("unique");
		expect(p("[Inv:Torch|×2|lit]\n[Inv:Torch|wet]").inventory.get("Torch")?.properties).toEqual(["lit", "wet"]);
	});
	it("wealth", () => {
		const w = p("[Wealth:Kael|Gold 45|Silver 12]\n[Wealth:Kael|Gold+15]\n[Wealth:Kael|Gold-8]");
		expect(Object.fromEntries(w.wealthByOwner.get("Kael")?.currencies ?? [])).toEqual({ Gold: "52", Silver: "12" });
		expect(p("[Wealth:Kael|Gold 45→52]").wealth.get("Gold")).toBe("52");
		expect([...p("[Wealth:Gold 45]\n[Wealth:Kael|Gold+7]").wealthByOwner.keys()]).toEqual(["Kael"]);
		expect(p("[Wealth:Gold 45]").wealth.get("Gold")).toBe("45");
	});
	it("foe", () => {
		expect(p("[COMBAT]\n[F:Skeletons|×3|HP 3 each|pos:Close]\n[F:Skeletons|×2]\n[/COMBAT]").combat[0]?.combatants.get("Skeletons")?.stats).toEqual(["×2", "HP 3 each", "pos:Close"]);
	});
});

class Vault {
	constructor(public files: Record<string, string>) {}
	getMarkdownFiles(): LibraryFile[] { return Object.keys(this.files).map((path) => ({ path, extension: "md" })); }
	async cachedRead(f: LibraryFile) { return this.files[f.path] ?? ""; }
}

describe("README library example", () => {
	const LIBNOTE = [
		"tbl: Forest Encounter (d6)", "  1-3: Wolves", "  4-5: Bandits", "  6: A talking owl", "",
		"[N:Jonah|HP 10|friendly|blacksmith]", "[F:Goblin|HP 7|AC 12]", "[Thread:Find the heir|Active]",
		"[Clock:Doom 0/6]", "[Inv:Healing Potion|×2|magical]", "[Wealth:Kael|Gold 45]",
	].join("\n");
	afterEach(() => { setActiveLibrary(null); setCampaignResolver(null); });

	it("results listed in the README", async () => {
		const idx = new LibraryIndex(new Vault({ "Library/a.md": LIBNOTE }), "Library");
		await idx.rebuild(); setActiveLibrary(idx);
		const L = { useLibrary: true };
		expect(idx.getTables().get("forest encounter")?.entries).toHaveLength(3);
		expect(p("[N:Jonah]", L).npcs.get("Jonah")?.tags).toEqual(["HP 10", "friendly", "blacksmith"]);
		expect(p("[N:Jonah|dead]", L).npcs.get("Jonah")?.tags).toEqual(["HP 10", "friendly", "blacksmith", "dead"]);
		expect(p("[N:Jonah|-friendly]", L).npcs.get("Jonah")?.tags).toEqual(["HP 10", "blacksmith"]);
		expect(p("[N:Jonah|hp +2]", L).npcs.get("Jonah")?.tags).toEqual(["HP 12", "friendly", "blacksmith"]);
		expect(p("[N:Jonah|hp -3]", L).npcs.get("Jonah")?.tags).toEqual(["HP 7", "friendly", "blacksmith"]);
		expect(p("[Clock:Doom+1]", L).progress[0]).toMatchObject({ current: 1, max: 6 });
		expect(p("[Inv:Healing Potion|×-1]", L).inventory.get("Healing Potion")).toMatchObject({ quantity: "×1", properties: ["magical"] });
		expect(p("[Wealth:Kael|Gold-8]", L).wealth.get("Gold")).toBe("37");
		expect(p("[COMBAT]\n[F:Goblin 2|HP-3]\n[/COMBAT]", L).combat[0]?.combatants.get("Goblin 2")?.stats).toEqual(["HP 4", "AC 12"]);
		expect(p("[Thread:Find the heir]", L).threads.get("Find the heir")?.state).toBe("Active");
		expect(p("[COMBAT]\n[F:Thug A]\n[/COMBAT]", L).combat[0]?.combatants.get("Thug A")?.stats).toEqual([]);
	});
});

describe("README campaign example", () => {
	afterEach(() => { setActiveLibrary(null); setCampaignResolver(null); });
	it("three sessions", async () => {
		const vault = new Vault({
			"Campaigns/Karn/Overview.md": "Setting notes, no tags.",
			"Campaigns/Karn/Session 01.md": "[N:Jonah|HP 10|friendly]\n[Inv:Torch|×4]\n[Clock:Dread 1/4]",
			"Campaigns/Karn/Session 02.md": "[N:Jonah|hp -3|-friendly]\n[Inv:Torch|×-1]\n[Clock:Dread+1]",
			"Campaigns/Vale/Session 01.md": "[N:Jonah|hostile]",
		});
		const c = new CampaignIndex(vault, "Campaigns/*");
		await c.rebuild(); setCampaignResolver((x) => c.layerFor(x));
		expect(c.getCampaigns().map((x) => x.name)).toEqual(["Karn", "Vale"]);
		expect(c.getCampaign("Campaigns/Karn/Session 01.md")?.sessions.map((s) => s.name)).toEqual(["Session 01", "Session 02"]);
		const s3 = p("[N:Jonah]\n[Inv:Torch|×-1]\n[Clock:Dread+1]", { useLibrary: true, sourcePath: "Campaigns/Karn/Session 03.md" });
		expect(s3.npcs.get("Jonah")?.tags).toEqual(["HP 7"]);
		expect(s3.inventory.get("Torch")?.quantity).toBe("×2");
		expect(s3.progress[0]).toMatchObject({ current: 3, max: 4 });
	});
});

describe("API docs: what the API reads", () => {
	afterEach(() => setActiveLibrary(null));

	it("applies the tag rules within the text, but never the library", async () => {
		const api = createLonelogApi({
			app: { vault: { read: jest.fn(), process: jest.fn() }, metadataCache: { getFileCache: jest.fn() } } as never,
			settings: { enableResourceAddon: true } as never,
			activateView: jest.fn().mockResolvedValue(undefined),
			showViewSelectorMenu: jest.fn(),
		}).api;
		const idx = new LibraryIndex(
			{ getMarkdownFiles: () => [{ path: "Library/a.md", extension: "md" }], cachedRead: async () => "[N:Jonah|friendly]\n[Thread:Dig|Active]" },
			"Library"
		);
		await idx.rebuild();
		setActiveLibrary(idx);

		type Parsed = { npcs: Map<string, { tags: string[]; fromLibrary?: boolean }>; threads: Map<string, { state: string }> };
		const within = api.parse.content("[N:Jonah|HP 8]\n[N:Jonah|hp -2]") as Parsed;
		expect(within.npcs.get("Jonah")?.tags).toEqual(["HP 6"]);

		const bare = api.parse.content("[N:Jonah]\n[Thread:Dig]") as Parsed;
		expect(bare.npcs.get("Jonah")?.tags).toEqual([]);
		expect(bare.npcs.get("Jonah")?.fromLibrary).toBeUndefined();
		expect(bare.threads.get("Dig")?.state).toBe("Open");

		expect((api.parse.content("[Thread:Escape|Open>Closed]") as Parsed).threads.get("Escape")?.state).toBe("Closed");
	});
});
