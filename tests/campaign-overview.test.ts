jest.mock(
	"obsidian",
	() => ({ EditorSuggest: class {}, PluginSettingTab: class {}, Setting: class {} }),
	{ virtual: true }
);

import { CampaignIndex } from "../src/campaign/campaign-index";
import { buildCampaignOverview } from "../src/campaign/campaign-overview";
import type { LibraryFile } from "../src/library/library-index";

class FakeVault {
	constructor(private files: Record<string, string>) {}
	getMarkdownFiles(): LibraryFile[] {
		return Object.keys(this.files).map((path) => ({ path, extension: "md" }));
	}
	async cachedRead(file: LibraryFile): Promise<string> {
		return this.files[file.path] ?? "";
	}
}

const SESSIONS = {
	"Karn/Session 2.md": [
		"[Thread:Find the heir|Closed]",
		"[N:Old Tom|retired]",
		"[Clock:Dread+1]",
		"[Wealth:Mira|Gold-5]",
		"[Inv:Torch|×-1]",
		"[Timer:Torchlight-1]",
	].join("\n"),
	"Karn/Session 1.md": [
		"[Thread:Find the heir|Open]",
		"[Thread:Escape the ruin|Open]",
		"[Thread:Break the curse|Stalled]",
		"[PC:Mira|HP 9/12]",
		"[PC:Alix|HP 7]",
		"[N:Jonah|friendly]",
		"[N:Old Tom|grumpy]",
		"[L:Harbor|busy]",
		"[Clock:Dread 1/4]",
		"[Track:Escape 2/10]",
		"[Timer:Torchlight 6]",
		"[Wealth:Mira|Gold 30|Silver 4]",
		"[Wealth:Alix|Gold 12]",
		"[Inv:Torch|×4]",
		"[Inv:Rope|×1|50ft]",
	].join("\n"),
};

async function overview(archive: boolean) {
	const campaigns = new CampaignIndex(new FakeVault(SESSIONS), "Karn");
	await campaigns.rebuild();
	const summary = campaigns.getCampaign("Karn/Session 1.md");
	if (!summary) throw new Error("no campaign");
	return buildCampaignOverview(summary, { enableNpcArchiving: archive, npcArchiveTags: "dead, retired" });
}

describe("campaign overview", () => {
	it("names the campaign and lists its sessions in order", async () => {
		const o = await overview(true);
		expect(o.name).toBe("Karn");
		expect(o.sessions.map((s) => s.name)).toEqual(["Session 1", "Session 2"]);
	});

	it("open threads are those not closed, by name; closed ones are counted", async () => {
		const o = await overview(true);
		expect(o.openThreads).toEqual([
			{ name: "Break the curse", state: "Stalled" },
			{ name: "Escape the ruin", state: "Open" },
		]);
		expect(o.closedThreads).toBe(1); // Find the heir was closed in session 2
	});

	it("characters and locations carry their latest tags", async () => {
		const o = await overview(true);
		expect(o.party).toEqual([
			{ name: "Alix", tags: ["HP 7"] },
			{ name: "Mira", tags: ["HP 9/12"] },
		]);
		expect(o.locations).toEqual([{ name: "Harbor", tags: ["busy"] }]);
	});

	it("hides archived NPCs when archiving is on, and says how many", async () => {
		const on = await overview(true);
		expect(on.npcs.map((n) => n.name)).toEqual(["Jonah"]);
		expect(on.archivedNpcs).toBe(1);

		const off = await overview(false);
		expect(off.npcs.map((n) => n.name)).toEqual(["Jonah", "Old Tom"]);
		expect(off.archivedNpcs).toBe(0);
	});

	it("trackers show their value after the last session: clocks, then tracks, then timers", async () => {
		const o = await overview(true);
		expect(o.trackers).toEqual([
			{ type: "clock", name: "Dread", value: "2/4" },
			{ type: "track", name: "Escape", value: "2/10" },
			{ type: "timer", name: "Torchlight", value: "5" },
		]);
	});

	it("purses and items are what is left after the last session", async () => {
		const o = await overview(true);
		expect(o.wealth).toEqual([
			{ owner: "Alix", entries: [{ currency: "Gold", amount: "12" }] },
			{
				owner: "Mira",
				entries: [
					{ currency: "Gold", amount: "25" },
					{ currency: "Silver", amount: "4" },
				],
			},
		]);
		expect(o.inventory).toEqual([
			{ name: "Rope", quantity: "×1", properties: ["50ft"] },
			{ name: "Torch", quantity: "×3", properties: [] },
		]);
	});

	it("is empty-safe", async () => {
		const campaigns = new CampaignIndex(new FakeVault({ "Karn/Session 1.md": "[N:Solo]" }), "Karn");
		await campaigns.rebuild();
		const summary = campaigns.getCampaign("Karn/Session 1.md");
		const o = buildCampaignOverview(summary as NonNullable<typeof summary>, { enableNpcArchiving: false, npcArchiveTags: "" });
		expect(o.openThreads).toEqual([]);
		expect(o.trackers).toEqual([]);
		expect(o.wealth).toEqual([]);
		expect(o.inventory).toEqual([]);
	});
});
