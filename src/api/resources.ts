import type { TFile } from "obsidian";
import { NotationParser, type ParsedElements, type ParsedItem } from "../utils/parser";
import { mutateMarkdownFile, readMarkdownFile } from "./files";
import { VIEW_TYPES } from "./info";
import { appendLine, findLastMatch, mapValuesToArray } from "./text";
import type {
	ApiContext,
	LonelogApi,
	LonelogApiInventoryDeltaInput,
	LonelogApiInventoryMoveInput,
	LonelogApiInventoryPropertyMutationInput,
	LonelogApiInventoryTagInput,
	LonelogApiMutationResult,
	LonelogApiWealthCurrencyInput,
	LonelogApiWealthOwnerEntry,
	LonelogApiWealthTagInput,
} from "./types";

function serializeInventoryTag(input: LonelogApiInventoryTagInput): string {
	if (input.slotParent) {
		const slotQuantity = input.quantity === undefined ? "" : Number(input.quantity) > 1 ? `×${String(input.quantity)}` : "";
		const slotItem = `${input.name}${slotQuantity}`;
		const parts = [`[Inv:${input.slotParent}|${slotItem}`];
		for (const property of input.properties ?? []) parts.push(`|${property}`);
		parts.push("]");
		return parts.join("");
	}

	const parts = [`[Inv:${input.name}`];
	if (input.quantity !== undefined) parts.push(`|${String(input.quantity)}`);
	for (const property of input.properties ?? []) parts.push(`|${property}`);
	parts.push("]");
	return parts.join("");
}

function serializeInventoryDeltaTag(input: LonelogApiInventoryDeltaInput): string {
	const signedDelta = input.delta >= 0 ? `+${input.delta}` : `${input.delta}`;
	return `[Inv:${input.name}${signedDelta}]`;
}

function serializeInventoryPropertyTag(input: LonelogApiInventoryPropertyMutationInput): string {
	const mutations = [
		...(input.add ?? []).map((value) => `+${value}`),
		...(input.remove ?? []).map((value) => `-${value}`),
		...(input.replace ?? []).map((value) => `${value.from}->${value.to}`),
	];
	return `[Inv:${input.name}||${mutations.join("|")}]`;
}

function currenciesToRecord(currencies: Map<string, string>): Record<string, string> {
	return Object.fromEntries(currencies.entries());
}

function serializeWealthTag(input: LonelogApiWealthTagInput): string {
	const currencyEntries: Array<[string, string | number]> = Object.entries(input.currencies);
	const entries = currencyEntries.map(([currency, amount]) => `${currency} ${String(amount)}`);
	const owner = input.owner?.trim();
	return `[Wealth:${(owner ? [owner, ...entries] : entries).join("|")}]`;
}

export function wealthByOwnerToArray(purses: ParsedElements["wealthByOwner"]): LonelogApiWealthOwnerEntry[] {
	return Array.from(purses.entries()).flatMap(([owner, purse]) =>
		Array.from(purse.currencies.entries()).map(([currency, amount]) => ({ owner, currency, amount }))
	);
}

function upsertWealthInContent(content: string, input: LonelogApiWealthCurrencyInput): LonelogApiMutationResult<string> {
	const wealthRegex = /\[#?Wealth:([^\]]+)\]/g;
	const parsed = NotationParser.parse(content);

	// Each owner has their own purse, so only that purse is read and rewritten.
	// With no owner given, the purse of the last wealth tag keeps its owner, so
	// a tag such as [Wealth:Kael|Gold 45] never loses its name or takes in
	// someone else's money.
	const anyTag = findLastMatch(content, wealthRegex);
	const owner = input.owner?.trim() ?? (anyTag ? NotationParser.wealthTagOwner(anyTag[1] ?? "") : "");

	let lastMatch: RegExpExecArray | null = null;
	wealthRegex.lastIndex = 0;
	let candidate: RegExpExecArray | null;
	while ((candidate = wealthRegex.exec(content)) !== null) {
		if (NotationParser.wealthTagOwner(candidate[1] ?? "") === owner) lastMatch = candidate;
	}

	// An owner-less tag in a log with a single named owner is that owner's purse.
	const purses = parsed.wealthByOwner;
	const onlyPurse = owner === "" && purses.size === 1 ? Array.from(purses.values())[0] : undefined;
	const purse = purses.get(owner) ?? onlyPurse;
	const nextWealth = new Map<string, string>(purse?.currencies ?? []);
	nextWealth.set(input.currency, String(input.amount));

	const tag = serializeWealthTag({
		owner: owner || undefined,
		currencies: currenciesToRecord(nextWealth),
	});

	if (!lastMatch) {
		return {
			content: appendLine(content, tag),
			value: tag,
			updated: false,
			inserted: true,
		};
	}

	const nextContent = `${content.slice(0, lastMatch.index)}${tag}${content.slice(lastMatch.index + lastMatch[0].length)}`;
	return {
		content: nextContent,
		value: tag,
		updated: true,
		inserted: false,
	};
}

export function createResourcesApi({ host, events }: ApiContext): LonelogApi["resources"] {
	const resources: LonelogApi["resources"] = {
		parseContent(content: string): {
			inventory: ParsedElements["inventory"];
			wealth: ParsedElements["wealth"];
			wealthByOwner: ParsedElements["wealthByOwner"];
		} {
			const parsed = NotationParser.parse(content);
			return {
				inventory: parsed.inventory,
				wealth: parsed.wealth,
				wealthByOwner: parsed.wealthByOwner,
			};
		},
		async parseFile(file: TFile): Promise<{
			inventory: ParsedElements["inventory"];
			wealth: ParsedElements["wealth"];
			wealthByOwner: ParsedElements["wealthByOwner"];
		}> {
			const content = await readMarkdownFile(host, file);
			const parsed = NotationParser.parse(content);
			return {
				inventory: parsed.inventory,
				wealth: parsed.wealth,
				wealthByOwner: parsed.wealthByOwner,
			};
		},
		listInventory(content: string): ParsedItem[] {
			return mapValuesToArray(NotationParser.parse(content).inventory);
		},
		getInventoryItem(content: string, name: string): ParsedItem | null {
			return NotationParser.parse(content).inventory.get(name) ?? null;
		},
		listWealth(content: string): Array<{ currency: string; amount: string }> {
			return Array.from(NotationParser.parse(content).wealth.entries()).map(([currency, amount]) => ({
				currency,
				amount,
			}));
		},
		listWealthByOwner(content: string): LonelogApiWealthOwnerEntry[] {
			return wealthByOwnerToArray(NotationParser.parse(content).wealthByOwner);
		},
		isEnabled(): boolean {
			return host.settings.enableResourceAddon;
		},
		openView(): Promise<void> {
			return host.activateView(VIEW_TYPES.resources);
		},
		serialize: {
			inventoryTag(input: LonelogApiInventoryTagInput): string {
				return serializeInventoryTag(input);
			},
			wealthTag(input: LonelogApiWealthTagInput): string {
				return serializeWealthTag(input);
			},
			inventoryDeltaTag(input: LonelogApiInventoryDeltaInput): string {
				return serializeInventoryDeltaTag(input);
			},
			inventoryPropertyTag(input: LonelogApiInventoryPropertyMutationInput): string {
				return serializeInventoryPropertyTag(input);
			},
		},
		mutate: {
			appendInventoryToContent(content: string, input: LonelogApiInventoryTagInput): LonelogApiMutationResult<string> {
				const tag = serializeInventoryTag(input);
				const result = {
					content: appendLine(content, tag),
					value: tag,
					updated: false,
					inserted: true,
				};
				events.trigger("resources-inventory-appended", {
					target: "content",
					tag,
					input,
				});
				return result;
			},
			async appendInventoryToFile(file: TFile, input: LonelogApiInventoryTagInput): Promise<LonelogApiMutationResult<string>> {
				const result = await mutateMarkdownFile(host, file, (content) => {
					const tag = serializeInventoryTag(input);
					return { content: appendLine(content, tag), value: tag, updated: false, inserted: true };
				});
				events.trigger("resources-inventory-appended", {
					target: "file",
					file,
					tag: result.value,
					input,
				});
				return result;
			},
			setInventoryItemInContent(content: string, input: LonelogApiInventoryTagInput): LonelogApiMutationResult<string> {
				const tag = serializeInventoryTag(input);
				const result = {
					content: appendLine(content, tag),
					value: tag,
					updated: false,
					inserted: true,
				};
				events.trigger("resources-inventory-mutated", {
					target: "content",
					tag,
					action: "set",
				});
				return result;
			},
			async setInventoryItemInFile(file: TFile, input: LonelogApiInventoryTagInput): Promise<LonelogApiMutationResult<string>> {
				const result = await mutateMarkdownFile(host, file, (content) =>
					resources.mutate.setInventoryItemInContent(content, input)
				);
				events.trigger("resources-inventory-mutated", {
					target: "file",
					file,
					tag: result.value,
					action: "set",
				});
				return result;
			},
			adjustInventoryItemInContent(content: string, input: LonelogApiInventoryDeltaInput): LonelogApiMutationResult<string> {
				const tag = serializeInventoryDeltaTag(input);
				const result = {
					content: appendLine(content, tag),
					value: tag,
					updated: false,
					inserted: true,
				};
				events.trigger("resources-inventory-mutated", {
					target: "content",
					tag,
					action: "delta",
				});
				return result;
			},
			async adjustInventoryItemInFile(file: TFile, input: LonelogApiInventoryDeltaInput): Promise<LonelogApiMutationResult<string>> {
				const result = await mutateMarkdownFile(host, file, (content) =>
					resources.mutate.adjustInventoryItemInContent(content, input)
				);
				events.trigger("resources-inventory-mutated", {
					target: "file",
					file,
					tag: result.value,
					action: "delta",
				});
				return result;
			},
			updateInventoryPropertiesInContent(content: string, input: LonelogApiInventoryPropertyMutationInput): LonelogApiMutationResult<string> {
				const tag = serializeInventoryPropertyTag(input);
				const result = {
					content: appendLine(content, tag),
					value: tag,
					updated: false,
					inserted: true,
				};
				events.trigger("resources-inventory-mutated", {
					target: "content",
					tag,
					action: "properties",
				});
				return result;
			},
			async updateInventoryPropertiesInFile(file: TFile, input: LonelogApiInventoryPropertyMutationInput): Promise<LonelogApiMutationResult<string>> {
				const result = await mutateMarkdownFile(host, file, (content) =>
					resources.mutate.updateInventoryPropertiesInContent(content, input)
				);
				events.trigger("resources-inventory-mutated", {
					target: "file",
					file,
					tag: result.value,
					action: "properties",
				});
				return result;
			},
			moveInventoryItemInContent(content: string, input: LonelogApiInventoryMoveInput): LonelogApiMutationResult<string> {
				const destinationTag = serializeInventoryTag({
					name: input.name,
					quantity: input.quantity ?? 1,
					properties: input.properties,
					slotParent: input.toSlot,
				});
				const removalTag = `[Inv:${input.fromSlot}|-${input.name}]`;
				const block = `${removalTag}\n${destinationTag}`;
				const result = {
					content: appendLine(content, block),
					value: block,
					updated: false,
					inserted: true,
				};
				events.trigger("resources-inventory-mutated", {
					target: "content",
					tag: block,
					action: "move",
				});
				return result;
			},
			async moveInventoryItemInFile(file: TFile, input: LonelogApiInventoryMoveInput): Promise<LonelogApiMutationResult<string>> {
				const result = await mutateMarkdownFile(host, file, (content) =>
					resources.mutate.moveInventoryItemInContent(content, input)
				);
				events.trigger("resources-inventory-mutated", {
					target: "file",
					file,
					tag: result.value,
					action: "move",
				});
				return result;
			},
			upsertWealthInContent(content: string, input: LonelogApiWealthCurrencyInput): LonelogApiMutationResult<string> {
				const result = upsertWealthInContent(content, input);
				events.trigger("resources-wealth-upserted", {
					target: "content",
					tag: result.value,
					updated: result.updated,
					inserted: result.inserted,
					input,
				});
				return result;
			},
			async upsertWealthInFile(file: TFile, input: LonelogApiWealthCurrencyInput): Promise<LonelogApiMutationResult<string>> {
				const result = await mutateMarkdownFile(host, file, (content) =>
					upsertWealthInContent(content, input)
				);
				events.trigger("resources-wealth-upserted", {
					target: "file",
					file,
					tag: result.value,
					updated: result.updated,
					inserted: result.inserted,
					input,
				});
				return result;
			},
		},
	};
	return resources;
}
