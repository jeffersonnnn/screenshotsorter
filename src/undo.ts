import { promises as fs } from 'node:fs';
import path from 'node:path';

/**
 * Minimal shape of a recorded move that can be reversed.
 * Journal entries are mapped onto this before undoing, which keeps
 * this module independent of the on-disk journal format.
 */
export interface UndoableMove {
  /** Original location of the screenshot before it was filed. */
  from: string;
  /** Location the screenshot was moved to. */
  to: string;
  /** ISO-8601 timestamp of when the move happened. */
  timestamp: string;
}

export type UndoStatus = 'restored' | 'pending' | 'missing' | 'conflict';

export interface UndoAction {
  move: UndoableMove;
  status: UndoStatus;
  reason?: string;
}

export interface UndoOptions {
  /** Only report what would happen; do not touch the filesystem. */
  dryRun?: boolean;
  /** Undo at most this many of the most recent moves. */
  limit?: number;
  /** Only undo moves that happened at or after this date. */
  since?: Date;
  /**
   * When set, empty directories left behind after restoring a file are
   * removed, walking upwards but never deleting this root itself.
   */
  pruneRoot?: string;
}

export interface UndoSummary {
  restored: number;
  pending: number;
  missing: number;
  conflict: number;
}

async function pathExists(target: string): Promise<boolean> {
  try {
    await fs.access(target);
    return true;
  } catch {
    return false;
  }
}

async function moveFile(src: string, dest: string): Promise<void> {
  await fs.mkdir(path.dirname(dest), { recursive: true });
  try {
    await fs.rename(src, dest);
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code !== 'EXDEV') throw err;
    // Cross-device move: fall back to copy + unlink.
    await fs.copyFile(src, dest);
    await fs.unlink(src);
  }
}

async function pruneEmptyDirs(startDir: string, root: string): Promise<void> {
  const resolvedRoot = path.resolve(root);
  let current = path.resolve(startDir);

  while (current !== resolvedRoot && current.startsWith(resolvedRoot + path.sep)) {
    try {
      const entries = await fs.readdir(current);
      if (entries.length > 0) return;
      await fs.rmdir(current);
    } catch {
      return;
    }
    current = path.dirname(current);
  }
}

/**
 * Orders moves newest-first and applies the `since` / `limit` filters.
 * Newest-first matters: if a file was moved twice, the later move must be
 * reversed before the earlier one.
 */
export function selectMoves(moves: UndoableMove[], options: UndoOptions = {}): UndoableMove[] {
  let selected = [...moves].sort(
    (a, b) => Date.parse(b.timestamp) - Date.parse(a.timestamp),
  );

  if (options.since) {
    const cutoff = options.since.getTime();
    selected = selected.filter((m) => Date.parse(m.timestamp) >= cutoff);
  }

  if (options.limit !== undefined && options.limit >= 0) {
    selected = selected.slice(0, options.limit);
  }

  return selected;
}

/**
 * Reverses previously recorded moves. Files whose filed copy has vanished are
 * reported as `missing`; files whose original location is now occupied are
 * reported as `conflict` and left untouched so nothing is ever overwritten.
 */
export async function undoMoves(
  moves: UndoableMove[],
  options: UndoOptions = {},
): Promise<UndoAction[]> {
  const actions: UndoAction[] = [];

  for (const move of selectMoves(moves, options)) {
    if (!(await pathExists(move.to))) {
      actions.push({ move, status: 'missing', reason: `no file at ${move.to}` });
      continue;
    }

    if (await pathExists(move.from)) {
      actions.push({ move, status: 'conflict', reason: `${move.from} already exists` });
      continue;
    }

    if (options.dryRun) {
      actions.push({ move, status: 'pending' });
      continue;
    }

    await moveFile(move.to, move.from);
    if (options.pruneRoot) {
      await pruneEmptyDirs(path.dirname(move.to), options.pruneRoot);
    }
    actions.push({ move, status: 'restored' });
  }

  return actions;
}

export function summarizeUndo(actions: UndoAction[]): UndoSummary {
  const summary: UndoSummary = { restored: 0, pending: 0, missing: 0, conflict: 0 };
  for (const action of actions) {
    summary[action.status] += 1;
  }
  return summary;
}
