import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { DuplicateIndex, hashFile } from '../src/dedupe';

describe('dedupe', () => {
  let root: string;
  let incoming: string;
  let target: string;

  beforeEach(async () => {
    root = await mkdtemp(path.join(os.tmpdir(), 'screenshotsorter-dedupe-'));
    incoming = path.join(root, 'incoming');
    target = path.join(root, '2024', '05');
    await mkdir(incoming, { recursive: true });
    await mkdir(target, { recursive: true });
  });

  afterEach(async () => {
    await rm(root, { recursive: true, force: true });
  });

  it('hashes identical content to the same digest', async () => {
    const a = path.join(incoming, 'a.png');
    const b = path.join(incoming, 'b.png');
    await writeFile(a, 'same-bytes');
    await writeFile(b, 'same-bytes');
    expect(await hashFile(a)).toBe(await hashFile(b));
  });

  it('finds a byte-identical file in the target directory', async () => {
    const source = path.join(incoming, 'Screenshot 1.png');
    const existing = path.join(target, 'invoice-acme.png');
    await writeFile(source, 'pixels-123');
    await writeFile(existing, 'pixels-123');

    const match = await new DuplicateIndex().findDuplicate(source, target);
    expect(match?.existingPath).toBe(existing);
    expect(match?.hash).toMatch(/^[0-9a-f]{64}$/);
  });

  it('ignores files with the same size but different content', async () => {
    const source = path.join(incoming, 'shot.png');
    await writeFile(source, 'aaaa');
    await writeFile(path.join(target, 'other.png'), 'bbbb');

    expect(await new DuplicateIndex().findDuplicate(source, target)).toBeNull();
  });

  it('returns null when the target directory does not exist yet', async () => {
    const source = path.join(incoming, 'shot.png');
    await writeFile(source, 'data');

    const missing = path.join(root, '2030', '01');
    expect(await new DuplicateIndex().findDuplicate(source, missing)).toBeNull();
  });

  it('never reports a file as a duplicate of itself', async () => {
    const source = path.join(target, 'shot.png');
    await writeFile(source, 'data');

    expect(await new DuplicateIndex().findDuplicate(source, target)).toBeNull();
  });

  it('sees recorded files without rescanning the directory', async () => {
    const index = new DuplicateIndex();
    const first = path.join(incoming, 'first.png');
    await writeFile(first, 'unique');
    expect(await index.findDuplicate(first, target)).toBeNull();

    const moved = path.join(target, 'moved.png');
    await writeFile(moved, 'unique');
    await index.record(moved);

    const second = path.join(incoming, 'second.png');
    await writeFile(second, 'unique');
    const match = await index.findDuplicate(second, target);
    expect(match?.existingPath).toBe(moved);
  });

  it('skips candidates that disappear between indexing and hashing', async () => {
    const index = new DuplicateIndex();
    const source = path.join(incoming, 'shot.png');
    const ghost = path.join(target, 'ghost.png');
    await writeFile(source, 'xyz');
    await writeFile(path.join(target, 'unrelated.png'), 'abcdef');
    expect(await index.findDuplicate(source, target)).toBeNull();

    await writeFile(ghost, 'xyz');
    await index.record(ghost);
    await rm(ghost);

    expect(await index.findDuplicate(source, target)).toBeNull();
  });

  it('rescans after invalidate()', async () => {
    const index = new DuplicateIndex();
    const source = path.join(incoming, 'shot.png');
    await writeFile(source, 'later');
    expect(await index.findDuplicate(source, target)).toBeNull();

    const existing = path.join(target, 'later.png');
    await writeFile(existing, 'later');
    expect(await index.findDuplicate(source, target)).toBeNull();

    index.invalidate(target);
    expect((await index.findDuplicate(source, target))?.existingPath).toBe(existing);
  });
});
