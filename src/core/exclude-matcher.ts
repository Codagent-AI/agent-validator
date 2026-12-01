import picomatch from 'picomatch';

const GLOB_CHARS = /[*?[{]/;

/**
 * Build a predicate for an entry point's `exclude` patterns. It decides both
 * whether a changed file triggers the entry point and whether the file is in
 * the entry point's review diff, so the two always agree.
 *
 * Paths are repository-relative. A glob pattern matches with picomatch. A plain
 * pattern matches that path and everything under it.
 */
export function createExcludeMatcher(
  patterns?: readonly string[],
): (file: string) => boolean {
  if (!patterns || patterns.length === 0) return () => false;

  const matchers = patterns
    .filter((pattern) => GLOB_CHARS.test(pattern))
    .map((pattern) => picomatch(pattern));
  const prefixes = patterns.filter((pattern) => !GLOB_CHARS.test(pattern));

  return (file) =>
    prefixes.some((p) => file === p || file.startsWith(`${p}/`)) ||
    matchers.some((matches) => matches(file));
}
