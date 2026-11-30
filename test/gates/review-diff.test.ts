import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { execFile } from "node:child_process";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import { MAX_BUFFER_BYTES } from "../../src/constants.js";
import { getDiff } from "../../src/gates/review-diff.js";

const execFileAsync = promisify(execFile);

const ENTRY_POINT = "evals/agent-runner";
const EXCLUDE = ["**/results/**"];
const SOURCE = `${ENTRY_POINT}/src/run.ts`;
const RESULT = `${ENTRY_POINT}/results/run-1.json`;

/** Destination paths of the file sections in a diff (simple names only). */
function diffedFiles(diff: string): string[] {
	const files = new Set<string>();
	for (const match of diff.matchAll(/^diff --git a\/(\S+) b\/(\S+)$/gm)) {
		files.add(match[2]);
	}
	return [...files].sort();
}

describe.serial("getDiff entry point exclude patterns", () => {
	let repoDir: string;
	let originalCwd: string;
	let originalCI: string | undefined;
	let originalGithubActions: string | undefined;

	async function git(...args: string[]): Promise<string> {
		const { stdout } = await execFileAsync("git", args, { cwd: repoDir });
		return stdout.trim();
	}

	async function write(file: string, content: string): Promise<void> {
		await fs.mkdir(path.dirname(path.join(repoDir, file)), { recursive: true });
		await fs.writeFile(path.join(repoDir, file), content);
	}

	beforeEach(async () => {
		originalCwd = process.cwd();
		originalCI = process.env.CI;
		originalGithubActions = process.env.GITHUB_ACTIONS;
		delete process.env.CI;
		delete process.env.GITHUB_ACTIONS;

		repoDir = await fs.mkdtemp(path.join(os.tmpdir(), "validator-review-diff-"));
		await git("init", "-b", "main");
		await git("config", "user.email", "test@example.com");
		await git("config", "user.name", "Test User");
		await write(SOURCE, "export const run = 1;\n");
		await write(RESULT, '{"score": 1}\n');
		await git("add", "-A");
		await git("commit", "-m", "base");
		await git("checkout", "-b", "feature");
		process.chdir(repoDir);
	});

	afterEach(async () => {
		process.chdir(originalCwd);
		if (originalCI === undefined) delete process.env.CI;
		else process.env.CI = originalCI;
		if (originalGithubActions === undefined) delete process.env.GITHUB_ACTIONS;
		else process.env.GITHUB_ACTIONS = originalGithubActions;
		await fs.rm(repoDir, { recursive: true, force: true });
	});

	async function changeSourceAndResults(): Promise<void> {
		await write(SOURCE, "export const run = 2;\n");
		await write(RESULT, '{"score": 2}\n');
		await write(`${ENTRY_POINT}/results/run-2.json`, '{"score": 3}\n');
	}

	it("leaves excluded files out of a commit diff", async () => {
		await changeSourceAndResults();
		await git("add", "-A");
		await git("commit", "-m", "change");
		const commit = await git("rev-parse", "HEAD");

		const diff = await getDiff(ENTRY_POINT, "main", { commit }, EXCLUDE);

		expect(diffedFiles(diff)).toEqual([SOURCE]);
	});

	it("leaves excluded files out of the committed branch diff", async () => {
		await changeSourceAndResults();
		await git("add", "-A");
		await git("commit", "-m", "change");

		const diff = await getDiff(ENTRY_POINT, "main", undefined, EXCLUDE);

		expect(diffedFiles(diff)).toEqual([SOURCE]);
	});

	it("leaves excluded files out of the CI diff", async () => {
		await changeSourceAndResults();
		await git("add", "-A");
		await git("commit", "-m", "change");
		process.env.CI = "true";

		const diff = await getDiff(ENTRY_POINT, "main", undefined, EXCLUDE);

		expect(diffedFiles(diff)).toEqual([SOURCE]);
	});

	it("leaves excluded staged, unstaged and untracked files out of an uncommitted diff", async () => {
		await write(SOURCE, "export const run = 2;\n");
		await write(RESULT, '{"score": 2}\n');
		await git("add", RESULT);
		await write(`${ENTRY_POINT}/results/run-2.json`, '{"score": 3}\n');
		await write(`${ENTRY_POINT}/src/new.ts`, "export const added = 1;\n");

		const diff = await getDiff(
			ENTRY_POINT,
			"main",
			{ uncommitted: true },
			EXCLUDE,
		);

		expect(diffedFiles(diff)).toEqual([`${ENTRY_POINT}/src/new.ts`, SOURCE]);
	});

	it("leaves excluded committed, uncommitted and untracked files out of the local diff", async () => {
		await write(RESULT, '{"score": 2}\n');
		await git("add", "-A");
		await git("commit", "-m", "results");
		await write(SOURCE, "export const run = 2;\n");
		await write(`${ENTRY_POINT}/results/run-2.json`, '{"score": 3}\n');

		const diff = await getDiff(ENTRY_POINT, "main", undefined, EXCLUDE);

		expect(diffedFiles(diff)).toEqual([SOURCE]);
	});

	it("leaves excluded files out of a fix-base diff", async () => {
		await write(SOURCE, "export const run = 'snapshot';\n");
		await write(`${ENTRY_POINT}/results/snapshot.json`, "{}\n");
		await git("stash", "push", "--include-untracked", "-m", "snapshot");
		const fixBase = await git("rev-parse", "stash@{0}");
		await git("stash", "pop");
		await changeSourceAndResults();
		await write(`${ENTRY_POINT}/results/snapshot.json`, '{"changed": true}\n');

		const diff = await getDiff(ENTRY_POINT, "main", { fixBase }, EXCLUDE);

		expect(diffedFiles(diff)).toEqual([SOURCE]);
	});

	it("applies plain path excludes to the files under that path", async () => {
		await changeSourceAndResults();

		const diff = await getDiff(
			ENTRY_POINT,
			"main",
			{ uncommitted: true },
			[`${ENTRY_POINT}/results`],
		);

		expect(diffedFiles(diff)).toEqual([SOURCE]);
	});

	it("drops excluded files whose names need quoting or contain spaces", async () => {
		const spaced = `${ENTRY_POINT}/results/run 3.json`;
		const accented = `${ENTRY_POINT}/results/é.json`;
		await write(spaced, "{}\n");
		await write(accented, "{}\n");
		await git("add", "-A");
		await git("commit", "-m", "awkward names");
		await write(spaced, '{"score": 4}\n');
		await write(accented, '{"score": 5}\n');
		await write(SOURCE, "export const run = 2;\n");

		const diff = await getDiff(
			ENTRY_POINT,
			"main",
			{ uncommitted: true },
			EXCLUDE,
		);

		expect(diff).toContain(`b/${SOURCE}`);
		expect(diff).not.toContain("results/");
	});

	it("does not fail when an excluded file's diff is larger than the diff buffer", async () => {
		await write(SOURCE, "export const run = 2;\n");
		const row = `${"x".repeat(1023)}\n`;
		await write(RESULT, row.repeat(MAX_BUFFER_BYTES / row.length + 1024));
		await git("add", "-A");
		await git("commit", "-m", "huge results");

		const diff = await getDiff(ENTRY_POINT, "main", undefined, EXCLUDE);

		expect(diffedFiles(diff)).toEqual([SOURCE]);
	});

	it("drops a file renamed into an excluded directory without showing its old path as deleted", async () => {
		const moved = `${ENTRY_POINT}/results/run.ts`;
		await git("mv", SOURCE, moved);
		await write(`${ENTRY_POINT}/src/other.ts`, "export const other = 1;\n");
		await git("add", "-A");

		const diff = await getDiff(
			ENTRY_POINT,
			"main",
			{ uncommitted: true },
			EXCLUDE,
		);

		expect(diffedFiles(diff)).toEqual([`${ENTRY_POINT}/src/other.ts`]);
		expect(diff).not.toContain(SOURCE);
	});

	it("keeps a file renamed out of an excluded directory as a rename", async () => {
		const moved = `${ENTRY_POINT}/src/run-1.json`;
		await git("mv", RESULT, moved);
		await write(`${ENTRY_POINT}/results/run-2.json`, '{"score": 3}\n');
		await git("add", "-A");

		const diff = await getDiff(
			ENTRY_POINT,
			"main",
			{ uncommitted: true },
			EXCLUDE,
		);

		expect(diffedFiles(diff)).toEqual([moved]);
		expect(diff).toContain(`rename from ${RESULT}`);
		expect(diff).toContain(`rename to ${moved}`);
	});

	it("keeps a modified excluded file out when git reports a kept file as its copy", async () => {
		const original = Array.from({ length: 40 }, (_, n) => `line ${n}\n`).join("");
		await write(RESULT, original);
		await git("add", "-A");
		await git("commit", "-m", "copy source");
		await git("config", "diff.renames", "copies");
		const copy = `${ENTRY_POINT}/src/copy.json`;
		await write(copy, original);
		await write(RESULT, `${original}excluded change\n`);
		await git("add", "-A");
		expect(await git("diff", "--cached", "--name-status")).toContain("C");

		const diff = await getDiff(
			ENTRY_POINT,
			"main",
			{ uncommitted: true },
			EXCLUDE,
		);

		expect(diffedFiles(diff)).toEqual([copy]);
		expect(diff).not.toContain("excluded change");
	});

	it("keeps excluded files out when a kept file is replaced by a directory of them", async () => {
		const data = `${ENTRY_POINT}/data`;
		await write(data, "a plain file\n");
		await git("add", "-A");
		await git("commit", "-m", "data file");
		await git("rm", "-q", data);
		await write(`${data}/results/big.json`, '{"excluded": true}\n');
		await write(`${data}/src/kept.ts`, "export const kept = 1;\n");
		await git("add", "-A");

		const diff = await getDiff(
			ENTRY_POINT,
			"main",
			{ uncommitted: true },
			EXCLUDE,
		);

		expect(diffedFiles(diff)).toEqual([data, `${data}/src/kept.ts`]);
		expect(diff.match(/^diff --git /gm)).toHaveLength(2);
		expect(diff).not.toContain("excluded");
	});

	for (const [label, from, to] of [
		["a file moved under a directory of the same name", "data", "data/run.ts"],
		["a file moved up to its directory's name", "data/run.ts", "data"],
	]) {
		it(`keeps both sides of ${label} while excluded files change`, async () => {
			const content = Array.from({ length: 40 }, (_, n) => `line ${n}\n`).join("");
			await write(`${ENTRY_POINT}/${from}`, content);
			await git("add", "-A");
			await git("commit", "-m", "before move");
			await git("rm", "-q", `${ENTRY_POINT}/${from}`);
			await write(`${ENTRY_POINT}/${to}`, `${content}edited while moving\n`);
			await write(RESULT, '{"score": 2}\n');
			await git("add", "-A");

			const diff = await getDiff(
				ENTRY_POINT,
				"main",
				{ uncommitted: true },
				EXCLUDE,
			);

			expect(diff).toContain(`--- a/${ENTRY_POINT}/${from}`);
			expect(diff).toContain(`+++ b/${ENTRY_POINT}/${to}`);
			expect(diff).toContain("+edited while moving");
			expect(diff).not.toContain("results/");
		});
	}

	it("keeps a submodule that replaces a directory of excluded files", async () => {
		const sub = `${ENTRY_POINT}/vendor`;
		await write(`${sub}/results/x.json`, "{}\n");
		await git("add", "-A");
		await git("commit", "-m", "vendor dir");
		const head = await git("rev-parse", "HEAD");
		await git("rm", "-rq", sub);
		await git("update-index", "--add", "--cacheinfo", `160000,${head},${sub}`);

		const diff = await getDiff(
			ENTRY_POINT,
			"main",
			{ uncommitted: true },
			EXCLUDE,
		);

		expect(diff).toContain(`+Subproject commit ${head}`);
		expect(diff).not.toContain("results/");
	});

	it("keeps a fix-base deletion that git pairs with an unchanged file committed from the snapshot", async () => {
		const content = Array.from({ length: 40 }, (_, n) => `line ${n}\n`).join("");
		const deleted = `${ENTRY_POINT}/src/old.ts`;
		const committed = `${ENTRY_POINT}/src/new.ts`;
		await write(deleted, content);
		await git("add", "-A");
		await git("commit", "-m", "old file");
		await write(committed, content);
		await git("stash", "push", "--include-untracked", "-m", "snapshot");
		const fixBase = await git("rev-parse", "stash@{0}");
		await git("stash", "pop");
		await git("rm", "-q", deleted);
		await git("add", committed);
		await git("commit", "-m", "replace old with new");

		const diff = await getDiff(ENTRY_POINT, "main", { fixBase }, EXCLUDE);

		expect(diff).toContain(deleted);
	});

	it("keeps every file when the entry point has no exclude patterns", async () => {
		await changeSourceAndResults();

		const diff = await getDiff(ENTRY_POINT, "main", { uncommitted: true });

		expect(diffedFiles(diff)).toEqual([
			RESULT,
			`${ENTRY_POINT}/results/run-2.json`,
			SOURCE,
		]);
	});

	it("returns an empty diff when only excluded files changed", async () => {
		await write(RESULT, '{"score": 2}\n');
		await write(`${ENTRY_POINT}/results/run-2.json`, '{"score": 3}\n');

		const diff = await getDiff(
			ENTRY_POINT,
			"main",
			{ uncommitted: true },
			EXCLUDE,
		);

		expect(diff.trim()).toBe("");
	});
});
