import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { execFile } from "node:child_process";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import { ChangeDetector } from "../../src/core/change-detector.js";
import { getDiff } from "../../src/gates/review-diff.js";

const execFileAsync = promisify(execFile);

describe.serial("non-ASCII file names", () => {
	let repoDir: string;
	let originalCwd: string;

	async function git(...args: string[]): Promise<void> {
		await execFileAsync("git", args, { cwd: repoDir });
	}

	async function write(file: string, content: string): Promise<void> {
		await fs.mkdir(path.dirname(path.join(repoDir, file)), { recursive: true });
		await fs.writeFile(path.join(repoDir, file), content);
	}

	beforeEach(async () => {
		originalCwd = process.cwd();
		repoDir = await fs.mkdtemp(path.join(os.tmpdir(), "validator-non-ascii-"));
		await git("init", "-b", "main");
		await git("config", "user.email", "test@example.com");
		await git("config", "user.name", "Test User");
		await git("config", "core.quotePath", "true");
		await write("src/résumé.ts", "export const a = 1;\n");
		await git("add", "-A");
		await git("commit", "-m", "base");
		await write("src/résumé.ts", "export const a = 2;\n");
		await write("src/naïve.ts", "export const b = 1;\n");
		process.chdir(repoDir);
	});

	afterEach(async () => {
		process.chdir(originalCwd);
		await fs.rm(repoDir, { recursive: true, force: true });
	});

	it("detects tracked and untracked changes", async () => {
		const detector = new ChangeDetector("main", { uncommitted: true });

		const files = await detector.getChangedFiles();

		expect(files.sort()).toEqual(["src/naïve.ts", "src/résumé.ts"]);
	});

	it("includes the untracked file in the review diff", async () => {
		const diff = await getDiff("src", "main", { uncommitted: true });

		expect(diff).toContain("+export const a = 2;");
		expect(diff).toContain("+export const b = 1;");
	});
});
