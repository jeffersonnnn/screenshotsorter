import { mkdtemp, mkdir, rm, utimes, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { findBackfillCandidates, runBackfill } from '../src/backfill';

let dir: string;

async function touch(name: string, mtimeSec: number, content = 'data'): Promise<string> {
  const full = path.join(dir, name);
  await writeFile(full, content);
  await utimes(full, mtimeSec, mtimeSec);
  return full;
}

beforeEach(async () => {
  dir = await mkdtemp(path.join(os.tmpdir(), 'screenshotsorter-backfill-'));
});

afterEach(async () => {
  await rm(dir, { recursive: true, force: true });
});

describe('findBackfillCandidates', () => {
  it('returns image files sorted oldest first', async () => {
    const newer = await touch('b.png', 2000);
    const older = await touch('a.JPG', 1000);
    await touch('notes.txt', 500);

    const result = await findBackfillCandidates(dir);
    expect(result.map((c) => c.path)).toEqual([older, newer]);
  });

  it('skips hidden files, directories and empty files', async () => {
    await touch('.hidden.png', 1000);
    await touch('empty.png', 1000, '');
    await mkdir(path.join(dir, 'folder.png'));
    const keep = await touch('keep.png', 1000);

    const result = await findBackfillCandidates(dir);
    expect(result.map((c) => c.path)).toEqual([keep]);
  });

  it('honours minAgeMs, custom extensions and limit', async () => {
    await touch('fresh.png', 9999);
    const old1 = await touch('old1.webp', 1000);
    await touch('old2.webp', 1100);
    await touch('old3.png', 1200);

    const result = await findBackfillCandidates(dir, {
      extensions: ['webp'],
      minAgeMs: 5000 * 1000,
      now: 10000 * 1000,
      limit: 1,
    });
    expect(result.map((c) => c.path)).toEqual([old1]);
  });
});

describe('runBackfill', () => {
  it('processes files sequentially and collects failures', async () => {
    const good = await touch('good.png', 1000);
    const bad = await touch('bad.png', 2000);
    const seen: string[] = [];

    const result = await runBackfill(dir, async (file) => {
      seen.push(file);
      if (file === bad) throw new Error('ocr failed');
    });

    expect(seen).toEqual([good, bad]);
    expect(result.processed).toEqual([good]);
    expect(result.failed).toEqual([{ path: bad, error: 'ocr failed' }]);
  });
});
