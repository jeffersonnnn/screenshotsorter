import path from 'node:path';
import { promises as fs } from 'node:fs';

/**
 * Async predicate used to check whether a candidate path is taken.
 * Injectable so tests and dry-run mode avoid touching the real filesystem.
 */
export type ExistsFn = (candidate: string) => Promise<boolean>;

export interface CollisionOptions {
  /** Custom existence check. Defaults to a filesystem lookup. */
  exists?: ExistsFn;
  /**
   * Paths already claimed in the current batch but not yet written to disk.
   * This matters for dry runs, where nothing is moved, so two screenshots
   * with identical OCR text would otherwise preview the same target.
   */
  reserved?: Set<string>;
  /** Upper bound on suffix attempts before giving up. */
  maxAttempts?: number;
}

const DEFAULT_MAX_ATTEMPTS = 1000;

export async function pathExists(candidate: string): Promise<boolean> {
  try {
    await fs.access(candidate);
    return true;
  } catch {
    return false;
  }
}

/**
 * Returns the relative YYYY/MM folder for a given date.
 *
 * Uses local time on purpose: a screenshot taken at 23:30 on the last day of
 * a month should land in that month's folder, not the next one. The previous
 * implementation used the UTC getters and misfiled late-evening captures for
 * anyone east or west of UTC.
 */
export function datedSubdir(date: Date): string {
  if (Number.isNaN(date.getTime())) {
    throw new Error('Cannot build a dated folder from an invalid date');
  }
  const year = String(date.getFullYear());
  const month = String(date.getMonth() + 1).padStart(2, '0');
  return path.join(year, month);
}

export function datedDir(root: string, date: Date): string {
  return path.join(root, datedSubdir(date));
}

/**
 * Splits a file name into base and extension. Dotfiles such as `.png`
 * are treated as having no extension, matching path.extname semantics.
 */
export function splitExtension(fileName: string): { base: string; ext: string } {
  const ext = path.extname(fileName);
  const base = ext ? fileName.slice(0, -ext.length) : fileName;
  return { base, ext };
}

export function withSuffix(fileName: string, n: number): string {
  const { base, ext } = splitExtension(fileName);
  return `${base}-${n}${ext}`;
}

/**
 * Finds a path inside `dir` that is not already taken, appending `-2`, `-3`, …
 * before the extension when needed. The suffix is always derived from the
 * original name, so repeated collisions never stack (`a-2-3.png`).
 * The chosen path is added to `reserved` when a set is provided.
 */
export async function resolveCollisionFreePath(
  dir: string,
  fileName: string,
  options: CollisionOptions = {},
): Promise<string> {
  const exists = options.exists ?? pathExists;
  const reserved = options.reserved;
  const maxAttempts = options.maxAttempts ?? DEFAULT_MAX_ATTEMPTS;

  const isTaken = async (candidate: string): Promise<boolean> =>
    (reserved?.has(candidate) ?? false) || (await exists(candidate));

  let candidate = path.join(dir, fileName);
  if (!(await isTaken(candidate))) {
    reserved?.add(candidate);
    return candidate;
  }

  for (let n = 2; n <= maxAttempts; n += 1) {
    candidate = path.join(dir, withSuffix(fileName, n));
    if (!(await isTaken(candidate))) {
      reserved?.add(candidate);
      return candidate;
    }
  }

  throw new Error(
    `Could not find a free name for "${fileName}" in ${dir} after ${maxAttempts} attempts`,
  );
}
