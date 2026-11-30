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

	it("excludes dropped paths that a kept path would otherwise pull in", () => {
		expect(
			batchPathspecs(
				[{ destination: "foo" }, { destination: "src/a.ts" }],
				["foo/results/big.json", "other/results/x.json", "foobar/y"],
			),
		).toEqual([
			[
				":(top,literal)foo",
				":(top,literal)src/a.ts",
				":(top,exclude,literal)foo/results/big.json",
			],
		]);
	});

	it("does not exclude a dropped path that would also hide a kept path", () => {
		expect(
			batchPathspecs(
				[{ destination: "a/results/keep.ts" }, { destination: "a" }],
				["a/results"],
			),
		).toEqual([[":(top,literal)a/results/keep.ts", ":(top,literal)a"]]);
	});

	it("returns no batches when nothing is kept", () => {
		expect(batchPathspecs([], ["dropped"])).toEqual([]);
	});
});
