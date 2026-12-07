/**
 * Regression tests for the Lonelog v1.7 rules, as a whole session.
 *
 * The scenario is original, but it is built the way the spec's worked examples
 * are: a resources block, a scene, counts that go up and down, a counted foe
 * group, a purse with an owner, rooms, and trackers. Expected values follow
 * from the rules in the core spec (4.1) and the resource, dungeon and combat
 * add-ons. The second block checks that the spellings Appendix E calls
 * deprecated still read as the same state as their v1.7 forms.
 */
jest.mock(
	"obsidian",
	() => ({ EditorSuggest: class {}, PluginSettingTab: class {}, Setting: class {} }),
	{ virtual: true }
);

import { NotationParser } from "../src/utils/parser";

beforeEach(() => NotationParser.clearCache());

const SESSION = [
	"[RESOURCES]",
	"[PC:Mira|HP 9/12|Supply d6]",
	"[Inv:Torch|×2] [Inv:Bolt|×8] [Inv:Elixir|×1]",
	"[Wealth:Mira|Gold 30]",
	"[/RESOURCES]",
	"",
	"S3 *Into the ruin*",
	"[R:1|status:active|Collapsed gate, rubble everywhere|exits:N R2, E R3]",
	"",
	"@ Light a torch and go in",
	"[Inv:Torch|×-1] [Timer:Torchlight 6]",
	"=> Gold glints under the stones. [Wealth:Mira|Gold+12]",
	"",
	"[COMBAT]",
	"[F:Ghouls|×3|HP 4 each|pos:Close]",
	"Rd1",
	"@ Loose a bolt",
	"=> It drops! [F:Ghouls|×2] [Inv:Bolt|×-1]",
	"@(Ghoul) Claws at me",
	"=> Ouch. [PC:Mira|HP-2]",
	"[/COMBAT]",
	"",
	"[Timer:Torchlight-1]",
	"[Clock:Dread 1/4]",
	"[Clock:Dread+1]",
	"[R:1|status:cleared]",
	"[R:2|status:locked|Vault door|exits:S R1]",
	"[R:2|status:+trapped]",
	"[Inv:Elixir|×-1]",
	"[Wealth:Mira|Gold-5]",
].join("\n");

describe("a whole session under the v1.7 rules", () => {
	const parsed = () => NotationParser.parse(SESSION);

	it("counts go up and down and keep their ×", () => {
		const inv = parsed().inventory;
		expect(inv.get("Torch")?.quantity).toBe("×1");
		expect(inv.get("Bolt")?.quantity).toBe("×7");
		expect(inv.get("Elixir")?.quantity).toBe("×0");
	});
	it("a PC's HP keeps its maximum while it is adjusted", () => {
		expect(parsed().pcs.get("Mira")?.tags).toEqual(["HP 7/12", "Supply d6"]);
	});
	it("a purse belongs to its owner and follows set / earn / spend", () => {
		const purse = parsed().wealthByOwner.get("Mira");
		expect(Object.fromEntries(purse?.currencies ?? [])).toEqual({ Gold: "37" });
	});
	it("rooms: a description may contain commas, status replaces or adds, exits are listed", () => {
		const rooms = parsed().rooms;
		expect(rooms.get("1")).toMatchObject({
			status: ["cleared"],
			description: "Collapsed gate, rubble everywhere",
			exits: ["N R2", "E R3"],
		});
		expect(rooms.get("2")).toMatchObject({
			status: ["locked", "trapped"],
			description: "Vault door",
			exits: ["S R1"],
		});
	});
	it("a counted foe group: the count is replaced, the other stats are kept", () => {
		const ghouls = parsed().combat[0]?.combatants.get("Ghouls");
		expect(ghouls?.stats).toEqual(["×2", "HP 4 each", "pos:Close"]);
	});
	it("trackers: a timer counts down, a clock advances", () => {
		const progress = parsed().progress.map((p) => `${p.type}:${p.name}:${p.current}${p.max !== undefined ? "/" + p.max : ""}`);
		expect(progress).toEqual(["clock:Dread:2/4", "timer:Torchlight:5"]);
	});
});

describe("deprecated spellings (Appendix E) read as the same state as their v1.7 forms", () => {
	const same = <T,>(oldForm: string, newForm: string, pick: (p: ReturnType<typeof NotationParser.parse>) => T) => {
		NotationParser.clearCache();
		const a = pick(NotationParser.parse(oldForm));
		NotationParser.clearCache();
		const b = pick(NotationParser.parse(newForm));
		return [a, b] as const;
	};

	it("a thread restated with a new state, and Open>Closed", () => {
		const [a, b] = same("[Thread:Escape|Open]\n[Thread:Escape|Closed]", "[Thread:Escape|Open]\n[Thread:Escape|Open>Closed]", (p) => p.threads.get("Escape")?.state);
		expect(a).toBe("Closed");
		expect(b).toBe("Closed");
	});
	it("arithmetic on the name, and the value form", () => {
		const [a, b] = same("[Inv:Torch|3]\n[Inv:Torch-1]", "[Inv:Torch|×3]\n[Inv:Torch|×-1]", (p) => Number((p.inventory.get("Torch")?.quantity ?? "").replace("×", "")));
		expect(a).toBe(2);
		expect(b).toBe(2);
	});
	it("a tag with no name, and the owner form", () => {
		const [a, b] = same("[Wealth:Gold 45]\n[Wealth:Gold+15]", "[Wealth:Kael|Gold 45]\n[Wealth:Kael|Gold+15]", (p) => p.wealth.get("Gold"));
		expect(a).toBe("60");
		expect(b).toBe("60");
	});
	it("a room whose fields depend on position, and the same room with named fields", () => {
		const [a, b] = same("[R:3|cleared|library]", "[R:3|status:cleared|library]", (p) => {
			const room = p.rooms.get("3");
			return [room?.status, room?.description];
		});
		expect(a).toEqual([["cleared"], "library"]);
		expect(b).toEqual([["cleared"], "library"]);
	});
	it("[E:Name X/Y] reads as a clock", () => {
		const [a, b] = same("[E:Doom 1/4]", "[Clock:Doom 1/4]", (p) => p.progress.map((x) => [x.type, x.name, x.current, x.max]));
		expect(a).toEqual([["clock", "Doom", 1, 4]]);
		expect(b).toEqual(a);
	});
	it("`->` inside a tag changes a value just as `>` does", () => {
		const [a, b] = same("[N:Jonah|friendly]\n[N:Jonah|friendly->hostile]", "[N:Jonah|friendly]\n[N:Jonah|friendly>hostile]", (p) => p.npcs.get("Jonah")?.tags);
		expect(a).toEqual(["hostile"]);
		expect(b).toEqual(["hostile"]);
	});
});
