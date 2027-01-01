import type { TFile } from "obsidian";
import { createLonelogApi, LONELOG_API_ERROR_CODES, type LonelogApi, type LonelogApiMutationResult } from "../src/api";

const tick = () => new Promise<void>((resolve) => setTimeout(resolve, 0));
const note: TFile = { extension: "md", path: "Session.md" } as never;

/** One note with Obsidian's timing: reads and writes take a turn, `process` changes the text in one step. */
class FakeVault {
	failWrite = false;
	constructor(public text: string) {}

	async read(): Promise<string> {
		const text = this.text;
		await tick();
		return text;
	}

	async modify(_file: TFile, text: string): Promise<void> {
		await tick();
		this.text = text;
	}

	async process(_file: TFile, change: (text: string) => string): Promise<string> {
		await tick();
		const next = change(this.text);
		if (this.failWrite) throw new Error("disk full");
		this.text = next;
		return next;
	}
}

const apiFor = (vault: unknown): LonelogApi =>
	createLonelogApi({
		app: { vault, metadataCache: { getFileCache: jest.fn() } } as never,
		settings: {} as never,
		activateView: jest.fn(),
		showViewSelectorMenu: jest.fn(),
	}).api;

type Edit = (api: LonelogApi) => Promise<LonelogApiMutationResult<string>>;

describe("API edits to a note", () => {
	const combat = "[COMBAT]\n[/COMBAT]";
	const partylog = "```partylog\n@(Kael) Listen\n```";
	const pairs: Array<[string, string, Edit, Edit]> = [
		[
			"dungeon",
			"",
			(api) => api.dungeon.mutate.upsertRoomInFile(note, { id: "1", status: ["open"] }),
			(api) => api.dungeon.mutate.addStatusInFile(note, "2", "dark"),
		],
		[
			"resources",
			"",
			(api) => api.resources.mutate.appendInventoryToFile(note, { name: "Rope", quantity: 1 }),
			(api) => api.resources.mutate.upsertWealthInFile(note, { currency: "Gold", amount: 5 }),
		],
		[
			"combat",
			combat,
			(api) => api.combat.mutate.addCombatantInFile(note, { type: "foe", name: "Wolf", stats: ["HP 4"] }),
			(api) => api.combat.mutate.addCombatantInFile(note, { type: "foe", name: "Bear", stats: ["HP 9"] }),
		],
		[
			"progress",
			"",
			(api) => api.progress.mutate.upsertInFile(note, { kind: "track", name: "Escape", current: 1, max: 6 }),
			(api) => api.progress.mutate.upsertInFile(note, { kind: "timer", name: "Torch", current: 3 }),
		],
		[
			"partylog",
			partylog,
			(api) => api.partylog.mutate.appendTagToFile(note, { type: "goal", name: "Find the well", state: "Open" }),
			(api) => api.partylog.mutate.upsertQuestInFile(note, { type: "quest", name: "Lost bell", state: "Open" }),
		],
	];

	test.each(pairs)("keeps both of two %s calls made at once", async (_name, text, first, second) => {
		const vault = new FakeVault(text);
		const api = apiFor(vault);

		const [a, b] = await Promise.all([first(api), second(api)]);

		expect(vault.text).toContain(a.value);
		expect(vault.text).toContain(b.value);
		expect(b.content).toBe(vault.text);
	});

	test("keeps text typed while a call is waiting", async () => {
		const vault = new FakeVault("Start");
		const pending = apiFor(vault).resources.mutate.appendInventoryToFile(note, { name: "Rope", quantity: 1 });
		vault.text += "\nTyped meanwhile";

		await pending;

		expect(vault.text).toContain("Typed meanwhile");
		expect(vault.text).toContain("[Inv:Rope");
	});

	test("reports read, write and input failures apart, and sends no file event", async () => {
		const upsert: Edit = (api) => api.progress.mutate.upsertInFile(note, { kind: "track", name: "Escape", current: 1, max: 6 });
		const onMutated = jest.fn();

		const unreadable = apiFor({ process: jest.fn().mockRejectedValue(new Error("gone")) });
		unreadable.events.on("progress-mutated", onMutated);
		await expect(upsert(unreadable)).rejects.toMatchObject({ code: LONELOG_API_ERROR_CODES.FILE_READ_FAILED });

		const vault = new FakeVault("Start");
		vault.failWrite = true;
		const readOnly = apiFor(vault);
		readOnly.events.on("progress-mutated", onMutated);
		await expect(upsert(readOnly)).rejects.toMatchObject({ code: LONELOG_API_ERROR_CODES.FILE_WRITE_FAILED });

		const api = apiFor(new FakeVault("Start"));
		api.events.on("progress-mutated", onMutated);
		await expect(
			api.progress.mutate.upsertInFile(note, { kind: "track", name: "Escape", current: 1 })
		).rejects.toMatchObject({ code: LONELOG_API_ERROR_CODES.INVALID_INPUT });

		expect(onMutated).not.toHaveBeenCalled();
	});
});
