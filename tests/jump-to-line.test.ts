jest.mock(
	"obsidian",
	() => ({
		TFile: class {
			path = "";
		},
		MarkdownView: class {
			file: { path: string } | null = null;
			mode = "source";
			cursor: { line: number; ch: number } | null = null;
			editor = {
				setCursor: (pos: { line: number; ch: number }) => {
					this.cursor = pos;
				},
				scrollIntoView: () => undefined,
			};
			getMode(): string {
				return this.mode;
			}
		},
	}),
	{ virtual: true }
);

import { MarkdownView, TFile } from "obsidian";
import type { App } from "obsidian";
import { jumpToLine } from "../src/ui/jump-to-line";

interface FakeView {
	file: { path: string } | null;
	mode: string;
	cursor: { line: number; ch: number } | null;
}

class FakeLeaf {
	view: FakeView;
	opened: Array<{ path: string; state: unknown }> = [];
	constructor(path: string | null) {
		const ViewClass = MarkdownView as unknown as new () => FakeView;
		this.view = new ViewClass();
		this.view.file = path === null ? null : { path };
	}
	openFile(file: { path: string }, state?: unknown): Promise<void> {
		this.opened.push({ path: file.path, state });
		this.view.file = file;
		return Promise.resolve();
	}
}

function makeApp(leaves: FakeLeaf[], fallback: FakeLeaf) {
	const activated: FakeLeaf[] = [];
	const workspace = {
		// A sidebar panel was clicked, so no editor is active.
		activeEditor: null,
		getLeavesOfType: (type: string) => (type === "markdown" ? leaves : []),
		getLeaf: () => fallback,
		setActiveLeaf: (leaf: FakeLeaf) => activated.push(leaf),
	};
	return { app: { workspace } as unknown as App, activated };
}

const NOTE = Object.assign(new TFile(), { path: "Campaign/Session 3.md" });

describe("jumpToLine", () => {
	it("moves the cursor even when a side panel is the active view", async () => {
		const leaf = new FakeLeaf(NOTE.path);
		const { app, activated } = makeApp([leaf], new FakeLeaf(null));

		await jumpToLine(app, NOTE, 12);

		expect(leaf.view.cursor).toEqual({ line: 12, ch: 0 });
		expect(activated).toEqual([leaf]);
		expect(leaf.opened[0]?.state).toEqual({ active: true, eState: { line: 12 } });
	});

	it("uses the leaf already showing the note rather than the most recent one", async () => {
		const other = new FakeLeaf("Other.md");
		const showing = new FakeLeaf(NOTE.path);
		const { app } = makeApp([other, showing], other);

		await jumpToLine(app, NOTE, 4);

		expect(showing.view.cursor).toEqual({ line: 4, ch: 0 });
		expect(other.opened).toHaveLength(0);
	});

	it("opens the note in the usual leaf when no leaf shows it", async () => {
		const fallback = new FakeLeaf("Other.md");
		const { app } = makeApp([fallback], fallback);

		await jumpToLine(app, NOTE, 7);

		expect(fallback.view.file).toEqual(NOTE);
		expect(fallback.view.cursor).toEqual({ line: 7, ch: 0 });
	});

	it("leaves the cursor alone in reading mode and relies on the scroll state", async () => {
		const leaf = new FakeLeaf(NOTE.path);
		leaf.view.mode = "preview";
		const { app } = makeApp([leaf], leaf);

		await jumpToLine(app, NOTE, 3);

		expect(leaf.view.cursor).toBeNull();
		expect(leaf.opened[0]?.state).toEqual({ active: true, eState: { line: 3 } });
	});
});
