import { MAX_DICE, DiceRoller } from "../src/utils/dice-roller";
import { AdvancedDiceRoller } from "../src/utils/advanced-dice-roller";
import { RollManager } from "../src/utils/roll-manager";
import { findRenderedLine, rollAtLine } from "../src/utils/line-edits";
import type { LonelogSettings } from "../src/settings";

const settings = (advanced: boolean) =>
	({ enableDiceNotationAddon: advanced, diceDetailMode: false }) as LonelogSettings;
const roll = (line: string, advanced = false) => RollManager.processLine(line, settings(advanced), new Map());

describe.each([["standard", false], ["advanced", true]] as const)("%s roller", (_name, advanced) => {
	const roller = advanced ? AdvancedDiceRoller : DiceRoller;

	it("refuses a huge number of dice without rolling them", () => {
		expect(roller.roll("9999999999d6")).toBeNull();
		expect(roller.roll(`${MAX_DICE}d6 + 1d6`)).toBeNull();
		expect(roller.roll(`${MAX_DICE}d6`)?.rolls).toHaveLength(MAX_DICE);
		expect(roll("d: 9999999999d6", advanced)).toBe("d: 9999999999d6");
	});

	it("keeps the closing bracket of a result in brackets", () => {
		expect(roll("? Raining? (d6=6)", advanced)).toMatch(/^\? Raining\? \(d6=[1-6]\)$/);
		expect(roll("? Raining? (d6=6) -> No", advanced)).toMatch(/^\? Raining\? \(d6=[1-6]\) -> No$/);
	});

	it.each([[">", "S"], ["<", "F"]])("reads d20%s0 as a comparison", (operator, flag) => {
		expect(roll(`d: d20${operator}0`, advanced)).toMatch(new RegExp(`^d: d20${operator}0=([1-9]|1\\d|20) ${flag}$`));
	});

	it("keeps the target when re-rolling", () => {
		expect(roll("d: 2d6>=1=5 S", advanced)).toMatch(/^d: 2d6>=1=\d+ S$/);
	});

	it("does not add numbers from the words around the dice", () => {
		expect(roller.roll("Do the 100 guards notice? (1d1")?.total).toBe(1);
		expect(roller.roll("Stealth - 1d1")?.total).toBe(1);
		expect(roller.roll("3 + 1d1 - 2")?.total).toBe(2);
		expect(roller.roll("2d1 3d1")?.total).toBe(5);
	});

	it.each(["? Are there 3 guards?", "    HP: 12", "  note: arrived at 10"])("leaves %j alone", (line) => {
		expect(roll(line, advanced)).toBe(line);
		expect(DiceRoller.canRoll(DiceRoller.extractNotation(line) ?? "")).toBe(false);
	});

	it("keeps a consequence on the same line", () => {
		expect(roll("d: 2d6=7 => The door opens", advanced)).toMatch(/^d: 2d6=\d+ => The door opens$/);
	});
});

describe("advanced notation", () => {
	it("still keeps, drops and explodes", () => {
		expect(AdvancedDiceRoller.roll("4d1kh3")?.total).toBe(3);
		expect(AdvancedDiceRoller.roll("4d1dl1+2")?.total).toBe(5);
		expect(roll("d: 4d6!=15", true)).toMatch(/^d: 4d6!=\d+$/);
	});
});

describe("canRoll", () => {
	it("does not roll", () => {
		const random = jest.spyOn(Math, "random");
		expect(DiceRoller.canRoll("2d6 + 1")).toBe(true);
		expect(random).not.toHaveBeenCalled();
		random.mockRestore();
	});
});

describe("reading-mode line edits", () => {
	it("finds the line that was clicked, past list and quote markers", () => {
		const note = "Intro\n- d: 2d6\n- [ ] d: 1d8\n> d: 1d4\nd: 1d10";
		expect(findRenderedLine(note, 1, 4, "d: 1d8")).toBe(2);
		expect(findRenderedLine(note, 1, 4, "d: 1d4")).toBe(3);
		expect(findRenderedLine(note, 1, 4, "d: 1d12")).toBe(-1);
		expect(findRenderedLine(note, 1, 3, "d: 1d10")).toBe(-1);
		expect(findRenderedLine("d: 2d6\nd: 2d6", 0, 1, "d: 2d6", 1)).toBe(1);
	});

	it("rolls only that line", () => {
		expect(rollAtLine("d: 2d6\nd: 1d8", 1, settings(false))).toMatch(/^d: 2d6\nd: 1d8=[1-8]$/);
	});

	it("rolls the lines under a gen: header", () => {
		expect(rollAtLine("gen: Guard\n  Mood: 1d1\nd: 1d1", 0, settings(false))).toBe("gen: Guard\n  Mood: 1d1=1\nd: 1d1");
	});
});
