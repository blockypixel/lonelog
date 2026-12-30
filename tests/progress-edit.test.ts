import { NotationParser } from "../src/utils/parser";
import { adjustProgress } from "../src/utils/progress-edit";

/** Press + or - on a tracker, the way the panel does: with the tracker as the parser reads it. */
function press(content: string, name: string, delta = 1): string {
	const tracker = NotationParser.parse(content).progress.find((p) => p.name === name);
	if (!tracker) throw new Error(`No tracker called ${name}`);
	return adjustProgress(content, tracker, delta);
}

describe("adjustProgress", () => {
	it("changes the tracker that was pressed when a line holds several", () => {
		expect(press("[E:Alarm 1/6] [E:Ritual 4/6]", "Ritual")).toBe("[E:Alarm 1/6] [E:Ritual 5/6]");
		expect(press("[Timer:Torch 3] [Timer:Air 9]", "Air", -1)).toBe("[Timer:Torch 3] [Timer:Air 8]");
		expect(press("[Clock:Ritual 1/6] [Track:Ritual 2/8]", "Ritual")).toBe("[Clock:Ritual 2/6] [Track:Ritual 2/8]");
	});

	it.each([
		["[Clock:Ritual 2/6]", "[Clock:Ritual 3/6]"],
		["[E:Ritual 2/6->3/6]", "[E:Ritual 2/6->4/6]"],
		["[Track:Ritual 1.5/10]", "[Track:Ritual 2.5/10]"],
		["[Track:Ritual 4]", "[Track:Ritual 5]"],
		["[Timer:Ritual 3 -> 2]", "[Timer:Ritual 3 -> 3]"],
		["[Clock:Ritual 2/6]\n=> [Clock:Ritual+1]", "[Clock:Ritual 2/6]\n=> [Clock:Ritual+2]"],
		["[Clock:Ritual 2/6]\n=> [#Clock:Ritual -1]", "[Clock:Ritual 2/6]\n=> [#Clock:Ritual +0]"],
		["[Clock:Ritual 2/6]\nsee [#Clock:Ritual]", "[Clock:Ritual 3/6]\nsee [#Clock:Ritual]"],
	])("adds one to %j", (before, after) => {
		const value = (content: string) => NotationParser.parse(content).progress[0]?.current ?? NaN;
		expect(press(before, "Ritual")).toBe(after);
		expect(value(after)).toBe(value(before) + 1);
	});

	it("never goes below zero", () => {
		expect(press("[Clock:Ritual 0/6]", "Ritual", -1)).toBe("[Clock:Ritual 0/6]");
	});

	it("records a change to a tracker the note only mentions", () => {
		const carried = { type: "clock" as const, name: "Ritual", current: 3 };
		expect(adjustProgress("see [Clock:Ritual]", carried, 1)).toBe("see [Clock:Ritual+1]");
	});

	it("leaves the note alone when the tracker is gone", () => {
		expect(adjustProgress("[Clock:Other 1/6]", { type: "clock", name: "Ritual", current: 3 }, 1)).toBe("[Clock:Other 1/6]");
	});
});
