/**
 * Lonelog Campaign View
 * Shows the campaign the active note belongs to: its sessions in order, and
 * what the campaign knows after its last session (open threads, characters,
 * locations, trackers, purses and items).
 */

import { ItemView, WorkspaceLeaf, TFile } from "obsidian";
import { t } from "../i18n/i18n";
import { subscribeToSettingsChange } from "../settings";
import { buildCampaignOverview, type OverviewEntity } from "../campaign/campaign-overview";
import type LonelogPlugin from "../main";

export const CAMPAIGN_VIEW_TYPE = "blocky-lonelog-campaign-view";

export class CampaignView extends ItemView {
	private plugin?: LonelogPlugin;
	private lastRefreshId = 0;

	constructor(leaf: WorkspaceLeaf, plugin?: LonelogPlugin) {
		super(leaf);
		this.plugin = plugin;
	}

	getViewType(): string {
		return CAMPAIGN_VIEW_TYPE;
	}

	getDisplayText(): string {
		return t("views.campaign-header");
	}

	getIcon(): string {
		return "book-open";
	}

	async onOpen(): Promise<void> {
		this.registerEvent(this.app.workspace.on("active-leaf-change", () => void this.refresh()));
		// Campaign changes are announced through the settings-changed event.
		subscribeToSettingsChange(this, this.plugin, () => {
			void this.refresh();
		});
		await this.refresh();
	}

	refresh(): Promise<void> {
		++this.lastRefreshId;
		const container = this.contentEl;
		container.empty();
		container.addClass("lonelog-dashboard-container");

		const activeFile = this.app.workspace.getActiveFile();
		if (!activeFile || !this.plugin) {
			container.createDiv({ text: t("views.no-active-file"), cls: "lonelog-empty-state" });
			return Promise.resolve();
		}

		const summary = this.plugin.campaigns.getCampaign(activeFile.path);
		if (!summary) {
			container.createDiv({ text: t("views.campaign-not-in"), cls: "lonelog-empty-state" });
			return Promise.resolve();
		}

		const settings = this.plugin.settings;
		const overview = buildCampaignOverview(summary, {
			enableNpcArchiving: settings.enableNpcArchiving,
			npcArchiveTags: settings.npcArchiveTags,
		});

		const root = container.createDiv({ cls: "ll-campaign" });
		const header = root.createDiv({ cls: "ll-campaign-header" });
		header.createDiv({ text: overview.name, cls: "ll-campaign-name" });
		header.createDiv({
			text: t("views.campaign-sessions-count").replace("{n}", String(overview.sessions.length)),
			cls: "ll-campaign-meta",
		});

		// Sessions, in order; the note being edited is marked.
		const sessions = this.section(root, t("views.campaign-sessions"));
		overview.sessions.forEach((session) => {
			const row = sessions.createDiv({
				cls: `ll-campaign-row ll-campaign-session${session.path === activeFile.path ? " is-active" : ""}`,
			});
			row.createSpan({ text: session.name, cls: "ll-campaign-name" });
			row.addEventListener("click", () => this.openNote(session.path));
		});

		if (overview.openThreads.length > 0 || overview.closedThreads > 0) {
			const threads = this.section(root, t("views.campaign-open-threads"));
			overview.openThreads.forEach((thread) => {
				const row = threads.createDiv({ cls: "ll-campaign-row" });
				row.createSpan({ text: thread.name, cls: "ll-campaign-name" });
				row.createSpan({ text: thread.state, cls: "ll-campaign-badge" });
			});
			if (overview.closedThreads > 0) {
				threads.createDiv({
					text: t("views.campaign-closed-threads").replace("{n}", String(overview.closedThreads)),
					cls: "ll-campaign-meta",
				});
			}
		}

		this.entities(root, t("views.campaign-party"), overview.party);
		this.entities(root, t("views.campaign-npcs"), overview.npcs);
		if (overview.archivedNpcs > 0) {
			root.createDiv({
				text: t("views.campaign-archived").replace("{n}", String(overview.archivedNpcs)),
				cls: "ll-campaign-meta",
			});
		}
		this.entities(root, t("views.campaign-locations"), overview.locations);

		if (overview.trackers.length > 0) {
			const trackers = this.section(root, t("views.campaign-trackers"));
			overview.trackers.forEach((tracker) => {
				const row = trackers.createDiv({ cls: "ll-campaign-row" });
				row.createSpan({ text: tracker.name, cls: "ll-campaign-name" });
				row.createSpan({ text: tracker.value, cls: "ll-campaign-badge" });
			});
		}

		if (overview.wealth.length > 0) {
			const wealth = this.section(root, t("views.campaign-wealth"));
			overview.wealth.forEach((purse) => {
				const row = wealth.createDiv({ cls: "ll-campaign-row" });
				row.createSpan({
					text: purse.owner !== "" ? purse.owner : t("views.wealth-unassigned"),
					cls: "ll-campaign-name",
				});
				row.createSpan({
					text: purse.entries.map((e) => `${e.currency} ${e.amount}`).join(" · "),
					cls: "ll-campaign-meta",
				});
			});
		}

		if (overview.inventory.length > 0) {
			const inventory = this.section(root, t("views.campaign-inventory"));
			overview.inventory.forEach((item) => {
				const row = inventory.createDiv({ cls: "ll-campaign-row" });
				row.createSpan({ text: item.name, cls: "ll-campaign-name" });
				if (item.quantity) row.createSpan({ text: item.quantity, cls: "ll-campaign-badge" });
				if (item.properties.length > 0) {
					row.createSpan({ text: item.properties.join(", "), cls: "ll-campaign-meta" });
				}
			});
		}

		return Promise.resolve();
	}

	private section(parent: HTMLElement, title: string): HTMLElement {
		const section = parent.createDiv({ cls: "ll-campaign-section" });
		section.createDiv({ text: title, cls: "ll-campaign-title" });
		return section;
	}

	private entities(parent: HTMLElement, title: string, list: OverviewEntity[]): void {
		if (list.length === 0) return;
		const section = this.section(parent, title);
		list.forEach((entity) => {
			const row = section.createDiv({ cls: "ll-campaign-row" });
			row.createSpan({ text: entity.name, cls: "ll-campaign-name" });
			if (entity.tags.length > 0) {
				row.createSpan({ text: entity.tags.join(", "), cls: "ll-campaign-meta" });
			}
		});
	}

	private openNote(path: string): void {
		const file = this.app.vault.getAbstractFileByPath(path);
		if (file instanceof TFile) {
			void this.app.workspace.getLeaf(false).openFile(file);
		}
	}
}
