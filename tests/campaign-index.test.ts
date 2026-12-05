jest.mock(
	"obsidian",
	() => ({ EditorSuggest: class {}, PluginSettingTab: class {}, Setting: class {} }),
	{ virtual: true }
);

import {
	CampaignIndex,
	campaignOf,
	compareSessionPaths,
	parseCampaignFolders,
} from "../src/campaign/campaign-index";
import { LibraryIndex, type LibraryFile } from "../src/library/library-index";
import { getLibrarySourceFor, setActiveLibrary, setCampaignResolver } from "../src/library/registry";
import { NotationParser, type ParserOptions } from "../src/utils/parser";
import { DEFAULT_SETTINGS, getParserOptions } from "../src/settings";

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

interface Setup {
	vault: FakeVault;
	campaigns: CampaignIndex;
	library: LibraryIndex;
	onChange: jest.Mock;
}

async function setup(files: Record<string, string>, folders = "Camp", libraryFiles: Record<string, string> = {}): Promise<Setup> {
	const vault = new FakeVault();
	for (const [path, content] of Object.entries({ ...files, ...libraryFiles })) vault.set(path, content);
	const library = new LibraryIndex(vault, "Library");
	await library.rebuild();
	setActiveLibrary(library);
	const onChange = jest.fn();
	const campaigns = new CampaignIndex(vault, folders, () => library, onChange);
	await campaigns.rebuild();
	setCampaignResolver((path) => campaigns.layerFor(path));
	return { vault, campaigns, library, onChange };
}

/** Parse a note the way the views do: with its path, so its campaign applies. */
const parseNote = (path: string, content: string, extra: ParserOptions = {}) =>
	NotationParser.parse(content, { useLibrary: true, sourcePath: path, ...extra });

beforeEach(() => NotationParser.clearCache());
afterEach(() => {
	setActiveLibrary(null);
	setCampaignResolver(null);
});

const S1 = [
	"[N:Jonah|HP 10|friendly]",
	"[Inv:Torch|×4]",
	"[Clock:Dread 1/4]",
	"[Wealth:Mira|Gold 30]",
	"[Thread:Find the heir|Open]",
	"[PC:Mira|HP 9/12]",
	"[R:1|status:active|Collapsed gate]",
].join("\n");

const S2 = [
	"[Inv:Torch|×-1]",
	"[Clock:Dread+1]",
	"[Wealth:Mira|Gold-5]",
	"[N:Jonah|hp -3|-friendly]",
	"[R:1|status:cleared]",
	"[Thread:Find the heir|Closed]",
	"[PC:Mira|HP-2]",
].join("\n");

// ---------------------------------------------------------------------------
describe("campaign folders", () => {
	it("parses one entry per line (commas too), trims slashes and drops duplicates", () => {
		expect(parseCampaignFolders("Camp/\n/Other,Camp\nCampaigns/*\n*\n")).toEqual([
			{ folder: "Camp", children: false },
			{ folder: "Other", children: false },
			{ folder: "Campaigns", children: true },
			{ folder: "", children: true },
		]);
		expect(parseCampaignFolders("")).toEqual([]);
	});

	describe("campaignOf", () => {
		it("a listed folder is one campaign, including its subfolders", () => {
			const rules = parseCampaignFolders("Campaigns/Karn");
			expect(campaignOf("Campaigns/Karn/Session 1.md", rules)).toEqual({ id: "Campaigns/Karn", name: "Karn" });
			expect(campaignOf("Campaigns/Karn/Act 2/Session 5.md", rules)?.id).toBe("Campaigns/Karn");
			expect(campaignOf("Campaigns/Other/Session 1.md", rules)).toBeNull();
			expect(campaignOf("Campaigns/KarnX/Session 1.md", rules)).toBeNull();
		});
		it("folder/* makes each subfolder its own campaign; loose notes in the parent belong to none", () => {
			const rules = parseCampaignFolders("Campaigns/*");
			expect(campaignOf("Campaigns/Karn/s1.md", rules)).toEqual({ id: "Campaigns/Karn", name: "Karn" });
			expect(campaignOf("Campaigns/Karn/deep/s2.md", rules)?.id).toBe("Campaigns/Karn");
			expect(campaignOf("Campaigns/Vale/s1.md", rules)?.id).toBe("Campaigns/Vale");
			expect(campaignOf("Campaigns/readme.md", rules)).toBeNull();
		});
		it("* alone makes each top-level folder a campaign", () => {
			const rules = parseCampaignFolders("*");
			expect(campaignOf("Karn/s1.md", rules)?.id).toBe("Karn");
			expect(campaignOf("loose.md", rules)).toBeNull();
		});
		it("the innermost campaign folder wins when they nest", () => {
			const rules = parseCampaignFolders("Camp\nCamp/Side");
			expect(campaignOf("Camp/Side/s1.md", rules)?.id).toBe("Camp/Side");
			expect(campaignOf("Camp/main.md", rules)?.id).toBe("Camp");
		});
		it("ignores non-markdown files and an empty rule list", () => {
			expect(campaignOf("Camp/map.png", parseCampaignFolders("Camp"))).toBeNull();
			expect(campaignOf("Camp/s1.md", [])).toBeNull();
		});
	});

	it("orders sessions naturally: Session 2 before Session 10", () => {
		const sorted = ["Camp/Session 10.md", "Camp/Session 2.md", "Camp/Session 1.md"].sort(compareSessionPaths);
		expect(sorted).toEqual(["Camp/Session 1.md", "Camp/Session 2.md", "Camp/Session 10.md"]);
	});
});

// ---------------------------------------------------------------------------
describe("which notes are sessions", () => {
	it("every Lonelog note in the folder, in order; other notes are left out", async () => {
		const { campaigns } = await setup({
			"Camp/Session 10.md": "[N:C]",
			"Camp/Session 2.md": "[N:B]",
			"Camp/Session 1.md": "[N:A]",
			"Camp/Overview.md": "Just prose about the setting.",
			"Elsewhere/Session 1.md": "[N:Z]",
		});
		const summary = campaigns.getCampaign("Camp/Session 1.md");
		expect(summary?.name).toBe("Camp");
		expect(summary?.sessions.map((s) => s.name)).toEqual(["Session 1", "Session 2", "Session 10"]);
		expect(campaigns.getCampaign("Elsewhere/Session 1.md")).toBeNull();
	});

	it("a note joins once it contains Lonelog, and a deleted note leaves", async () => {
		const { vault, campaigns } = await setup({ "Camp/Session 1.md": "[N:A]", "Camp/Session 2.md": "draft" });
		expect(campaigns.getCampaign("Camp/Session 1.md")?.sessions).toHaveLength(1);

		await campaigns.upsert(vault.set("Camp/Session 2.md", "[N:B|ready]"));
		expect(campaigns.getCampaign("Camp/Session 1.md")?.sessions).toHaveLength(2);

		vault.files.delete("Camp/Session 2.md");
		campaigns.remove("Camp/Session 2.md");
		expect(campaigns.getCampaign("Camp/Session 1.md")?.sessions).toHaveLength(1);
	});

	it("keeps separate campaigns apart", async () => {
		const { campaigns } = await setup(
			{ "Camps/Karn/s1.md": "[N:Jonah|friendly]", "Camps/Vale/s1.md": "[N:Jonah|hostile]" },
			"Camps/*"
		);
		expect(campaigns.getCampaigns().map((c) => c.name)).toEqual(["Karn", "Vale"]);
		expect(campaigns.getCampaign("Camps/Karn/s1.md")?.state.npc.get("jonah")?.data.tags).toEqual(["friendly"]);
		expect(campaigns.getCampaign("Camps/Vale/s1.md")?.state.npc.get("jonah")?.data.tags).toEqual(["hostile"]);
	});
});

// ---------------------------------------------------------------------------
describe("a note continues from the sessions before it", () => {
	const FILES = { "Camp/Session 1.md": S1, "Camp/Session 2.md": S2 };
	const NEXT = [
		"[Inv:Torch|×-1]",
		"[Clock:Dread+1]",
		"[Wealth:Mira|Gold+1]",
		"[N:Jonah]",
		"[PC:Mira|HP+1]",
		"[#Thread:Find the heir]",
		"[R:1]",
	].join("\n");

	it("counts, clocks, purses, tags, HP, thread state and rooms all carry on", async () => {
		await setup(FILES);
		const p = parseNote("Camp/Session 3.md", NEXT);
		expect(p.inventory.get("Torch")?.quantity).toBe("×2"); // 4 -> 3 -> 2
		expect(p.progress[0]).toMatchObject({ name: "Dread", current: 3, max: 4 }); // 1 -> 2 -> 3
		expect(Object.fromEntries(p.wealthByOwner.get("Mira")?.currencies ?? [])).toEqual({ Gold: "26" }); // 30 -> 25 -> 26
		expect(p.npcs.get("Jonah")?.tags).toEqual(["HP 7"]); // 10 -> 7, friendly removed in session 2
		expect(p.pcs.get("Mira")?.tags).toEqual(["HP 8/12"]); // 9 -> 7 -> 8, max kept
		expect(p.threads.get("Find the heir")?.state).toBe("Closed"); // a reference does not reopen it
		expect(p.rooms.get("1")).toMatchObject({ status: ["cleared"], description: "Collapsed gate" });
	});

	it("an existing session starts from the sessions before it, not from itself", async () => {
		await setup(FILES);
		const p = parseNote("Camp/Session 2.md", S2);
		expect(p.inventory.get("Torch")?.quantity).toBe("×3"); // 4 -> 3, not 2
		expect(p.npcs.get("Jonah")?.tags).toEqual(["HP 7"]);
	});

	it("the first session starts from nothing", async () => {
		await setup(FILES);
		expect(parseNote("Camp/Session 1.md", "[Inv:Torch|×-1]").inventory.get("Torch")?.quantity).toBe("×-1");
	});

	it("a note still reports only its own mentions, with its own line numbers", async () => {
		await setup(FILES);
		const p = parseNote("Camp/Session 3.md", "one\ntwo\n[N:Jonah]");
		expect(p.npcs.size).toBe(1);
		expect(p.npcs.get("Jonah")?.mentions).toEqual([2]);
		expect(p.pcs.size).toBe(0);
	});

	it("a note outside every campaign, or parsed without useLibrary, is unaffected", async () => {
		await setup(FILES);
		expect(parseNote("Other/x.md", "[Inv:Torch|×-1]").inventory.get("Torch")?.quantity).toBe("×-1");
		expect(NotationParser.parse("[Inv:Torch|×-1]", { sourcePath: "Camp/Session 3.md" }).inventory.get("Torch")?.quantity).toBe("×-1");
	});

	it("the same text in two campaigns never shares a cached parse", async () => {
		await setup(
			{ "Camps/Karn/s1.md": "[N:Jonah|friendly]", "Camps/Vale/s1.md": "[N:Jonah|hostile]" },
			"Camps/*"
		);
		// No cache clearing in between: only the cache key tells these two apart.
		const karn = parseNote("Camps/Karn/s2.md", "[N:Jonah]");
		const vale = parseNote("Camps/Vale/s2.md", "[N:Jonah]");
		expect(karn.npcs.get("Jonah")?.tags).toEqual(["friendly"]);
		expect(vale.npcs.get("Jonah")?.tags).toEqual(["hostile"]);
	});

	it("a new, still-empty note starts from the sessions that sort before it", async () => {
		await setup({ "Camp/Session 1.md": S1, "Camp/Session 3.md": "[Inv:Torch|×-3]" });
		// "Session 2" does not exist yet: it sits between 1 and 3.
		expect(parseNote("Camp/Session 2.md", "[Inv:Torch|×-1]").inventory.get("Torch")?.quantity).toBe("×3");
	});

	it("getParserOptions passes the note's path", () => {
		expect(getParserOptions(DEFAULT_SETTINGS, "Camp/Session 3.md").sourcePath).toBe("Camp/Session 3.md");
	});
});

describe("campaign over library", () => {
	const LIBRARY = { "Library/cast.md": "[N:Jonah|HP 10|friendly]\n[N:Mara|calm]" };

	it("what the campaign changed wins, and the rest still comes from the library", async () => {
		await setup({ "Camp/Session 1.md": "[N:Jonah|-friendly]" }, "Camp", LIBRARY);
		const p = parseNote("Camp/Session 2.md", "[N:Jonah|hp -1]\n[N:Mara]");
		expect(p.npcs.get("Jonah")?.tags).toEqual(["HP 9"]); // library HP 10, friendly removed in session 1
		expect(p.npcs.get("Mara")?.tags).toEqual(["calm"]); // never touched by the campaign
	});

	it("a library change reaches the campaign once it is recomputed", async () => {
		const { vault, library, campaigns } = await setup({ "Camp/Session 1.md": "[N:Jonah|dead]" }, "Camp", LIBRARY);
		expect(parseNote("Camp/Session 2.md", "[N:Jonah]").npcs.get("Jonah")?.tags).toEqual(["HP 10", "friendly", "dead"]);

		await library.upsert(vault.set("Library/cast.md", "[N:Jonah|grumpy]"));
		campaigns.recomputeAll();
		expect(parseNote("Camp/Session 2.md", "[N:Jonah]").npcs.get("Jonah")?.tags).toEqual(["grumpy", "dead"]);
	});

	it("the layer lists campaign elements first and library ones it has not seen", async () => {
		await setup({ "Camp/Session 1.md": "[N:Zed|new]" }, "Camp", LIBRARY);
		const layer = getLibrarySourceFor("Camp/Session 2.md");
		expect(layer?.list("npc").map((e) => e.name)).toEqual(["Jonah", "Mara", "Zed"]);
		expect(layer?.getTables().size).toBe(0);
	});
});

describe("foes are not carried", () => {
	it("every encounter starts again from its template", async () => {
		await setup({ "Camp/Session 1.md": "[COMBAT]\n[F:Goblin|HP 7]\n[F:Goblin|HP-6]\n[/COMBAT]" });
		const p = parseNote("Camp/Session 2.md", "[COMBAT]\n[F:Goblin]\n[/COMBAT]");
		expect(p.combat[0]?.combatants.get("Goblin")?.stats).toEqual([]);
	});
});

describe("keeping up with edits", () => {
	it("editing a session changes the base of the ones after it", async () => {
		const { vault, campaigns } = await setup({ "Camp/Session 1.md": "[Inv:Torch|×4]", "Camp/Session 2.md": "[Inv:Torch|×-1]" });
		expect(parseNote("Camp/Session 3.md", "[Inv:Torch|×-1]").inventory.get("Torch")?.quantity).toBe("×2");

		await campaigns.upsert(vault.set("Camp/Session 1.md", "[Inv:Torch|×10]"));
		expect(parseNote("Camp/Session 3.md", "[Inv:Torch|×-1]").inventory.get("Torch")?.quantity).toBe("×8");
	});

	it("editing the last session leaves the earlier sessions' bases untouched", async () => {
		const { vault, campaigns } = await setup({ "Camp/Session 1.md": "[Inv:Torch|×4]", "Camp/Session 2.md": "[Inv:Torch|×-1]" });
		const before = campaigns.layerFor("Camp/Session 2.md");
		await campaigns.upsert(vault.set("Camp/Session 2.md", "[Inv:Torch|×-2]"));
		expect(campaigns.layerFor("Camp/Session 2.md")).toBe(before); // reused, not rebuilt
		expect(parseNote("Camp/Session 3.md", "[Inv:Torch|×-1]").inventory.get("Torch")?.quantity).toBe("×1"); // 4 - 2 - 1
	});

	it("removing a session drops what it contributed", async () => {
		const { campaigns } = await setup({ "Camp/Session 1.md": "[Inv:Torch|×4]", "Camp/Session 2.md": "[Inv:Torch|×-1]" });
		campaigns.remove("Camp/Session 2.md");
		expect(parseNote("Camp/Session 3.md", "[Inv:Torch|×-1]").inventory.get("Torch")?.quantity).toBe("×3");
	});

	it("a rename moves the note in the order", async () => {
		const { vault, campaigns } = await setup({ "Camp/Session 1.md": "[Inv:Torch|×4]", "Camp/Session 2.md": "[Inv:Torch|×-1]" });
		vault.files.delete("Camp/Session 2.md");
		await campaigns.rename("Camp/Session 2.md", vault.set("Camp/Session 0.md", "[Inv:Torch|×-1]"));
		expect(campaigns.getCampaign("Camp/Session 1.md")?.sessions.map((s) => s.name)).toEqual(["Session 0", "Session 1"]);
	});

	it("a note moved out of the campaign leaves it", async () => {
		const { vault, campaigns } = await setup({ "Camp/Session 1.md": "[N:A]", "Camp/Session 2.md": "[N:B]" });
		vault.files.delete("Camp/Session 2.md");
		await campaigns.rename("Camp/Session 2.md", vault.set("Archive/Session 2.md", "[N:B]"));
		expect(campaigns.getCampaign("Camp/Session 1.md")?.sessions).toHaveLength(1);
	});

	it("reports real changes only", async () => {
		const { vault, campaigns, onChange } = await setup({ "Camp/Session 1.md": "[N:A]" });
		const calls = onChange.mock.calls.length;
		await campaigns.upsert({ path: "Camp/Session 1.md", extension: "md" });
		expect(onChange.mock.calls.length).toBe(calls);
		await campaigns.upsert(vault.set("Camp/Session 1.md", "[N:A|changed]"));
		expect(onChange.mock.calls.length).toBe(calls + 1);
	});

	it("changing the folder list takes effect on rebuild", async () => {
		const { campaigns } = await setup({ "Camp/Session 1.md": "[N:A]", "Other/s1.md": "[N:B]" });
		expect(campaigns.setFolders("Camp")).toBe(false);
		expect(campaigns.setFolders("Other")).toBe(true);
		await campaigns.rebuild();
		expect(campaigns.getCampaigns().map((c) => c.name)).toEqual(["Other"]);
	});

	it("a session that fails to parse does not lose the ones before it", async () => {
		const { campaigns } = await setup({ "Camp/Session 1.md": "[N:A|kept]", "Camp/Session 2.md": "[N:B]" });
		const spy = jest.spyOn(NotationParser, "parse").mockImplementationOnce(() => {
			throw new Error("boom");
		});
		const quiet = jest.spyOn(console, "error").mockImplementation(() => undefined);
		campaigns.recomputeAll();
		spy.mockRestore();
		quiet.mockRestore();
		expect(campaigns.getCampaign("Camp/Session 1.md")?.sessions).toHaveLength(2);
	});
});

describe("campaign summary", () => {
	it("gives the final state after the last session", async () => {
		const { campaigns } = await setup({ "Camp/Session 1.md": S1, "Camp/Session 2.md": S2 });
		const summary = campaigns.getCampaign("Camp/Session 2.md");
		expect(summary?.state.thread.get("find the heir")?.data.state).toBe("Closed");
		expect(summary?.state.item.get("torch")?.data.quantity).toBe("×3");
		expect(summary?.state.progress.get("clock:dread")?.data).toMatchObject({ current: 2, max: 4 });
		expect(summary?.state.npc.get("jonah")?.data.tags).toEqual(["HP 7"]);
		expect(summary?.state.npc.get("jonah")?.source).toBe("Camp/Session 2.md");
	});
});
