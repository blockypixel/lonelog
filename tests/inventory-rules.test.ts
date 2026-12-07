jest.mock(
	"obsidian",
	() => ({
		EditorSuggest: class {},
		PluginSettingTab: class {},
		Setting: class {},
	}),
	{ virtual: true }
);

import { LibraryIndex, setActiveLibrary, type LibraryFile } from "../src/library/library-index";
import { NotationParser, type ParserOptions } from "../src/utils/parser";

class FakeVault {
	constructor(private files: Record<string, string>) {}
	getMarkdownFiles(): LibraryFile[] {
		return Object.keys(this.files).map((path) => ({ path, extension: "md" }));
	}
	async cachedRead(file: LibraryFile): Promise<string> {
		return this.files[file.path] ?? "";
	}
}

const LIB: ParserOptions = { useLibrary: true };
const parse = (content: string, options?: ParserOptions) => NotationParser.parse(content, options);
const item = (content: string, name: string, options?: ParserOptions) => parse(content, options).inventory.get(name);

async function useLibrary(files: Record<string, string>) {
	const index = new LibraryIndex(new FakeVault(files), "Library");
	await index.rebuild();
	setActiveLibrary(index);
	return index;
}

beforeEach(() => NotationParser.clearCache());
afterEach(() => setActiveLibrary(null));

describe("counts written the spec way (×N)", () => {
	it("×N sets the count and keeps the × when displayed", () => {
		expect(item("[Inv:Torch|×3]", "Torch")?.quantity).toBe("×3");
	});
	it("×-1 and ×+2 adjust it", () => {
		expect(item("[Inv:Torch|×3]\n[Inv:Torch|×-1]", "Torch")?.quantity).toBe("×2");
		expect(item("[Inv:Torch|×3]\n[Inv:Torch|×+2]", "Torch")?.quantity).toBe("×5");
		expect(item("[Inv:Torch|×3]\n[Inv:Torch|×-1]\n[Inv:Torch|×-1]", "Torch")?.quantity).toBe("×1");
	});
	it("×1 sets, ×0 empties", () => {
		expect(item("[Inv:Torch|×3]\n[Inv:Torch|×1]", "Torch")?.quantity).toBe("×1");
		expect(item("[Inv:Healing Potion|×2]\n[Inv:Healing Potion|×0]", "Healing Potion")?.quantity).toBe("×0");
	});
	it("×3>1, ×3→1 and ×3->1 set it, showing the old value", () => {
		expect(item("[Inv:Torch|×3>1]", "Torch")?.quantity).toBe("×1");
		expect(item("[Inv:Torch|×3→2]", "Torch")?.quantity).toBe("×2");
		expect(item("[Inv:Arrow|×12]\n[Inv:Arrow|×12->11]", "Arrow")?.quantity).toBe("×11");
	});
	it("mixes with the name shorthand [Inv:Torch-1]", () => {
		expect(item("[Inv:Torch|×4]\n[Inv:Torch-1]", "Torch")?.quantity).toBe("×3");
	});
	it("the count is kept apart from the properties", () => {
		const rope = item("[Inv:Rope|×1|50ft]", "Rope");
		expect(rope?.quantity).toBe("×1");
		expect(rope?.properties).toEqual(["50ft"]);
	});
	it("handles several items on one line, like the spec's loot example", () => {
		const inv = parse("=> [Inv:Torch|×4] [Inv:Rope|×1|50ft] [Inv:Gold|×25]").inventory;
		expect([...inv.values()].map((i) => `${i.name}:${i.quantity}`)).toEqual(["Torch:×4", "Rope:×1", "Gold:×25"]);
	});
});

describe("counts written the older way keep working", () => {
	it("plain numbers, signed deltas, arrows and the name shorthand", () => {
		expect(item("[Inv:Torch|3]", "Torch")?.quantity).toBe("3");
		expect(item("[Inv:Torch|3]\n[Inv:Torch|-1]", "Torch")?.quantity).toBe("2");
		expect(item("[Inv:Torch|3]\n[Inv:Torch|3->1]", "Torch")?.quantity).toBe("1");
		expect(item("[Inv:Torch|3]\n[Inv:Torch-1]", "Torch")?.quantity).toBe("2");
	});
	it("`unique` and `quest` on a first mention stay in the quantity slot", () => {
		expect(item("[Inv:Skeleton Key|unique]", "Skeleton Key")?.quantity).toBe("unique");
		expect(item("[Inv:Compass|quest]", "Compass")?.quantity).toBe("quest");
	});
	it("the API's empty-count form [Inv:Torch||+lit|-wet] still edits properties only", () => {
		const torch = item("[Inv:Torch|3|wet]\n[Inv:Torch||+lit|-wet]", "Torch");
		expect(torch?.quantity).toBe("3");
		expect(torch?.properties).toEqual(["lit"]);
	});
});

describe("item properties follow the core rules (count optional)", () => {
	it("old>new replaces one property", () => {
		expect(item("[Inv:Short Sword|×1|rusty]\n[Inv:Short Sword|rusty>repaired]", "Short Sword")?.properties).toEqual(["repaired"]);
	});
	it("a plain word on a known item adds a property and leaves the count alone", () => {
		const sword = item("[Inv:Short Sword|×1|rusty]\n[Inv:Short Sword|enchanted]", "Short Sword");
		expect(sword?.properties).toEqual(["rusty", "enchanted"]);
		expect(sword?.quantity).toBe("×1");
	});
	it("-x removes and a new one can be added in the same tag", () => {
		expect(item("[Inv:Short Sword|×1|rusty]\n[Inv:Short Sword|-rusty|sharpened]", "Short Sword")?.properties).toEqual(["sharpened"]);
	});
	it("where: and owner: are categories, so moving an item replaces its place", () => {
		const torches = item(
			"[Inv:Spare Torches|×6|where:base camp]\n[Inv:Spare Torches|where:cave mouth]\n[Inv:Spare Torches|where:carried]",
			"Spare Torches"
		);
		expect(torches?.properties).toEqual(["where:carried"]);
		expect(torches?.quantity).toBe("×6");
		expect(item("[Inv:Rope|×1|50ft|owner:Party]", "Rope")?.properties).toEqual(["50ft", "owner:Party"]);
	});
	it("charges-1 spends one of charges N/M", () => {
		const wand = item("[Inv:Wand|×1|charges 2/5]\n[Inv:Wand|charges-1]\n[Inv:Wand|charges-1]", "Wand");
		expect(wand?.properties).toEqual(["charges 0/5"]);
		expect(wand?.quantity).toBe("×1");
	});
	it("identifying an item: unknown>Ward of the Dead|identified", () => {
		const amulet = item(
			"[Inv:Bone Amulet|×1|unknown|magical?]\n[#Inv:Bone Amulet]\n[Inv:Bone Amulet|unknown>Ward of the Dead|identified]",
			"Bone Amulet"
		);
		expect(amulet?.properties).toEqual(["Ward of the Dead", "magical?", "identified"]);
	});
	it("a first mention applies the rules too (+x is just x, -x has nothing to remove)", () => {
		expect(item("[Inv:Short Sword|×1|+sharp|-rusty]", "Short Sword")?.properties).toEqual(["sharp"]);
	});
	it("a reference tag does not change the item", () => {
		expect(item("[Inv:Bone Amulet|×1|unknown]\n[#Inv:Bone Amulet]", "Bone Amulet")?.properties).toEqual(["unknown"]);
	});
	it("containers listed as a property stay one property", () => {
		expect(item("[Inv:Adventuring Kit|×1|contains: rope, pitons, torch×2]", "Adventuring Kit")?.properties).toEqual([
			"contains: rope, pitons, torch×2",
		]);
	});
});

describe("a first mention without a count (the count is optional)", () => {
	// A property change is recognised by how it is written, so these work even
	// when the log has not introduced the item yet.
	it("a category is a property, not a quantity", () => {
		const torches = item("[Inv:Spare Torches|where:cave mouth]", "Spare Torches");
		expect(torches?.quantity).toBe("");
		expect(torches?.properties).toEqual(["where:cave mouth"]);
	});
	it("old>new, a labelled number and a contains: list are properties", () => {
		expect(item("[Inv:Short Sword|rusty>repaired]", "Short Sword")).toMatchObject({ quantity: "", properties: ["repaired"] });
		expect(item("[Inv:Wand|charges 2/5]", "Wand")).toMatchObject({ quantity: "", properties: ["charges 2/5"] });
		expect(item("[Inv:Quiver|contains: arrow×15]", "Quiver")).toMatchObject({ quantity: "", properties: ["contains: arrow×15"] });
	});
	it("+x adds the property and -x has nothing to remove", () => {
		expect(item("[Inv:Lantern|+lit]", "Lantern")).toMatchObject({ quantity: "", properties: ["lit"] });
		expect(item("[Inv:Lantern|-broken]", "Lantern")).toMatchObject({ quantity: "", properties: [] });
	});
	it("a plain word is still the quantity on a first mention (legacy)", () => {
		expect(item("[Inv:Bone Amulet|unknown|magical?]", "Bone Amulet")).toMatchObject({
			quantity: "unknown",
			properties: ["magical?"],
		});
	});
});

describe("slots and containers are unaffected", () => {
	it("slot items and bundles still parse", () => {
		const inv = parse("[Inv:Slot 1|Short Sword]\n[Inv:Backpack 1|Torch×6]\n[Inv:Torch-1]").inventory;
		expect(inv.get("Short Sword")?.slotParent).toBe("Slot 1");
		// A bundle in a slot is its own sub-item, and a delta finds it.
		expect(inv.get("Torch")).toMatchObject({ quantity: "5", slotParent: "Backpack 1" });
	});
});

describe("items from the shared library", () => {
	const GEAR = {
		"Library/gear.md": "[Inv:Healing Potion|×2|magical|restores d8 HP]\n[Inv:Rope|×1|50ft]\n[Inv:Skeleton Key|unique]",
	};

	it("a note starts from the library's count and properties", async () => {
		await useLibrary(GEAR);
		const potion = item("[Inv:Healing Potion|×-1]", "Healing Potion", LIB);
		expect(potion).toMatchObject({ quantity: "×1", properties: ["magical", "restores d8 HP"], fromLibrary: true });
	});
	it("a bare reference shows the library item", async () => {
		await useLibrary(GEAR);
		expect(item("[#Inv:Rope]", "Rope", LIB)).toMatchObject({ quantity: "×1", properties: ["50ft"] });
	});
	it("a note's count or properties change what the library says", async () => {
		await useLibrary(GEAR);
		expect(item("[Inv:Healing Potion|×5]", "Healing Potion", LIB)?.quantity).toBe("×5");
		expect(item("[Inv:Rope|50ft>frayed]", "Rope", LIB)?.properties).toEqual(["frayed"]);
		expect(item("[Inv:Rope|enchanted]", "Rope", LIB)?.properties).toEqual(["50ft", "enchanted"]);
		expect(item("[Inv:Healing Potion|-magical]", "Healing Potion", LIB)?.properties).toEqual(["restores d8 HP"]);
	});
	it("adjustments keep accumulating from the library's count", async () => {
		await useLibrary(GEAR);
		expect(item("[Inv:Healing Potion|×-1]\n[Inv:Healing Potion|×+3]", "Healing Potion", LIB)?.quantity).toBe("×4");
	});
	it("keeps `unique` where it always was: the quantity", async () => {
		await useLibrary(GEAR);
		expect(item("[#Inv:Skeleton Key]", "Skeleton Key", LIB)?.quantity).toBe("unique");
	});
	it("does not seed an item the note already tracks inside a container", async () => {
		await useLibrary({ "Library/gear.md": "[Inv:Torch|×9]" });
		const inv = parse("[Inv:Backpack 1|Torch×6]\n[Inv:Torch-1]", LIB).inventory;
		expect(inv.get("Torch")).toMatchObject({ quantity: "5", slotParent: "Backpack 1" });
		expect(inv.get("Torch")?.fromLibrary).toBeUndefined();
	});
	it("ignores slot layouts in a library file, and is off without useLibrary", async () => {
		const index = await useLibrary({ "Library/gear.md": "[Inv:Slot 1|Short Sword]\n[Inv:Rope|×1]" });
		expect(index.list("item").map((e) => e.name)).toEqual(["Rope"]);
		expect(item("[#Inv:Rope]", "Rope")?.fromLibrary).toBeUndefined();
	});
	it("each note starts from the library again", async () => {
		const index = await useLibrary(GEAR);
		item("[Inv:Healing Potion|×-2]", "Healing Potion", LIB);
		NotationParser.clearCache();
		expect(item("[#Inv:Healing Potion]", "Healing Potion", LIB)?.quantity).toBe("×2");
		expect(index.getBase("item", "Healing Potion")?.quantity).toBe("×2");
	});
});
