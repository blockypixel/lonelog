jest.mock(
	"obsidian",
	() => ({ EditorSuggest: class {}, PluginSettingTab: class {}, Setting: class {} }),
	{ virtual: true }
);

import { createLonelogApi } from "../src/api";
import { LibraryIndex, setActiveLibrary, type LibraryFile } from "../src/library/library-index";
import { NotationParser, type ParserOptions } from "../src/utils/parser";

const parse = (content: string, options?: ParserOptions) => NotationParser.parse(content, options);
const purse = (content: string, owner: string, options?: ParserOptions) =>
	Object.fromEntries(parse(content, options).wealthByOwner.get(owner)?.currencies ?? []);

beforeEach(() => NotationParser.clearCache());
afterEach(() => setActiveLibrary(null));

describe("wealth is kept per owner (spec: the name is the owner)", () => {
	it("reads a multi-currency purse", () => {
		expect(purse("[Wealth:Kael|Gold 45|Silver 12|Copper 30]", "Kael")).toEqual({ Gold: "45", Silver: "12", Copper: "30" });
	});
	it("follows the spec's own sequence: 45, +15, -8 is 52", () => {
		const content = "[Wealth:Kael|Gold 45]\n=> Good price! [Wealth:Kael|Gold+15]\n=> [Wealth:Kael|Gold-8]";
		expect(purse(content, "Kael")).toEqual({ Gold: "52" });
	});
	it("`Gold 45→52`, `->` and `>` set the new value", () => {
		for (const arrow of ["→", "->", ">"]) {
			expect(purse(`[Wealth:Kael|Gold 45${arrow}52]`, "Kael")).toEqual({ Gold: "52" });
		}
	});
	it("two characters each keep their own purse (the old code let the second overwrite the first)", () => {
		const content = "[Wealth:Kael|Gold 45]\n[Wealth:Mira|Gold 10]";
		expect(purse(content, "Kael")).toEqual({ Gold: "45" });
		expect(purse(content, "Mira")).toEqual({ Gold: "10" });
	});
	it("a change to one owner never touches another's", () => {
		const content = "[Wealth:Kael|Gold 45]\n[Wealth:Mira|Gold 10]\n[Wealth:Kael|Gold-5]\n[Wealth:Mira|Gold+2]";
		expect(purse(content, "Kael")).toEqual({ Gold: "40" });
		expect(purse(content, "Mira")).toEqual({ Gold: "12" });
	});
	it("keeps exact decimal arithmetic", () => {
		expect(purse("[Wealth:Kael|Gold 10.5]\n[Wealth:Kael|Gold+0.25]", "Kael")).toEqual({ Gold: "10.75" });
		expect(purse("[Wealth:Kael|Gold 0.1]\n[Wealth:Kael|Gold+0.2]", "Kael")).toEqual({ Gold: "0.3" });
	});
	it("owner names may contain spaces", () => {
		expect(purse("[Wealth:Party Fund|Gold 150]", "Party Fund")).toEqual({ Gold: "150" });
	});
	it("a bare or reference tag does not create an empty purse", () => {
		expect(parse("[#Wealth:Kael]\n[Wealth:Mira]").wealthByOwner.size).toBe(0);
	});
});

describe("the combined `wealth` total", () => {
	it("is exactly the purse when there is one owner", () => {
		const w = parse("[Wealth:Kael|Gold 45|Silver 12]\n[Wealth:Kael|Gold+15]").wealth;
		expect(Object.fromEntries(w)).toEqual({ Gold: "60", Silver: "12" });
	});
	it("adds the owners up per currency", () => {
		const w = parse("[Wealth:Kael|Gold 45]\n[Wealth:Mira|Gold 10|Silver 3]").wealth;
		expect(Object.fromEntries(w)).toEqual({ Gold: "55", Silver: "3" });
	});
	it("adds decimals exactly", () => {
		expect(parse("[Wealth:A|Gold 0.1]\n[Wealth:B|Gold 0.2]").wealth.get("Gold")).toBe("0.3");
	});
});

describe("the older owner-less form", () => {
	it("still works, as one purse with owner \"\"", () => {
		const p = parse("[Wealth:Gold 12|Silver 4]\n[Wealth:Gold+3]");
		expect(Object.fromEntries(p.wealth)).toEqual({ Gold: "15", Silver: "4" });
		expect([...p.wealthByOwner.keys()]).toEqual([""]);
	});
	it("in a log with exactly one named owner, belongs to that owner", () => {
		const p = parse("[Wealth:Gold 45]\n[Wealth:Kael|Gold+7]");
		expect([...p.wealthByOwner.keys()]).toEqual(["Kael"]);
		expect(purse("[Wealth:Gold 45]\n[Wealth:Kael|Gold+7]", "Kael")).toEqual({ Gold: "52" });
		expect(p.wealth.get("Gold")).toBe("52");
	});
	it("with two named owners, stays a purse of its own", () => {
		const p = parse("[Wealth:Gold 5]\n[Wealth:Kael|Gold 10]\n[Wealth:Mira|Gold 20]");
		expect([...p.wealthByOwner.keys()].sort()).toEqual(["", "Kael", "Mira"]);
		expect(p.wealth.get("Gold")).toBe("35");
	});
	it("an owner name that reads like a currency entry is taken as a currency (known limit)", () => {
		// "Ship 2" looks like the currency "Ship" with amount 2, so this is read the older way.
		expect([...parse("[Wealth:Ship 2|Gold 5]").wealthByOwner.keys()]).toEqual([""]);
	});
});

describe("wealth from the shared library", () => {
	class FakeVault {
		constructor(private files: Record<string, string>) {}
		getMarkdownFiles(): LibraryFile[] {
			return Object.keys(this.files).map((path) => ({ path, extension: "md" }));
		}
		async cachedRead(file: LibraryFile): Promise<string> {
			return this.files[file.path] ?? "";
		}
	}
	const useLibrary = async (files: Record<string, string>) => {
		const index = new LibraryIndex(new FakeVault(files), "Library");
		await index.rebuild();
		setActiveLibrary(index);
		return index;
	};
	const LIB: ParserOptions = { useLibrary: true };

	it("a note starts from the owner's library purse and applies its changes", async () => {
		await useLibrary({ "Library/cast.md": "[Wealth:Kael|Gold 45|Silver 12]" });
		const p = parse("[Wealth:Kael|Gold+15]", LIB);
		expect(Object.fromEntries(p.wealthByOwner.get("Kael")?.currencies ?? [])).toEqual({ Gold: "60", Silver: "12" });
		expect(p.wealthByOwner.get("Kael")?.fromLibrary).toBe(true);
	});
	it("a bare reference shows the library purse", async () => {
		await useLibrary({ "Library/cast.md": "[Wealth:Kael|Gold 45]" });
		expect(purse("[#Wealth:Kael]", "Kael", LIB)).toEqual({ Gold: "45" });
	});
	it("`Gold-8` adjusts the library's amount; an explicit total overrides it", async () => {
		await useLibrary({ "Library/cast.md": "[Wealth:Kael|Gold 45]" });
		expect(purse("[Wealth:Kael|Gold-8]", "Kael", LIB)).toEqual({ Gold: "37" });
		expect(purse("[Wealth:Kael|Gold 100]", "Kael", LIB)).toEqual({ Gold: "100" });
	});
	it("an owner-less purse is not a library element, and nothing applies without useLibrary", async () => {
		const index = await useLibrary({ "Library/cast.md": "[Wealth:Gold 45]\n[Wealth:Kael|Gold 9]" });
		expect(index.list("wealth").map((e) => e.name)).toEqual(["Kael"]);
		// Wealth adjusts from 0 when nothing is known, so without the library this is 1, not 10.
		expect(purse("[Wealth:Kael|Gold+1]", "Kael")).toEqual({ Gold: "1" });
		expect(purse("[Wealth:Kael|Gold+1]", "Kael", LIB)).toEqual({ Gold: "10" });
	});
});

describe("the public API keeps owners", () => {
	const makeApi = () =>
		createLonelogApi({
			app: { vault: { read: jest.fn(), process: jest.fn() }, metadataCache: { getFileCache: jest.fn() } } as never,
			settings: { enableResourceAddon: true } as never,
			activateView: jest.fn().mockResolvedValue(undefined),
			showViewSelectorMenu: jest.fn(),
		}).api;
	const TWO = "[Wealth:Kael|Gold 45]\n[Wealth:Mira|Gold 10]";

	it("lists wealth per owner, and still lists the combined total", () => {
		const api = makeApi();
		expect(api.resources.listWealthByOwner(TWO)).toEqual([
			{ owner: "Kael", currency: "Gold", amount: "45" },
			{ owner: "Mira", currency: "Gold", amount: "10" },
		]);
		expect(api.resources.listWealth(TWO)).toEqual([{ currency: "Gold", amount: "55" }]);
		expect(api.resources.parseContent(TWO).wealthByOwner.get("Mira")?.currencies.get("Gold")).toBe("10");
		expect(api.json.resources.content(TWO).wealthByOwner).toHaveLength(2);
	});

	it("serializes an owner when given, and the older form when not", () => {
		const api = makeApi();
		expect(api.resources.serialize.wealthTag({ owner: "Kael", currencies: { Gold: 45, Silver: 12 } })).toBe("[Wealth:Kael|Gold 45|Silver 12]");
		expect(api.resources.serialize.wealthTag({ currencies: { Gold: 45 } })).toBe("[Wealth:Gold 45]");
	});

	it("never drops an owner when rewriting a purse", () => {
		const api = makeApi();
		const r = api.resources.mutate.upsertWealthInContent("[Wealth:Kael|Gold 45]", { currency: "Silver", amount: 5 });
		expect(r.content).toBe("[Wealth:Kael|Gold 45|Silver 5]");
	});

	it("changes only the named owner's tag", () => {
		const api = makeApi();
		const r = api.resources.mutate.upsertWealthInContent(TWO, { owner: "Kael", currency: "Gold", amount: 52 });
		expect(r.content).toBe("[Wealth:Kael|Gold 52]\n[Wealth:Mira|Gold 10]");
		expect(r.updated).toBe(true);
	});

	it("with no owner given, changes the purse of the last wealth tag and nobody else's", () => {
		const api = makeApi();
		const r = api.resources.mutate.upsertWealthInContent(TWO, { currency: "Silver", amount: 3 });
		expect(r.content).toBe("[Wealth:Kael|Gold 45]\n[Wealth:Mira|Gold 10|Silver 3]");
	});

	it("adds a tag for an owner who has none yet", () => {
		const api = makeApi();
		const r = api.resources.mutate.upsertWealthInContent("[Wealth:Kael|Gold 45]", { owner: "Mira", currency: "Gold", amount: 10 });
		expect(r.inserted).toBe(true);
		expect(r.content).toContain("[Wealth:Kael|Gold 45]");
		expect(r.content).toContain("[Wealth:Mira|Gold 10]");
	});

	it("writes the full purse over the last tag, adjustments included", () => {
		const api = makeApi();
		const r = api.resources.mutate.upsertWealthInContent("[Wealth:Kael|Gold 45]\n[Wealth:Kael|Gold+15]", { currency: "Silver", amount: 5 });
		expect(r.content).toBe("[Wealth:Kael|Gold 45]\n[Wealth:Kael|Gold 60|Silver 5]");
	});
});
