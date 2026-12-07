// Usage: npm run release -- <patch|minor|major|X.Y.Z>
// Bumps package.json, package-lock.json, manifest.json and versions.json, and
// turns CHANGELOG.md's "## [Unreleased]" section into "## [X.Y.Z] - today".
// Commit the result and merge it to master: the Release workflow does the rest.
import { execFileSync } from "child_process";
import { readFileSync, writeFileSync } from "fs";

const bump = process.argv[2];
if (!bump) {
	console.error("Usage: npm run release -- <patch|minor|major|X.Y.Z>");
	process.exit(1);
}

// Runs the "version" script (version-bump.mjs) too; no git commit or tag.
const npm = process.platform === "win32" ? "npm.cmd" : "npm";
execFileSync(npm, ["version", bump, "--no-git-tag-version"], { stdio: "ignore", shell: process.platform === "win32" });
const version = JSON.parse(readFileSync("package.json", "utf8")).version;

const changelog = readFileSync("CHANGELOG.md", "utf8");
const heading = "## [Unreleased]";
if (!changelog.includes(heading)) {
	console.error(`CHANGELOG.md has no "${heading}" heading`);
	process.exit(1);
}
const today = new Date().toISOString().slice(0, 10);
writeFileSync("CHANGELOG.md", changelog.replace(heading, `${heading}\n\n## [${version}] - ${today}`));
console.log(version);
