jest.mock(
	"obsidian",
	() => ({ TFile: class {}, Component: class {}, PluginSettingTab: class {}, Modal: class {}, ItemView: class {}, EditorSuggest: class {}, debounce: (fn: unknown) => fn }),
	{ virtual: true }
);

import { TFile, type App, type MarkdownPostProcessorContext } from "obsidian";
import { DEFAULT_SETTINGS } from "../src/settings";
import { lonelogGlobalProcessor } from "../src/utils/reading-highlighter";

/** Just enough of an Obsidian element for the renderer. */
class FakeElement {
	tagName = "P";
	innerText = "";
	children: FakeElement[] = [];
	text = "";
	click: ((event: { stopPropagation(): void }) => void) | null = null;
	ownerDocument = { createTextNode: () => new FakeElement() };
	closest = () => null;
	querySelectorAll = () => [];
	empty = () => undefined;
	addClass = () => undefined;
	appendChild = () => undefined;
	createDiv = () => this.createSpan();
	createSpan(options?: { text?: string }): FakeElement {
		const child = new FakeElement();
		child.text = options?.text ?? "";
		this.children.push(child);
		return child;
	}
	addEventListener(name: string, handler: FakeElement["click"]): void {
		if (name === "click") this.click = handler;
	}
}

const PARAGRAPH = "d: 2d6\nd: 1d8";

describe("global notation in reading mode", () => {
	function render(content: string) {
		let note = content;
		const app = {
			vault: {
				getAbstractFileByPath: () => new TFile(),
				process: (_file: TFile, change: (data: string) => string) => {
					note = change(note);
					return Promise.resolve(note);
				},
			},
		} as unknown as App;
		const context = {
			sourcePath: "a.md",
			getSectionInfo: () => ({ lineStart: 1, lineEnd: 2 }),
		} as unknown as MarkdownPostProcessorContext;
		const paragraph = new FakeElement();
		paragraph.innerText = PARAGRAPH;
		lonelogGlobalProcessor(app, DEFAULT_SETTINGS)(paragraph as unknown as HTMLElement, context);
		const clickDie = (line: number) =>
			paragraph.children[line]?.children.find((c) => c.text === "🎲")?.click?.({ stopPropagation: () => undefined });
		return { clickDie, note: () => note, edit: (next: string) => (note = next) };
	}

	it("rolls the line whose die was clicked", () => {
		const page = render("Intro\nd: 2d6\nd: 1d8");
		page.clickDie(1);
		expect(page.note()).toMatch(/^Intro\nd: 2d6\nd: 1d8=[1-8]$/);
	});

	it("changes nothing when the line is no longer there", () => {
		const page = render("Intro\nd: 2d6\nd: 1d8");
		page.edit("Intro\nd: 2d6\nRewritten");
		page.clickDie(1);
		expect(page.note()).toBe("Intro\nd: 2d6\nRewritten");
	});
});
