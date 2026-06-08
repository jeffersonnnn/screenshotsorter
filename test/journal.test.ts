import { promises as fs } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { MoveJournal } from '../src/journal';

let dir: string;
let journal: MoveJournal;

async function exists(p: string): Promise<boolean> {
  try {
    await fs.access(p);
    return true;
  } catch {
    return false;
  }
}

beforeEach(async () => {
  dir = await fs.mkdtemp(path.join(os.tmpdir(), 'screenshotsorter-journal-'));
  journal = new MoveJournal(path.join(dir, 'state', 'journal.jsonl'));
});

afterEach(async () => {
  await fs.rm(dir, { recursive: true, force: true });
});

describe('MoveJournal', () => {
  it('returns an empty list when no journal exists', async () => {
    expect(await journal.read()).toEqual([]);
  });

  it('records entries and reads them back in order', async () => {
    await journal.record(path.join(dir, 'a.png'), path.join(dir, '2024/01/a.png'));
    await journal.record(path.join(dir, 'b.png'), path.join(dir, '2024/01/b.png'));

    const entries = await journal.read();
    expect(entries).toHaveLength(2);
    expect(entries[0].from).toBe(path.join(dir, 'a.png'));
    expect(entries[1].to).toBe(path.join(dir, '2024/01/b.png'));
  });

  it('ignores malformed lines', async () => {
    await journal.record(path.join(dir, 'a.png'), path.join(dir, 'x/a.png'));
    await fs.appendFile(journal.path, '{not json\n', 'utf8');
    expect(await journal.read()).toHaveLength(1);
  });

  it('restores the most recent move and removes it from the journal', async () => {
    const from = path.join(dir, 'shot.png');
    const to = path.join(dir, '2024', '03', 'invoice-total.png');
    await fs.mkdir(path.dirname(to), { recursive: true });
    await fs.writeFile(to, 'data');
    await journal.record(from, to);

    const results = await journal.undo();

    expect(results[0].status).toBe('restored');
    expect(await exists(from)).toBe(true);
    expect(await exists(to)).toBe(false);
    expect(await journal.read()).toEqual([]);
  });

  it('does not touch files in dry-run mode', async () => {
    const from = path.join(dir, 'shot.png');
    const to = path.join(dir, 'moved.png');
    await fs.writeFile(to, 'data');
    await journal.record(from, to);

    const results = await journal.undo(1, { dryRun: true });

    expect(results[0].status).toBe('would-restore');
    expect(await exists(to)).toBe(true);
    expect(await exists(from)).toBe(false);
    expect(await journal.read()).toHaveLength(1);
  });

  it('skips entries whose moved file is missing', async () => {
    await journal.record(path.join(dir, 'a.png'), path.join(dir, 'gone.png'));

    const results = await journal.undo();

    expect(results[0].status).toBe('skipped');
    expect(results[0].reason).toMatch(/no longer exists/);
    expect(await journal.read()).toHaveLength(1);
  });

  it('rejects invalid undo counts', async () => {
    await expect(journal.undo(0)).rejects.toThrow(RangeError);
  });
});
