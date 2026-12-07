/**
 * Jump from a side panel to a line of a note.
 *
 * Panels used to open the note and then read `workspace.activeEditor`. When
 * the click comes from a sidebar panel, that panel is the active view, so
 * `activeEditor` is null and the jump silently did nothing. This helper works
 * on the target leaf's own view instead, and makes that leaf active.
 */

import { App, MarkdownView, TFile, WorkspaceLeaf } from "obsidian";

/** The leaf that should show the note: one already showing it, else the usual main-area leaf. */
export function findLeafForFile(app: App, file: TFile): WorkspaceLeaf {
	const existing = app.workspace
		.getLeavesOfType("markdown")
		.find((leaf) => leaf.view instanceof MarkdownView && leaf.view.file?.path === file.path);
	return existing ?? app.workspace.getLeaf(false);
}

export async function jumpToLine(app: App, file: TFile, line: number): Promise<void> {
	const leaf = findLeafForFile(app, file);
	// `eState.line` scrolls the note in both editing and reading mode.
	await leaf.openFile(file, { active: true, eState: { line } });
	app.workspace.setActiveLeaf(leaf, { focus: true });

	const view = leaf.view;
	if (view instanceof MarkdownView && view.getMode() === "source") {
		const pos = { line, ch: 0 };
		view.editor.setCursor(pos);
		view.editor.scrollIntoView({ from: pos, to: pos }, true);
	}
}
