import { randomUUID } from 'node:crypto';
import { promises as fs } from 'node:fs';
import path from 'node:path';

/**
 * A single recorded move performed by the sorter.
 */
export interface JournalEntry {
  id: string;
  timestamp: string;
  from: string;
  to: string;
}

export type UndoStatus = 'restored' | 'would-restore' | 'skipped';

export interface UndoResult {
  entry: JournalEntry;
  status: UndoStatus;
  reason?: string;
}

export interface UndoOptions {
  /** When true, report what would be restored without touching the filesystem. */
  dryRun?: boolean;
}

async function pathExists(target: string): Promise<boolean> {
  try {
    await fs.access(target);
    return true;
  } catch {
    return false;
  }
}

function isJournalEntry(value: unknown): value is JournalEntry {
  if (typeof value !== 'object' || value === null) return false;
  const v = value as Record<string, unknown>;
  return (
    typeof v.id === 'string' &&
    typeof v.timestamp === 'string' &&
    typeof v.from === 'string' &&
    typeof v.to === 'string'
  );
}

/**
 * Rename a file, falling back to copy + unlink when the source and
 * destination live on different devices.
 */
async function moveFile(from: string, to: string): Promise<void> {
  try {
    await fs.rename(from, to);
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code !== 'EXDEV') throw err;
    await fs.copyFile(from, to);
    await fs.unlink(from);
  }
}

/**
 * Append-only JSON Lines journal of moves performed by the sorter.
 * Allows the most recent moves to be reverted.
 */
export class MoveJournal {
  constructor(private readonly filePath: string) {}

  get path(): string {
    return this.filePath;
  }

  async record(from: string, to: string): Promise<JournalEntry> {
    const entry: JournalEntry = {
      id: randomUUID(),
      timestamp: new Date().toISOString(),
      from: path.resolve(from),
      to: path.resolve(to),
    };
    await fs.mkdir(path.dirname(this.filePath), { recursive: true });
    await fs.appendFile(this.filePath, `${JSON.stringify(entry)}\n`, 'utf8');
    return entry;
  }

  async read(): Promise<JournalEntry[]> {
    let raw: string;
    try {
      raw = await fs.readFile(this.filePath, 'utf8');
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code === 'ENOENT') return [];
      throw err;
    }

    const entries: JournalEntry[] = [];
    for (const line of raw.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed) continue;
      try {
        const parsed: unknown = JSON.parse(trimmed);
        if (isJournalEntry(parsed)) entries.push(parsed);
      } catch {
        // Ignore malformed lines (e.g. a partially written final line).
      }
    }
    return entries;
  }

  /**
   * Revert the most recent `count` moves, newest first. Entries that are
   * successfully restored are removed from the journal; skipped entries
   * are kept so they can be inspected or retried.
   */
  async undo(count = 1, options: UndoOptions = {}): Promise<UndoResult[]> {
    if (!Number.isInteger(count) || count < 1) {
      throw new RangeError(`undo count must be a positive integer, got ${count}`);
    }

    const entries = await this.read();
    const targets = entries.slice(-count).reverse();
    const results: UndoResult[] = [];
    const restoredIds = new Set<string>();

    for (const entry of targets) {
      if (!(await pathExists(entry.to))) {
        results.push({ entry, status: 'skipped', reason: 'moved file no longer exists' });
        continue;
      }
      if (await pathExists(entry.from)) {
        results.push({ entry, status: 'skipped', reason: 'original location is occupied' });
        continue;
      }

      if (options.dryRun) {
        results.push({ entry, status: 'would-restore' });
        continue;
      }

      await fs.mkdir(path.dirname(entry.from), { recursive: true });
      await moveFile(entry.to, entry.from);
      restoredIds.add(entry.id);
      results.push({ entry, status: 'restored' });
    }

    if (restoredIds.size > 0) {
      await this.write(entries.filter((e) => !restoredIds.has(e.id)));
    }

    return results;
  }

  private async write(entries: JournalEntry[]): Promise<void> {
    const body = entries.map((e) => JSON.stringify(e)).join('\n');
    const tmp = `${this.filePath}.tmp`;
    await fs.writeFile(tmp, body ? `${body}\n` : '', 'utf8');
    await fs.rename(tmp, this.filePath);
  }
}
