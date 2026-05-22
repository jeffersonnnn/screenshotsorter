import path from 'node:path';
import { access } from 'node:fs/promises';
import { constants } from 'node:fs';

/**
 * Async predicate used to decide whether a candidate path is already taken.
 * Injected so dry-run previews and tests can simulate a filesystem without
 * touching disk.
 */
export type ExistsFn = (candidate: string) => Promise<boolean>;

export const MAX_COLLISION_ATTEMPTS = 1000;

export async function pathExists(candidate: string): Promise<boolean> {
  try {
    await access(candidate, constants.F_OK);
    return true;
  } catch {
    return false;
  }
}

function pad2(value: number): string {
  return String(value).padStart(2, '0');
}

/**
 * Returns the relative `YYYY/MM` segment for a given date.
 */
export function datedSubdir(date: Date): string {
  return path.join(String(date.getFullYear()), pad2(date.getMonth() + 1));
}

/**
 * Joins a root folder with the dated `YYYY/MM` segment.
 */
export function buildDatedDir(root: string, date: Date): string {
  return path.join(root, datedSubdir(date));
}

/**
 * Lowercases an extension and guarantees a leading dot.
 * Returns an empty string when no extension is present.
 */
export function normalizeExtension(ext: string): string {
  const trimmed = ext.trim().toLowerCase();
  if (trimmed === '' || trimmed === '.') {
    return '';
  }
  return trimmed.startsWith('.') ? trimmed : `.${trimmed}`;
}

/**
 * Finds the first free path of the form `dir/base.ext`, `dir/base-2.ext`,
 * `dir/base-3.ext`, ... using the supplied existence check.
 */
export async function findAvailablePath(
  dir: string,
  baseName: string,
  ext: string,
  exists: ExistsFn = pathExists,
): Promise<string> {
  const normalizedExt = normalizeExtension(ext);

  for (let attempt = 0; attempt < MAX_COLLISION_ATTEMPTS; attempt++) {
    const suffix = attempt === 0 ? '' : `-${attempt + 1}`;
    const candidate = path.join(dir, `${baseName}${suffix}${normalizedExt}`);
    if (!(await exists(candidate))) {
      return candidate;
    }
  }

  throw new Error(
    `Unable to find a free filename for "${baseName}${normalizedExt}" in ${dir} after ${MAX_COLLISION_ATTEMPTS} attempts`,
  );
}
