import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  datedSubdir,
  resolveCollisionFreePath,
  splitExtension,
  withSuffix,
} from '../src/paths';

const existsIn =
  (taken: string[]) =>
  async (candidate: string): Promise<boolean> =>
    taken.includes(candidate);

describe('datedSubdir', () => {
  it('pads single-digit months', () => {
    expect(datedSubdir(new Date(2024, 2, 5))).toBe(path.join('2024', '03'));
  });

  it('uses local time at the end of a month', () => {
    const lateEvening = new Date(2024, 0, 31, 23, 45);
    expect(datedSubdir(lateEvening)).toBe(path.join('2024', '01'));
  });

  it('rejects invalid dates', () => {
    expect(() => datedSubdir(new Date('nope'))).toThrow(/invalid date/);
  });
});

describe('splitExtension / withSuffix', () => {
  it('keeps only the last extension', () => {
    expect(splitExtension('report.final.png')).toEqual({ base: 'report.final', ext: '.png' });
  });

  it('treats dotfiles as extensionless', () => {
    expect(withSuffix('.png', 2)).toBe('.png-2');
  });

  it('places the suffix before the extension', () => {
    expect(withSuffix('invoice-acme.png', 3)).toBe('invoice-acme-3.png');
  });
});

describe('resolveCollisionFreePath', () => {
  const dir = path.join('out', '2024', '05');

  it('returns the original name when free', async () => {
    const result = await resolveCollisionFreePath(dir, 'a.png', { exists: existsIn([]) });
    expect(result).toBe(path.join(dir, 'a.png'));
  });

  it('does not stack suffixes on repeated collisions', async () => {
    const taken = [path.join(dir, 'a.png'), path.join(dir, 'a-2.png')];
    const result = await resolveCollisionFreePath(dir, 'a.png', { exists: existsIn(taken) });
    expect(result).toBe(path.join(dir, 'a-3.png'));
  });

  it('honors in-batch reservations for dry runs', async () => {
    const reserved = new Set<string>();
    const exists = existsIn([]);
    const first = await resolveCollisionFreePath(dir, 'a.png', { exists, reserved });
    const second = await resolveCollisionFreePath(dir, 'a.png', { exists, reserved });
    expect(first).toBe(path.join(dir, 'a.png'));
    expect(second).toBe(path.join(dir, 'a-2.png'));
  });

  it('throws after exhausting attempts', async () => {
    await expect(
      resolveCollisionFreePath(dir, 'a.png', { exists: async () => true, maxAttempts: 3 }),
    ).rejects.toThrow(/after 3 attempts/);
  });
});
