import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  formatBytes,
  formatDuration,
  formatRename,
  pluralize,
  toDisplayPath,
  truncateMiddle,
} from '../src/format';

describe('formatBytes', () => {
  it('handles zero, negative and non-finite input', () => {
    expect(formatBytes(0)).toBe('0 B');
    expect(formatBytes(-5)).toBe('0 B');
    expect(formatBytes(Number.NaN)).toBe('0 B');
  });

  it('formats bytes, kilobytes and megabytes', () => {
    expect(formatBytes(512)).toBe('512 B');
    expect(formatBytes(1536)).toBe('1.5 KB');
    expect(formatBytes(10 * 1024)).toBe('10 KB');
    expect(formatBytes(3 * 1024 * 1024)).toBe('3.0 MB');
  });

  it('promotes values that round up to the next unit', () => {
    expect(formatBytes(1024 * 1024 - 1)).toBe('1.0 MB');
  });
});

describe('formatDuration', () => {
  it('formats milliseconds', () => {
    expect(formatDuration(0)).toBe('0ms');
    expect(formatDuration(340)).toBe('340ms');
  });

  it('rolls 999.6ms over to seconds', () => {
    expect(formatDuration(999.6)).toBe('1.0s');
  });

  it('formats seconds without trailing artifacts', () => {
    expect(formatDuration(1500)).toBe('1.5s');
    expect(formatDuration(9999)).toBe('10s');
    expect(formatDuration(12_300)).toBe('12s');
  });

  it('formats minutes with padded seconds', () => {
    expect(formatDuration(59_700)).toBe('1m 00s');
    expect(formatDuration(125_000)).toBe('2m 05s');
  });
});

describe('pluralize', () => {
  it('picks the right form', () => {
    expect(pluralize(1, 'file')).toBe('1 file');
    expect(pluralize(0, 'file')).toBe('0 files');
    expect(pluralize(2, 'entry', 'entries')).toBe('2 entries');
  });
});

describe('truncateMiddle', () => {
  it('leaves short strings untouched', () => {
    expect(truncateMiddle('short.png', 20)).toBe('short.png');
  });

  it('keeps both ends of long strings', () => {
    expect(truncateMiddle('abcdefghij', 7)).toBe('abc\u2026hij');
  });

  it('handles tiny limits', () => {
    expect(truncateMiddle('abcdef', 1)).toBe('\u2026');
    expect(truncateMiddle('abcdef', 0)).toBe('');
  });
});

describe('toDisplayPath / formatRename', () => {
  const cwd = path.resolve('/tmp/shots');

  it('shows paths inside cwd relative to it', () => {
    expect(toDisplayPath(path.join(cwd, '2024', '05', 'a.png'), cwd)).toBe('2024/05/a.png');
  });

  it('falls back to the original path outside cwd', () => {
    const outside = path.resolve('/var/elsewhere/b.png');
    expect(toDisplayPath(outside, cwd)).toBe(outside.split(path.sep).join('/'));
  });

  it('renders cwd itself as a dot', () => {
    expect(toDisplayPath(cwd, cwd)).toBe('.');
  });

  it('formats a rename with an arrow', () => {
    const from = path.join(cwd, 'Screenshot 2024-05-01.png');
    const to = path.join(cwd, '2024', '05', 'invoice-acme.png');
    expect(formatRename(from, to, cwd)).toBe('Screenshot 2024-05-01.png \u2192 2024/05/invoice-acme.png');
  });
});
