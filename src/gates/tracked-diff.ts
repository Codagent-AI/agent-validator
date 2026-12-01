import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { MAX_BUFFER_BYTES } from '../constants.js';

const execFileAsync = promisify(execFile);

/** Keeps each git command's pathspec arguments well under the OS argument limit. */
const MAX_PATHSPEC_CHARS = 64 * 1024;

/** One changed file from `git diff --name-status -z`. */
export interface ChangedFile {
  /** The file's path, or a rename's or copy's new path. */
  destination: string;
  /**
   * A rename's old path. Copies leave it unset: a copy's source is a changed
   * file in its own right, judged on its own entry.
   */
  renamedFrom?: string;
}

/**
 * `git diff <revisionArgs>` limited to `scopePath`, without the changes that
 * `shouldDrop` accepts.
 *
 * Dropped changes are left out of git's own output, not filtered afterwards,
 * so a large excluded file never counts against the diff buffer.
 */
export async function trackedDiff(
  revisionArgs: string[],
  scopePath: string,
  shouldDrop?: (file: ChangedFile) => boolean,
): Promise<string> {
  const scopedArgs = ['diff', ...revisionArgs, '--', scopePath];
  if (!shouldDrop) return runGitDiff(scopedArgs);

  const changed = parseNameStatus(
    await runGitDiff([
      'diff',
      '--name-status',
      '-z',
      ...revisionArgs,
      '--',
      scopePath,
    ]),
  );
  const kept = changed.filter((file) => !shouldDrop(file));
  if (kept.length === changed.length) return runGitDiff(scopedArgs);

  const outputs: string[] = [];
  for (const pathspecs of batchPathspecs(kept, changed.flatMap(changePaths))) {
    outputs.push(
      await runGitDiff(['diff', ...revisionArgs, '--', ...pathspecs]),
    );
  }
  return outputs.join('');
}

/** Parse `git diff --name-status -z` output, which names renames and copies twice. */
export function parseNameStatus(output: string): ChangedFile[] {
  const fields = output.split('\0');
  const files: ChangedFile[] = [];
  let i = 0;

  while (i < fields.length) {
    const status = fields[i] ?? '';
    if (!status) {
      i++;
      continue;
    }
    const pathCount = /^[RC]/.test(status) ? 2 : 1;
    const named = fields.slice(i + 1, i + 1 + pathCount);
    const destination = named[pathCount - 1];
    if (named.length !== pathCount || !destination) {
      throw new Error(`Unexpected git diff --name-status output: ${status}`);
    }
    files.push(
      status.startsWith('R')
        ? { destination, renamedFrom: named[0] }
        : { destination },
    );
    i += 1 + pathCount;
  }

  return files;
}

/** The paths that show a change: both sides of a rename, so git pairs them. */
function changePaths(file: ChangedFile): string[] {
  return file.renamedFrom
    ? [file.renamedFrom, file.destination]
    : [file.destination];
}

/**
 * Pathspecs for the kept changes, split so no command gets too long. Both
 * sides of a rename stay in one batch.
 *
 * A path pathspec also matches everything under it, and git has no exact-path
 * form. When other changed paths lie under a kept path (a file replaced by a
 * directory, or the reverse), that change gets commands of its own; see
 * `isolatedPathspecs`.
 */
export function batchPathspecs(
  kept: ChangedFile[],
  changedPaths: string[] = [],
): string[][] {
  const directories = parentDirectories(changedPaths);
  const batches: string[][] = [];
  let batch: string[] = [];
  let size = 0;

  for (const file of kept) {
    const paths = changePaths(file);
    const isolated = isolatedPathspecs(paths, directories);
    if (isolated) {
      batches.push(...isolated);
      continue;
    }

    const includes = paths.map(includePath);
    const fileSize = includes.reduce((sum, p) => sum + p.length + 1, 0);
    if (batch.length > 0 && size + fileSize > MAX_PATHSPEC_CHARS) {
      batches.push(batch);
      batch = [];
      size = 0;
    }
    batch.push(...includes);
    size += fileSize;
  }

  if (batch.length > 0) batches.push(batch);
  return batches;
}

/**
 * Commands for a change that has other changed paths under one of its own
 * paths, or undefined when it has none. Each such path gets one exclude for
 * everything under it, however many files that is; the exclude never matches
 * the path itself, even when it is a submodule.
 *
 * When one side of a rename lies under the other (`foo` renamed to
 * `foo/bar`), that exclude would hide it, so each side gets a command of its
 * own and git shows a deletion and an addition instead of a rename.
 */
function isolatedPathspecs(
  paths: string[],
  directories: Set<string>,
): string[][] | undefined {
  const collisions = paths.filter((p) => directories.has(p));
  if (collisions.length === 0) return undefined;

  const nested = paths.some((p) =>
    collisions.some((dir) => p.startsWith(`${dir}/`)),
  );
  const groups = nested ? paths.map((p) => [p]) : [paths];
  return groups.map((group) => [
    ...group.map(includePath),
    ...group.filter((p) => directories.has(p)).map(excludeDescendants),
  ]);
}

function includePath(path: string): string {
  return `:(top,literal)${path}`;
}

function excludeDescendants(path: string): string {
  return `:(top,exclude,glob)${path.replace(/[*?[\]\\]/g, '\\$&')}/**`;
}

/** Every directory that contains one of `paths`, at any depth. */
function parentDirectories(paths: string[]): Set<string> {
  const directories = new Set<string>();
  for (const path of paths) {
    for (let i = path.indexOf('/'); i !== -1; i = path.indexOf('/', i + 1)) {
      directories.add(path.slice(0, i));
    }
  }
  return directories;
}

async function runGitDiff(args: string[]): Promise<string> {
  try {
    const { stdout } = await execFileAsync('git', args, {
      maxBuffer: MAX_BUFFER_BYTES,
    });
    return stdout;
  } catch (error: unknown) {
    // Like execDiff: keep the output of a git diff that exits non-zero with output.
    const err = error as { code?: unknown; stdout?: string };
    if (typeof err.code === 'number' && err.stdout) return err.stdout;
    throw error;
  }
}
