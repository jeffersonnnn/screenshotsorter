import { promises as fs } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { selectMoves, summarizeUndo, undoMoves, type UndoableMove } from '../src/undo';

let tmp: string;

async function touch(file: string, contents = 'png'): Promise<void> {
  await fs.mkdir(path.dirname(file), { recursive: true });
  await fs.writeFile(file, contents);
}

async function exists(file: string): Promise<boolean> {
  try {
    await fs.access(file);
    return true;
  } catch {
    return false;
  }
}

beforeEach(async () => {
  tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'screenshotsorter-undo-'));
});

afterEach(async () => {
  await fs.rm(tmp, { recursive: true, force: true });
});

describe('selectMoves', () => {
  const moves: UndoableMove[] = [
    { from: 'a', to: 'A', timestamp: '2024-01-01T10:00:00Z' },
    { from: 'b', to: 'B', timestamp: '2024-01-03T10:00:00Z' },
    { from: 'c', to: 'C', timestamp: '2024-01-02T10:00:00Z' },
  ];

  it('orders newest first', () => {
    expect(selectMoves(moves).map((m) => m.from)).toEqual(['b', 'c', 'a']);
  });

  it('applies limit and since filters', () => {
    expect(selectMoves(moves, { limit: 1 }).map((m) => m.from)).toEqual(['b']);
    expect(
      selectMoves(moves, { since: new Date('2024-01-02T00:00:00Z') }).map((m) => m.from),
    ).toEqual(['b', 'c']);
  });
});

describe('undoMoves', () => {
  it('restores a filed screenshot and prunes empty dated folders', async () => {
    const inbox = path.join(tmp, 'Desktop', 'Screenshot 1.png');
    const sortedRoot = path.join(tmp, 'sorted');
    const filed = path.join(sortedRoot, '2024', '03', 'invoice-acme.png');
    await touch(filed);

    const actions = await undoMoves(
      [{ from: inbox, to: filed, timestamp: '2024-03-01T12:00:00Z' }],
      { pruneRoot: sortedRoot },
    );

    expect(actions[0].status).toBe('restored');
    expect(await exists(inbox)).toBe(true);
    expect(await exists(path.join(sortedRoot, '2024'))).toBe(false);
    expect(await exists(sortedRoot)).toBe(true);
  });

  it('does not touch files in dry-run mode', async () => {
    const inbox = path.join(tmp, 'shot.png');
    const filed = path.join(tmp, 'sorted', 'shot.png');
    await touch(filed);

    const actions = await undoMoves(
      [{ from: inbox, to: filed, timestamp: '2024-03-01T12:00:00Z' }],
      { dryRun: true },
    );

    expect(actions[0].status).toBe('pending');
    expect(await exists(filed)).toBe(true);
    expect(await exists(inbox)).toBe(false);
  });

  it('reports missing and conflicting entries without overwriting', async () => {
    const occupied = path.join(tmp, 'occupied.png');
    const filed = path.join(tmp, 'sorted', 'occupied.png');
    await touch(occupied, 'original');
    await touch(filed, 'filed');

    const actions = await undoMoves([
      { from: occupied, to: filed, timestamp: '2024-03-02T12:00:00Z' },
      {
        from: path.join(tmp, 'gone.png'),
        to: path.join(tmp, 'sorted', 'gone.png'),
        timestamp: '2024-03-01T12:00:00Z',
      },
    ]);

    expect(actions.map((a) => a.status)).toEqual(['conflict', 'missing']);
    expect(await fs.readFile(occupied, 'utf8')).toBe('original');
    expect(summarizeUndo(actions)).toEqual({
      restored: 0,
      pending: 0,
      missing: 1,
      conflict: 1,
    });
  });
});
