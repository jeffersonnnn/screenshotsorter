import { readdir, stat } from 'node:fs/promises';
import path from 'node:path';

/**
 * Backfill support: the watcher only reacts to files that appear after it
 * starts. This module finds screenshots that are already sitting in the watch
 * folder so they can be pushed through the same pipeline once, oldest first.
 */

export interface BackfillOptions {
  /** File extensions to consider, case-insensitive. Leading dot optional. */
  extensions?: string[];
  /** Skip files modified more recently than this (they may still be writing). */
  minAgeMs?: number;
  /** Override the current time, mainly for tests. */
  now?: number;
  /** Maximum number of candidates to return. */
  limit?: number;
}

export interface BackfillCandidate {
  path: string;
  size: number;
  mtimeMs: number;
}

export interface BackfillFailure {
  path: string;
  error: string;
}

export interface BackfillResult {
  processed: string[];
  failed: BackfillFailure[];
}

export const DEFAULT_BACKFILL_EXTENSIONS = ['.png', '.jpg', '.jpeg', '.webp'];

function normalizeExt(ext: string): string {
  const lower = ext.trim().toLowerCase();
  return lower.startsWith('.') ? lower : `.${lower}`;
}

export async function findBackfillCandidates(
  dir: string,
  options: BackfillOptions = {},
): Promise<BackfillCandidate[]> {
  const extensions = (options.extensions ?? DEFAULT_BACKFILL_EXTENSIONS).map(normalizeExt);
  const now = options.now ?? Date.now();
  const minAgeMs = options.minAgeMs ?? 0;

  const entries = await readdir(dir, { withFileTypes: true });
  const candidates: BackfillCandidate[] = [];

  for (const entry of entries) {
    if (!entry.isFile()) continue;
    if (entry.name.startsWith('.')) continue;

    const ext = path.extname(entry.name).toLowerCase();
    if (!extensions.includes(ext)) continue;

    const fullPath = path.join(dir, entry.name);
    let info;
    try {
      info = await stat(fullPath);
    } catch {
      // File vanished between readdir and stat; nothing to do.
      continue;
    }

    if (info.size === 0) continue;
    if (now - info.mtimeMs < minAgeMs) continue;

    candidates.push({ path: fullPath, size: info.size, mtimeMs: info.mtimeMs });
  }

  candidates.sort((a, b) => a.mtimeMs - b.mtimeMs || a.path.localeCompare(b.path));

  if (options.limit !== undefined) {
    return candidates.slice(0, Math.max(0, options.limit));
  }
  return candidates;
}

/**
 * Runs `handle` sequentially over every backfill candidate. Sequential
 * processing keeps OCR memory usage predictable and preserves chronological
 * ordering for collision-safe naming. Errors are collected, not thrown.
 */
export async function runBackfill(
  dir: string,
  handle: (filePath: string) => Promise<void>,
  options: BackfillOptions = {},
): Promise<BackfillResult> {
  const candidates = await findBackfillCandidates(dir, options);
  const result: BackfillResult = { processed: [], failed: [] };

  for (const candidate of candidates) {
    try {
      await handle(candidate.path);
      result.processed.push(candidate.path);
    } catch (err) {
      result.failed.push({
        path: candidate.path,
        error: err instanceof Error ? err.message : String(err),
      });
    }
  }

  return result;
}
