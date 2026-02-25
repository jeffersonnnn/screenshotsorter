import { promises as fs } from "fs";
import * as path from "path";

/**
 * Return the relative YYYY/MM subdirectory for a given date.
 */
export function datedSubdir(date: Date): string {
  const year = date.getFullYear().toString();
  const month = (date.getMonth() + 1).toString().padStart(2, "0");
  return path.join(year, month);
}

/**
 * Compute the full destination directory, optionally nested under a
 * routing folder (e.g. "receipts").
 */
export function resolveTargetDir(outputRoot: string, date: Date, routeFolder?: string): string {
  const base = routeFolder ? path.join(outputRoot, routeFolder) : outputRoot;
  return path.join(base, datedSubdir(date));
}

async function exists(filePath: string): Promise<boolean> {
  try {
    await fs.access(filePath);
    return true;
  } catch {
    return false;
  }
}

/**
 * Find a filename in `dir` that does not collide with an existing file
 * or with names already reserved during the current run.
 */
export async function resolveCollisionSafePath(
  dir: string,
  baseName: string,
  extension: string,
  reserved: Set<string> = new Set<string>()
): Promise<string> {
  const ext = extension.startsWith(".") ? extension : `.${extension}`;
  let candidate = path.join(dir, `${baseName}${ext}`);
  let counter = 2;

  while (reserved.has(candidate) || (await exists(candidate))) {
    candidate = path.join(dir, `${baseName}-${counter}${ext}`);
    counter += 1;
  }

  reserved.add(candidate);
  return candidate;
}

/**
 * Ensure the destination directory exists.
 */
export async function ensureDir(dir: string): Promise<void> {
  await fs.mkdir(dir, { recursive: true });
}
