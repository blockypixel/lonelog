/* eslint-disable import/no-nodejs-modules, no-undef -- reads the workflow files; runs in Node, never in the plugin */
import { readFileSync } from "fs";
import { join } from "path";

const workflow = (name: string) => readFileSync(join(__dirname, "../.github/workflows", name), "utf8");

describe("GitHub workflows", () => {
	it("run the tests on every push", () => {
		expect(workflow("lint.yml")).toContain("npm test");
	});

	it.each([
		["release.yml", "action-gh-release"],
		["dev-release.yml", "git push origin"],
	])("%s runs the tests before it publishes", (name, publish) => {
		const text = workflow(name);
		expect(text.indexOf("npm test")).toBeGreaterThan(-1);
		expect(text.indexOf("npm test")).toBeLessThan(text.indexOf(publish));
	});
});
