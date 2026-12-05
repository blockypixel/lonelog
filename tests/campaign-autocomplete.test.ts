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
import { CampaignIndex } from "../src/campaign/campaign-index";
import { LonelogAutoComplete } from "../src/utils/autocomplete";
import { setActiveLibrary, setCampaignResolver } from "../src/library/registry";
import { NotationParser } from "../src/utils/parser";
import { DEFAULT_SETTINGS, type LonelogSettings } from "../src/settings";
import type { LibraryFile } from "../src/library/library-index";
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

const SESSION_1 = [
	"[N:Jonah|friendly]",
	"[N:Old Tom|dead]",
	"[L:Harbor|busy]",
	"[Thread:Find the heir|Open]",
	"[Clock:Dread 1/4]",
	"[Inv:Torch|×4]",
	"[R:1|status:active|Gate]",
].join("\n");

async function useCampaign() {
	const campaigns = new CampaignIndex(new FakeVault({ "Karn/Session 1.md": SESSION_1 }), "Karn");
	await campaigns.rebuild();
	setCampaignResolver((path) => campaigns.layerFor(path));
}

type Row = { name: string; type: string; tags?: string[]; fromLibrary?: boolean };

function open(path: string, content: string, overrides: Partial<LonelogSettings> = {}) {
	const lines = content.split("\n");
	const replaceRange = jest.fn();
	const editor = {
		getValue: () => content,
		getLine: (n: number) => lines[n] ?? "",
		replaceRange,
		setCursor: jest.fn(),
	} as unknown as Editor;
	const plugin = { settings: { ...DEFAULT_SETTINGS, ...overrides } } as unknown as LonelogPlugin;
	const autoComplete = new LonelogAutoComplete({} as never, plugin);
	const line = lines.length - 1;
	const trigger = autoComplete.onTrigger({ line, ch: (lines[line] ?? "").length }, editor, { path } as never);
	if (!trigger) throw new Error("expected a trigger");
	const context = { ...trigger, editor, file: { path } } as EditorSuggestContext;
	(autoComplete as unknown as { context: EditorSuggestContext }).context = context;
	return {
		rows: autoComplete.getSuggestions(context) as Row[],
		insertion(name: string): string | undefined {
			const row = (autoComplete.getSuggestions(context) as Row[]).find((r) => r.name === name);
			expect(row).toBeDefined();
			autoComplete.selectSuggestion(row as never, {} as KeyboardEvent);
			return (replaceRange.mock.calls[0] as unknown[] | undefined)?.[0] as string | undefined;
		},
	};
}

beforeEach(() => NotationParser.clearCache());
afterEach(() => {
	setActiveLibrary(null);
	setCampaignResolver(null);
});

describe("autocomplete in a campaign note", () => {
	it("offers NPCs from earlier sessions before this note mentions them, inserted as a bare name", async () => {
		await useCampaign();
		const h = open("Karn/Session 2.md", "[N:");
		expect(h.rows.find((r) => r.name === "Jonah")).toMatchObject({ type: "npc", tags: ["friendly"], fromLibrary: true });
		expect(h.insertion("Jonah")).toBe("Jonah");
	});

	it("offers threads, locations, trackers, items and rooms from earlier sessions the same way", async () => {
		await useCampaign();
		expect(open("Karn/Session 2.md", "[Thread:").insertion("Find the heir")).toBe("Find the heir"); // not "|Open"
		expect(open("Karn/Session 2.md", "[L:").rows.map((r) => r.name)).toEqual(["Harbor"]);
		expect(open("Karn/Session 2.md", "[Clock:").insertion("Dread")).toBe("Dread"); // not "Dread 1/4"
		expect(open("Karn/Session 2.md", "[Inv:").rows.map((r) => r.name)).toEqual(["Torch"]);
		expect(open("Karn/Session 2.md", "[R:").insertion("1")).toBe("1"); // not "1|active"
	});

	it("hides archived NPCs when archiving is on, shows them when off", async () => {
		await useCampaign();
		expect(open("Karn/Session 2.md", "[N:", { enableNpcArchiving: true }).rows.map((r) => r.name)).toEqual(["Jonah"]);
		expect(open("Karn/Session 2.md", "[N:", { enableNpcArchiving: false }).rows.map((r) => r.name).sort()).toEqual(["Jonah", "Old Tom"]);
	});

	it("lists a name once when the note already mentions it", async () => {
		await useCampaign();
		const h = open("Karn/Session 2.md", "[N:Jonah|hostile]\n[N:");
		expect(h.rows.filter((r) => r.name === "Jonah")).toHaveLength(1);
		expect(h.insertion("Jonah")).toBe("Jonah");
	});

	it("offers nothing from the campaign to a note outside it", async () => {
		await useCampaign();
		expect(open("Elsewhere/note.md", "[N:").rows).toEqual([]);
	});

	it("a session does not see its own contents as earlier history", async () => {
		await useCampaign();
		expect(open("Karn/Session 1.md", "[N:").rows).toEqual([]);
	});
});
