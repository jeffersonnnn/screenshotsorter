import { describe, expect, it } from 'vitest';
import { formatBytes, formatDuration, formatRename, pluralize, truncateMiddle } from '../src/format';

describe('formatBytes', () => {
  it('formats small values in bytes', () => {
    expect(formatBytes(0)).toBe('0 B');
    expect(formatBytes(512)).toBe('512 B');
  });

  it('uses one decimal below 10 and trims trailing zero', () => {
    expect(formatBytes(1536)).toBe('1.5 KB');
    expect(formatBytes(1024)).toBe('1 KB');
  });

  it('rounds larger values', () => {
    expect(formatBytes(10 * 1024 * 1024)).toBe('10 MB');
  });

  it('steps up a unit instead of printing 1024', () => {
    expect(formatBytes(1024 * 1024 - 1)).toBe('1 MB');
  });

  it('clamps invalid input', () => {
    expect(formatBytes(-5)).toBe('0 B');
    expect(formatBytes(Number.NaN)).toBe('0 B');
  });
});

describe('formatDuration', () => {
  it('formats milliseconds, seconds and minutes', () => {
    expect(formatDuration(250)).toBe('250ms');
    expect(formatDuration(1500)).toBe('1.5s');
    expect(formatDuration(2000)).toBe('2s');
    expect(formatDuration(65_000)).toBe('1m 5s');
    expect(formatDuration(120_000)).toBe('2m');
  });

  it('clamps negative input', () => {
    expect(formatDuration(-10)).toBe('0ms');
  });
});

describe('pluralize', () => {
  it('handles singular and plural forms', () => {
    expect(pluralize(1, 'file')).toBe('1 file');
    expect(pluralize(0, 'file')).toBe('0 files');
    expect(pluralize(2, 'match', 'matches')).toBe('2 matches');
  });
});

describe('truncateMiddle', () => {
  it('returns short strings unchanged', () => {
    expect(truncateMiddle('abc', 5)).toBe('abc');
  });

  it('collapses the middle of long strings', () => {
    expect(truncateMiddle('abcdefghij', 5)).toBe('ab\u2026ij');
  });

  it('handles tiny limits', () => {
    expect(truncateMiddle('abcdef', 1)).toBe('\u2026');
    expect(truncateMiddle('abcdef', 0)).toBe('');
  });
});

describe('formatRename', () => {
  it('joins paths with an arrow', () => {
    expect(formatRename('a.png', 'b.png')).toBe('a.png \u2192 b.png');
  });
});
