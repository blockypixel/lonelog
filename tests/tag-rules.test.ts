import { applyTagChanges, splitTagBody, tagKey } from "../src/utils/tag-rules";

const apply = (existing: string[], ...changes: string[]) => applyTagChanges(existing, changes);

describe("rule 1: plain values add up", () => {
	it("adds, keeps what was there, and ignores duplicates", () => {
		expect(apply(["friendly", "injured"], "captured")).toEqual(["friendly", "injured", "captured"]);
		expect(apply(["friendly"], "friendly")).toEqual(["friendly"]);
	});
	it("a leading + means the same as no +", () => {
		expect(apply(["friendly"], "+captured")).toEqual(apply(["friendly"], "captured"));
	});
	it("-value removes, case-insensitively, and is a no-op when absent", () => {
		expect(apply(["friendly", "injured"], "-injured")).toEqual(["friendly"]);
		expect(apply(["friendly", "Injured"], "-injured")).toEqual(["friendly"]);
		expect(apply(["friendly"], "-nothing")).toEqual(["friendly"]);
	});
	it("old>new replaces in place; -> and → mean the same", () => {
		expect(apply(["friendly", "tall"], "friendly>hostile")).toEqual(["hostile", "tall"]);
		expect(apply(["friendly", "tall"], "friendly->hostile")).toEqual(["hostile", "tall"]);
		expect(apply(["friendly", "tall"], "friendly→hostile")).toEqual(["hostile", "tall"]);
	});
	it("old>new just adds the new value when the old one is absent", () => {
		expect(apply(["tall"], "friendly>hostile")).toEqual(["tall", "hostile"]);
	});
	it("applies several changes in order", () => {
		expect(apply(["friendly"], "+wounded", "-friendly", "dead")).toEqual(["wounded", "dead"]);
	});
	it("does not mutate its input", () => {
		const existing = ["friendly"];
		apply(existing, "dead", "-friendly");
		expect(existing).toEqual(["friendly"]);
	});
});

describe("rule 2: a category holds one state", () => {
	it("category:value replaces what the category held", () => {
		expect(apply(["status:alert", "tall"], "status:unconscious")).toEqual(["status:unconscious", "tall"]);
	});
	it("adds the category when it is new", () => {
		expect(apply(["tall"], "mood:calm")).toEqual(["tall", "mood:calm"]);
	});
	it("matches the category case-insensitively and keeps the spacing style", () => {
		expect(apply(["Status: alert"], "status:down")).toEqual(["Status: down"]);
	});
	it("rewrites a list", () => {
		expect(apply(["trait:friendly,curious"], "trait:bold,rash")).toEqual(["trait:bold,rash"]);
	});
	it("adds and removes single entries with + and -", () => {
		expect(apply(["trait:friendly,curious"], "trait:+reckless")).toEqual(["trait:friendly,curious,reckless"]);
		expect(apply(["trait:friendly,curious"], "trait:-curious")).toEqual(["trait:friendly"]);
		expect(apply(["trait: friendly, curious"], "trait:+reckless")).toEqual(["trait: friendly, curious, reckless"]);
	});
	it("replaces a single entry with >", () => {
		expect(apply(["trait:friendly,curious"], "trait:friendly>hostile")).toEqual(["trait:hostile,curious"]);
	});
	it("drops the category when its list empties", () => {
		expect(apply(["trait:curious", "tall"], "trait:-curious")).toEqual(["tall"]);
	});
	it("+ / - on a category that does not exist yet starts from empty", () => {
		expect(apply([], "status:+looted")).toEqual(["status:looted"]);
		expect(apply([], "status:-looted")).toEqual([]);
	});
});

describe("rule 3: numbers are set or adjusted", () => {
	it("HP 6 sets, and replaces an earlier HP", () => {
		expect(apply([], "HP 6")).toEqual(["HP 6"]);
		expect(apply(["HP 8", "tall"], "HP 6")).toEqual(["HP 6", "tall"]);
	});
	it("HP-2 and HP+3 adjust (spec form)", () => {
		expect(apply(["HP 8"], "HP-2")).toEqual(["HP 6"]);
		expect(apply(["HP 8"], "HP+3")).toEqual(["HP 11"]);
	});
	it("accepts a space before the sign: hp +2, hp -2", () => {
		expect(apply(["HP 8"], "hp +2")).toEqual(["HP 10"]);
		expect(apply(["HP 8"], "hp -2")).toEqual(["HP 6"]);
		expect(apply(["HP 8"], "HP - 2")).toEqual(["HP 6"]);
	});
	it("matches the label case-insensitively and keeps the original label", () => {
		expect(apply(["Gold 10"], "gold+5")).toEqual(["Gold 15"]);
	});
	it("handles several adjustments in one tag, like PC:Alex|HP-2|Gold-5", () => {
		expect(apply(["HP 8", "Gold 10"], "HP-2", "Gold-5")).toEqual(["HP 6", "Gold 5"]);
	});
	it("can go negative and handles decimals without float noise", () => {
		expect(apply(["HP 1"], "HP-3")).toEqual(["HP -2"]);
		expect(apply(["Gold 1.5"], "Gold+0.25")).toEqual(["Gold 1.75"]);
		expect(apply(["Gold 0.1"], "Gold+0.2")).toEqual(["Gold 0.3"]);
	});
	it("adjusts a number written with a colon, keeping that style", () => {
		expect(apply(["HP:10", "mood:calm"], "HP-3")).toEqual(["HP:7", "mood:calm"]);
		expect(apply(["HP: 10"], "HP+1")).toEqual(["HP: 11"]);
		expect(apply(["HP:10"], "HP:+2")).toEqual(["HP:12"]);
		expect(apply(["HP:10"], "HP 4")).toEqual(["HP:4"]);
	});
	it("keeps adjusting across several changes", () => {
		expect(apply(["HP 8"], "HP-2", "HP-2", "HP+1")).toEqual(["HP 5"]);
	});
	it("finds a number inside a category list (multi-line stat block)", () => {
		expect(apply(["stat: HP 8, Stress 2"], "HP-2")).toEqual(["stat: HP 6, Stress 2"]);
		expect(apply(["stat: HP 8, Stress 2"], "Stress+1")).toEqual(["stat: HP 8, Stress 3"]);
		expect(apply(["stat: HP 8, Stress 2"], "HP 5")).toEqual(["stat: HP 5, Stress 2"]);
	});
	it("a signed number with nothing to adjust stays a plain tag", () => {
		expect(apply([], "HP-2")).toEqual(["HP-2"]);
		expect(apply([], "ATK +3")).toEqual(["ATK +3"]);
		expect(apply(["Gold 5"], "T-800")).toEqual(["Gold 5", "T-800"]);
		expect(apply(["HP 8"], "B-52")).toEqual(["HP 8", "B-52"]);
	});
	it("does not treat a similar label as the same stat", () => {
		expect(apply(["HPmax 20"], "HP-2")).toEqual(["HPmax 20", "HP-2"]);
	});
	it("-label removes a numeric tag", () => {
		expect(apply(["HP 8", "tall"], "-HP")).toEqual(["tall"]);
	});
	it("Gold 45→52 and Gold 45>52 set the value", () => {
		expect(apply(["Gold 45"], "Gold 45→52")).toEqual(["Gold 52"]);
		expect(apply(["Gold 45"], "Gold 45>52")).toEqual(["Gold 52"]);
	});
	it("keeps the legacy fraction behaviour (charges 2/5)", () => {
		expect(apply(["charges 2/5"], "charges 3/5")).toEqual(["charges 3/5"]);
	});
});

describe("rule 4: counts are numbers too", () => {
	it("a new count replaces the old one", () => {
		expect(apply(["×6"], "×4")).toEqual(["×4"]);
		expect(apply(["×6", "armed"], "×0")).toEqual(["×0", "armed"]);
	});
	it("×-1 and ×+2 adjust", () => {
		expect(apply(["×6"], "×-1")).toEqual(["×5"]);
		expect(apply(["×6"], "×+2")).toEqual(["×8"]);
		expect(apply(["×6"], "× -2")).toEqual(["×4"]);
	});
	it("×3>1 and ×3→1 set the count", () => {
		expect(apply(["×3"], "×3>1")).toEqual(["×1"]);
		expect(apply(["×3"], "×3→1")).toEqual(["×1"]);
	});
	it("adds a count when there was none; an adjustment with no base stays literal", () => {
		expect(apply(["armed"], "×6")).toEqual(["armed", "×6"]);
		expect(apply(["armed"], "×-1")).toEqual(["armed", "×-1"]);
	});
});

describe("helpers", () => {
	it("splitTagBody trims, drops empties and handles multi-line bodies", () => {
		expect(splitTagBody("a| b |\n  | c ")).toEqual(["a", "b", "c"]);
		expect(splitTagBody(undefined)).toEqual([]);
	});
	it("tagKey groups numbers and categories under their label", () => {
		expect(tagKey("HP 6")).toBe("hp");
		expect(tagKey("Status: alert")).toBe("status");
		expect(tagKey("friendly")).toBe("friendly");
	});
});

describe("numbers with a maximum (charges 2/5)", () => {
	it("charges-1 spends one and keeps the maximum", () => {
		expect(apply(["charges 2/5"], "charges-1")).toEqual(["charges 1/5"]);
		expect(apply(["charges 2/5"], "charges +2")).toEqual(["charges 4/5"]);
	});
	it("works for any labelled fraction, and inside a stat list", () => {
		expect(apply(["HP 6/10", "tall"], "HP+2")).toEqual(["HP 8/10", "tall"]);
		expect(apply(["stat: HP 6/10, Stress 2"], "HP-1")).toEqual(["stat: HP 5/10, Stress 2"]);
	});
	it("setting a new fraction still replaces the whole tag", () => {
		expect(apply(["charges 2/5"], "charges 5/5")).toEqual(["charges 5/5"]);
	});
	it("a plain number without a maximum is unaffected", () => {
		expect(apply(["HP 8"], "HP-2")).toEqual(["HP 6"]);
	});
});
