jest.mock(
	"obsidian",
	() => ({
		EditorSuggest: class {},
		PluginSettingTab: class {},
		Setting: class {},
		ItemView: class {},
	}),
	{ virtual: true }
);

import { migrateViewType } from "../src/settings";
import { DASHBOARD_VIEW_TYPE } from "../src/ui/dashboard-view";
import { PARTYLOG_DASHBOARD_VIEW_TYPE } from "../src/ui/partylog-dashboard-view";

describe("BlockyLoneLog plugin identity", () => {
	it("prefixes view types so they cannot clash with the original plugin's", () => {
		expect(DASHBOARD_VIEW_TYPE).toBe("blocky-lonelog-dashboard");
		expect(PARTYLOG_DASHBOARD_VIEW_TYPE).toBe("blocky-lonelog-partylog-dashboard");
	});

	it("moves a default view saved under an old view type to the new one", () => {
		expect(migrateViewType("lonelog-thread-view")).toBe("blocky-lonelog-thread-view");
		expect(migrateViewType("blocky-lonelog-thread-view")).toBe("blocky-lonelog-thread-view");
		expect(migrateViewType("")).toBe("");
	});
});
