import { stat as fsStat } from 'node:fs/promises';

/**
 * Minimal file snapshot used to decide whether a file is still being written.
 */
export interface FileSnapshot {
  size: number;
  mtimeMs: number;
}

export interface SettleOptions {
  /** Delay between successive stat checks, in milliseconds. */
  intervalMs?: number;
  /** Number of consecutive identical snapshots required to consider the file settled. */
  stableChecks?: number;
  /** Give up after this many milliseconds. */
  timeoutMs?: number;
  /** Injectable stat implementation (useful for tests). */
  stat?: (path: string) => Promise<FileSnapshot>;
  /** Injectable sleep implementation (useful for tests). */
  sleep?: (ms: number) => Promise<void>;
  /** Injectable clock (useful for tests). */
  now?: () => number;
}

export interface SettleResult {
  size: number;
  waitedMs: number;
  checks: number;
}

export class SettleTimeoutError extends Error {
  constructor(
    public readonly filePath: string,
    public readonly waitedMs: number,
  ) {
    super(`File did not finish writing within ${waitedMs}ms: ${filePath}`);
    this.name = 'SettleTimeoutError';
  }
}

export const DEFAULT_SETTLE_OPTIONS = {
  intervalMs: 250,
  stableChecks: 2,
  timeoutMs: 10_000,
} as const;

const defaultSleep = (ms: number): Promise<void> =>
  new Promise((resolve) => setTimeout(resolve, ms));

const defaultStat = async (path: string): Promise<FileSnapshot> => {
  const s = await fsStat(path);
  return { size: s.size, mtimeMs: s.mtimeMs };
};

function isMissingFileError(err: unknown): boolean {
  return (
    typeof err === 'object' &&
    err !== null &&
    'code' in err &&
    ((err as NodeJS.ErrnoException).code === 'ENOENT' ||
      (err as NodeJS.ErrnoException).code === 'EBUSY')
  );
}

function sameSnapshot(a: FileSnapshot, b: FileSnapshot): boolean {
  return a.size === b.size && a.mtimeMs === b.mtimeMs;
}

/**
 * Polls a file until its size and mtime stop changing.
 *
 * Screenshot tools often create the file first and stream image data into it
 * afterwards, so running OCR as soon as the watcher fires can read a truncated
 * PNG. Empty files and files that temporarily vanish are treated as unsettled.
 */
export async function waitForStableFile(
  filePath: string,
  options: SettleOptions = {},
): Promise<SettleResult> {
  const intervalMs = options.intervalMs ?? DEFAULT_SETTLE_OPTIONS.intervalMs;
  const stableChecks = Math.max(1, options.stableChecks ?? DEFAULT_SETTLE_OPTIONS.stableChecks);
  const timeoutMs = options.timeoutMs ?? DEFAULT_SETTLE_OPTIONS.timeoutMs;
  const stat = options.stat ?? defaultStat;
  const sleep = options.sleep ?? defaultSleep;
  const now = options.now ?? Date.now;

  const startedAt = now();
  let previous: FileSnapshot | null = null;
  let stableCount = 0;
  let checks = 0;

  for (;;) {
    let current: FileSnapshot | null = null;
    try {
      current = await stat(filePath);
    } catch (err) {
      if (!isMissingFileError(err)) throw err;
    }
    checks += 1;

    if (current && current.size > 0 && previous && sameSnapshot(previous, current)) {
      stableCount += 1;
    } else {
      stableCount = 0;
    }

    if (current && stableCount >= stableChecks) {
      return { size: current.size, waitedMs: now() - startedAt, checks };
    }

    previous = current;

    const elapsed = now() - startedAt;
    if (elapsed >= timeoutMs) {
      throw new SettleTimeoutError(filePath, elapsed);
    }

    await sleep(intervalMs);
  }
}
