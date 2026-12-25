import { exec } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import { getCategoryLogger } from '../output/app-logger.js';

const log = getCategoryLogger('gate', 'review');

const execAsync = promisify(exec);

import { MAX_BUFFER_BYTES } from '../constants.js';
import { getStashUntrackedFiles } from '../core/diff-stats.js';
import { createExcludeMatcher } from '../core/exclude-matcher.js';
import { trackedDiff } from './tracked-diff.js';

// ── Diff Utilities ──────────────────────────────────────────────────

/** Split `-z` output; unlike newline output, git does not quote these paths. */
function parseNullPaths(stdout: string): string[] {
  return stdout.split('\0').filter((entry) => entry.length > 0);
}

export function pathArg(entryPointPath: string): string {
  return ` -- ${quoteArg(entryPointPath)}`;
}

export function quoteArg(value: string): string {
  return `"${value.replace(/(["\\$`])/g, '\\$1')}"`;
}

export async function execDiff(command: string): Promise<string> {
  try {
    const { stdout } = await execAsync(command, {
      maxBuffer: MAX_BUFFER_BYTES,
    });
    return stdout;
  } catch (error: unknown) {
    const err = error as { code?: number; stdout?: string };
    if (typeof err.code === 'number' && err.stdout) {
      return err.stdout;
    }
    throw error;
  }
}

/**
 * What a review diff covers: the files under the entry point path, minus the
 * ones its exclude patterns match.
 */
interface DiffScope {
  path: string;
  /** Undefined when the entry point has no exclude patterns. */
  isExcluded?: (file: string) => boolean;
}

/** Untracked files under the scope's path that are not excluded. */
async function listUntracked(scope: DiffScope): Promise<string[]> {
  const { stdout } = await execAsync(
    `git ls-files --others --exclude-standard -z${pathArg(scope.path)}`,
    { maxBuffer: MAX_BUFFER_BYTES },
  );
  const files = parseNullPaths(stdout);
  const { isExcluded } = scope;
  return isExcluded ? files.filter((file) => !isExcluded(file)) : files;
}

/**
 * Tracked `git diff <args>` limited to the scope's path, without excluded
 * files. A renamed file is judged by its new path, the path change detection
 * sees.
 */
function scopedDiff(scope: DiffScope, args: string[]): Promise<string> {
  const { isExcluded } = scope;
  return trackedDiff(
    args,
    scope.path,
    isExcluded && ((file) => isExcluded(file.destination)),
  );
}

async function untrackedDiff(scope: DiffScope): Promise<string> {
  const diffs = await collectUntrackedDiffs(await listUntracked(scope));
  return diffs.join('\n');
}

// ── Top-level getDiff ───────────────────────────────────────────────

/**
 * The diff a review of one entry point sees. Files matching the entry point's
 * `exclude` patterns are left out, tracked and untracked alike, by the same
 * rule that decides whether the entry point runs.
 */
export async function getDiff(
  entryPointPath: string,
  baseBranch: string,
  options?: { commit?: string; uncommitted?: boolean; fixBase?: string },
  exclude?: readonly string[],
): Promise<string> {
  log.debug(
    `getDiff: entryPoint=${entryPointPath}, fixBase=${options?.fixBase ?? 'none'}, uncommitted=${options?.uncommitted ?? false}, commit=${options?.commit ?? 'none'}, exclude=${exclude?.join(',') || 'none'}`,
  );
  const scope: DiffScope = {
    path: entryPointPath,
    isExcluded:
      exclude && exclude.length > 0 ? createExcludeMatcher(exclude) : undefined,
  };

  if (options?.fixBase) {
    const result = await getFixBaseDiff(scope, options.fixBase);
    if (result !== null) return result;
  }

  if (options?.uncommitted) {
    return getUncommittedDiff(scope);
  }

  if (options?.commit) {
    return getCommitDiff(scope, options.commit);
  }

  const isCI =
    process.env.CI === 'true' || process.env.GITHUB_ACTIONS === 'true';
  return isCI ? getCIDiff(scope, baseBranch) : getLocalDiff(scope, baseBranch);
}

// ── Fix-base diff ───────────────────────────────────────────────────

/** Check if a file's content has changed compared to a stash's untracked tree. */
async function hasFileChangedSinceStash(
  file: string,
  fixBase: string,
): Promise<boolean> {
  const [{ stdout: oldHashOut }, { stdout: newHashOut }] = await Promise.all([
    execAsync(`git rev-parse ${quoteArg(`${fixBase}^3:${file}`)}`, {
      maxBuffer: MAX_BUFFER_BYTES,
    }),
    execAsync(`git hash-object -- ${quoteArg(file)}`, {
      maxBuffer: MAX_BUFFER_BYTES,
    }),
  ]);
  return oldHashOut.trim() !== newHashOut.trim();
}

/** Write the old stash version of a file to a temp path for diffing. */
async function writeStashFileToTemp(
  file: string,
  fixBase: string,
  tmpDir: string,
  counter: number,
): Promise<string> {
  // Use encoding: 'buffer' to preserve binary file integrity
  const { stdout: oldContent } = await execAsync(
    `git show ${quoteArg(`${fixBase}^3:${file}`)}`,
    { maxBuffer: MAX_BUFFER_BYTES, encoding: 'buffer' },
  );
  const tmpFile = path.join(tmpDir, `${counter}-${path.basename(file)}`);
  await fs.writeFile(tmpFile, oldContent);
  return tmpFile;
}

/** Generate a placeholder diff entry when all diff strategies fail for a file. */
function placeholderDiff(file: string): string {
  return `diff --git a/${file} b/${file}\n--- /dev/null\n+++ b/${file}\n@@ -0,0 +1 @@\n+[validator: diff unavailable for this file]`;
}

/**
 * Compute diffs for untracked files that existed in a stash's untracked tree.
 * Compares each file against its version in the stash, showing only changes.
 * Files that are unchanged produce no diff and are excluded.
 */
export async function collectStashUntrackedDiffs(
  files: string[],
  fixBase: string,
): Promise<string[]> {
  if (files.length === 0) return [];

  const diffs: string[] = [];
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'validator-'));

  try {
    let counter = 0;
    for (const file of files) {
      const d = await diffSingleStashFile(file, fixBase, tmpDir, counter++);
      if (d) diffs.push(d);
    }
  } finally {
    await fs.rm(tmpDir, { recursive: true, force: true }).catch(() => {});
  }

  return diffs;
}

/** Compute diff for a single file against its stash version, with fallbacks. */
async function diffSingleStashFile(
  file: string,
  fixBase: string,
  tmpDir: string,
  counter: number,
): Promise<string | null> {
  try {
    if (!(await hasFileChangedSinceStash(file, fixBase))) {
      return null; // File unchanged since stash, exclude from diff
    }
    const tmpFile = await writeStashFileToTemp(file, fixBase, tmpDir, counter);
    const d = await execDiff(
      `git diff --no-index -- ${quoteArg(tmpFile)} ${quoteArg(file)}`,
    );
    return d.trim() || null;
  } catch (outerErr) {
    log.debug(
      `Stash diff failed for ${file}, falling back to full diff: ${outerErr instanceof Error ? outerErr.message : outerErr}`,
    );
    return diffFallbackToDevNull(file);
  }
}

/** Fall back to diffing a file against /dev/null (full content). */
async function diffFallbackToDevNull(file: string): Promise<string | null> {
  try {
    const d = await execDiff(
      `git diff --no-index -- /dev/null ${quoteArg(file)}`,
    );
    return d.trim() || null;
  } catch (innerErr) {
    log.warn(
      `Failed to compute any diff for ${file}: ${innerErr instanceof Error ? innerErr.message : innerErr}`,
    );
    return placeholderDiff(file);
  }
}

/**
 * Identify files that were in a stash's ^3 parent and have since been committed
 * without content changes. These appear spuriously in `git diff <fixBase>` as added files.
 */
async function getUnchangedCommittedFromStashForDiff(
  snapshotUntrackedFiles: Set<string>,
  currentUntracked: Set<string>,
  fixBase: string,
): Promise<Set<string>> {
  // Files that were in stash ^3 but are no longer untracked (they were committed)
  const committedFromStash = [...snapshotUntrackedFiles].filter(
    (f) => !currentUntracked.has(f),
  );

  if (committedFromStash.length === 0) {
    return new Set();
  }

  const unchanged = new Set<string>();
  for (const file of committedFromStash) {
    try {
      const unchanged_ = !(await hasFileChangedSinceStash(file, fixBase));
      if (unchanged_) {
        unchanged.add(file);
      }
    } catch {
      // If comparison fails, include the file (conservative — it may have changed)
    }
  }
  return unchanged;
}

/**
 * Diffs for the untracked files a fix-base review covers: new files in full,
 * and files that were already untracked at the snapshot only for what changed
 * since. Excluded files are left out.
 */
async function diffUntrackedSinceSnapshot(
  scope: DiffScope,
  fixBase: string,
  currentUntracked: Set<string>,
  snapshot: { tracked: Set<string>; untracked: Set<string> },
): Promise<{ diffs: string[]; newCount: number; knownCount: number }> {
  const reviewable = [...currentUntracked].filter(
    (f) => !scope.isExcluded?.(f),
  );

  // Truly new files: not in any snapshot tree
  const newUntracked = reviewable.filter(
    (f) => !(snapshot.tracked.has(f) || snapshot.untracked.has(f)),
  );

  // Known untracked: existed in stash's untracked tree and still untracked
  const knownUntracked = reviewable.filter((f) => snapshot.untracked.has(f));

  const diffs = [
    ...(await collectUntrackedDiffs(newUntracked)),
    ...(await collectStashUntrackedDiffs(knownUntracked, fixBase)),
  ];
  return {
    diffs,
    newCount: newUntracked.length,
    knownCount: knownUntracked.length,
  };
}

async function getFixBaseDiff(
  scope: DiffScope,
  fixBase: string,
): Promise<string | null> {
  if (!/^[a-f0-9]+$/.test(fixBase)) {
    throw new Error(`Invalid session ref: ${fixBase}`);
  }

  const pArg = pathArg(scope.path);
  try {
    // Current untracked files
    const { stdout: untrackedStdout } = await execAsync(
      `git ls-files --others --exclude-standard -z${pArg}`,
      { maxBuffer: MAX_BUFFER_BYTES },
    );
    const currentUntracked = new Set(parseNullPaths(untrackedStdout));

    // Files in fixBase's main tree (tracked files)
    const { stdout: snapshotFilesStdout } = await execAsync(
      `git ls-tree -r -z --name-only ${fixBase}${pArg}`,
      { maxBuffer: MAX_BUFFER_BYTES },
    );
    const snapshotTrackedFiles = new Set(parseNullPaths(snapshotFilesStdout));

    // Files in fixBase's untracked tree (stash ^3 parent)
    const snapshotUntrackedFiles = await getStashUntrackedFiles(
      fixBase,
      scope.path,
    );

    // Identify files committed from stash without content changes — exclude from tracked diff
    const unchangedCommittedFromStash =
      await getUnchangedCommittedFromStashForDiff(
        snapshotUntrackedFiles,
        currentUntracked,
        fixBase,
      );

    // Tracked changes since fixBase, without excluded files and without the
    // spurious "added" entries for unchanged committed-from-stash files. A
    // rename onto such a file is kept: its old path's deletion is a real change.
    const { isExcluded } = scope;
    const diff = await trackedDiff(
      [fixBase],
      scope.path,
      isExcluded || unchangedCommittedFromStash.size > 0
        ? (file) =>
            !!isExcluded?.(file.destination) ||
            (!file.renamedFrom &&
              unchangedCommittedFromStash.has(file.destination))
        : undefined,
    );

    const untracked = await diffUntrackedSinceSnapshot(
      scope,
      fixBase,
      currentUntracked,
      { tracked: snapshotTrackedFiles, untracked: snapshotUntrackedFiles },
    );

    const combined = [diff, ...untracked.diffs].filter(Boolean).join('\n');
    log.debug(
      `Scoped diff via fixBase: ${combined.split('\n').length} lines (${untracked.newCount} new, ${untracked.knownCount} known untracked, ${unchangedCommittedFromStash.size} committed-from-stash excluded)`,
    );
    return combined;
  } catch (error) {
    log.warn(
      `Failed to compute diff against fixBase ${fixBase}, falling back to full uncommitted diff. ${error instanceof Error ? error.message : error}`,
    );
    return null;
  }
}

async function collectUntrackedDiffs(files: string[]): Promise<string[]> {
  const diffs: string[] = [];
  for (const file of files) {
    try {
      const d = await execDiff(
        `git diff --no-index -- /dev/null ${quoteArg(file)}`,
      );
      if (d.trim()) diffs.push(d);
    } catch (error: unknown) {
      const err = error as { message?: string; stderr?: string };
      const msg = [err.message, err.stderr].filter(Boolean).join('\n');
      if (
        !(
          msg.includes('Could not access') ||
          msg.includes('ENOENT') ||
          msg.includes('No such file')
        )
      ) {
        throw error;
      }
    }
  }
  return diffs;
}

// ── Uncommitted / commit / CI / local diff modes ────────────────────

async function getUncommittedDiff(scope: DiffScope): Promise<string> {
  log.debug(`Using full uncommitted diff (no fixBase)`);
  const staged = await scopedDiff(scope, ['--cached']);
  const unstaged = await scopedDiff(scope, []);
  const untracked = await untrackedDiff(scope);
  return [staged, unstaged, untracked].filter(Boolean).join('\n');
}

async function getCommitDiff(
  scope: DiffScope,
  commit: string,
): Promise<string> {
  if (!/^[a-f0-9]+$/i.test(commit)) {
    throw new Error(`Invalid commit ref: ${commit}`);
  }
  try {
    return await scopedDiff(scope, [`${commit}^..${commit}`]);
  } catch (error: unknown) {
    const err = error as { message?: string; stderr?: string };
    if (
      err.message?.includes('unknown revision') ||
      err.stderr?.includes('unknown revision')
    ) {
      return await scopedDiff(scope, ['--root', commit]);
    }
    throw error;
  }
}

async function getCIDiff(
  scope: DiffScope,
  baseBranch: string,
): Promise<string> {
  const headRef = process.env.GITHUB_SHA || 'HEAD';

  try {
    return await scopedDiff(scope, [`${baseBranch}...${headRef}`]);
  } catch (_error) {
    return await scopedDiff(scope, ['HEAD^...HEAD']);
  }
}

async function getLocalDiff(
  scope: DiffScope,
  baseBranch: string,
): Promise<string> {
  const committed = await scopedDiff(scope, [`${baseBranch}...HEAD`]);
  const uncommitted = await scopedDiff(scope, ['HEAD']);
  const untracked = await untrackedDiff(scope);

  return [committed, uncommitted, untracked].filter(Boolean).join('\n');
}
