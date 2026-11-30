import { describe, expect, it } from "bun:test";
import {
	batchPathspecs,
	parseNameStatus,
} from "../../src/gates/tracked-diff.js";

describe("parseNameStatus", () => {
	it("records a rename's old path but not a copy's source", () => {
		const output = [
			"M",
			"src/a.ts",
			"R100",
			"old.txt",
			"results/new.txt",
			"C75",
			"src/a.ts",
			"src/b ü.ts",
			"D",
			"gone.ts",
			"",
		].join("\0");

		expect(parseNameStatus(output)).toEqual([
			{ destination: "src/a.ts" },
			{ destination: "results/new.txt", renamedFrom: "old.txt" },
			{ destination: "src/b ü.ts" },
			{ destination: "gone.ts" },
		]);
	});

	it("returns nothing for empty output", () => {
		expect(parseNameStatus("")).toEqual([]);
	});

	it("rejects truncated output instead of guessing", () => {
		expect(() => parseNameStatus("R100\0old.txt\0")).toThrow(
			"Unexpected git diff --name-status output",
		);
	});
});

describe("batchPathspecs", () => {
	it("passes each path as an exact, repository-relative pathspec", () => {
		expect(
			batchPathspecs([
				{ destination: "a *.ts" },
				{ destination: "new.ts", renamedFrom: "old.ts" },
			]),
		).toEqual([
			[":(top,literal)a *.ts", ":(top,literal)old.ts", ":(top,literal)new.ts"],
		]);
	});

	it("splits long lists and keeps both sides of a rename in one batch", () => {
		const long = "x".repeat(20_000);
		const files = [0, 1, 2, 3].map((n) => ({
			destination: `${long}-${n}-new`,
			renamedFrom: `${long}-${n}-old`,
		}));

		const batches = batchPathspecs(files);

		expect(batches.length).toBeGreaterThan(1);
		expect(batches.flat()).toHaveLength(8);
		for (const batch of batches) {
			expect(batch.length % 2).toBe(0);
			for (let i = 0; i < batch.length; i += 2) {
				expect(batch[i]?.replace("-old", "")).toBe(
					batch[i + 1]?.replace("-new", ""),
				);
			}
		}
	});

	it("runs a kept path that other changes sit under on its own, excluding that directory", () => {
		expect(
			batchPathspecs(
				[{ destination: "foo" }, { destination: "src/a.ts" }],
				["foo", "foo/results/big.json", "src/a.ts", "foobar/y"],
			),
		).toEqual([
			[":(top,literal)foo", ":(top,exclude,glob)foo/**"],
			[":(top,literal)src/a.ts"],
		]);
	});

	it("keeps the directory exclude to one pathspec however many files it holds", () => {
		const dropped = Array.from(
			{ length: 20_000 },
			(_, n) => `results-dir/${"x".repeat(100)}-${n}.json`,
		);

		const batches = batchPathspecs(
			[{ destination: "results-dir" }],
			["results-dir", ...dropped],
		);

		expect(batches).toEqual([
			[":(top,literal)results-dir", ":(top,exclude,glob)results-dir/**"],
		]);
	});

	it("still includes kept files that sit under a path that was replaced", () => {
		expect(
			batchPathspecs(
				[{ destination: "a/results/keep.ts" }, { destination: "a" }],
				["a/results/keep.ts", "a", "a/results/x.json"],
			),
		).toEqual([
			[":(top,literal)a", ":(top,exclude,glob)a/**"],
			[":(top,literal)a/results/keep.ts"],
		]);
	});

	it("isolates a rename when either side has other changes under it", () => {
		expect(
			batchPathspecs(
				[{ destination: "new", renamedFrom: "old" }],
				["old", "new", "old/results/x.json"],
			),
		).toEqual([
			[
				":(top,literal)old",
				":(top,literal)new",
				":(top,exclude,glob)old/**",
			],
		]);
	});

	it("splits a rename whose sides are nested so neither exclude hides the other", () => {
		expect(
			batchPathspecs(
				[{ destination: "foo/bar", renamedFrom: "foo" }],
				["foo", "foo/bar", "foo/results/x.json"],
			),
		).toEqual([
			[":(top,literal)foo", ":(top,exclude,glob)foo/**"],
			[":(top,literal)foo/bar"],
		]);
	});

	it("escapes glob characters in the excluded directory", () => {
		expect(
			batchPathspecs([{ destination: "fo[o]*?\\" }], ["fo[o]*?\\", "fo[o]*?\\/x"]),
		).toEqual([
			[":(top,literal)fo[o]*?\\", ":(top,exclude,glob)fo\\[o\\]\\*\\?\\\\/**"],
		]);
	});

	it("returns no batches when nothing is kept", () => {
		expect(batchPathspecs([], ["dropped"])).toEqual([]);
	});
});
