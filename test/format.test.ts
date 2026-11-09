import { describe, expect, it } from 'vitest';
import { formatDuration, pluralize, truncateMiddle } from '../src/format';

describe('pluralize', () => {
  it('uses the singular form for exactly one', () => {
    expect(pluralize(1, 'screenshot')).toBe('1 screenshot');
  });

  it('uses the plural form for zero and many', () => {
    expect(pluralize(0, 'screenshot')).toBe('0 screenshots');
    expect(pluralize(4, 'screenshot')).toBe('4 screenshots');
  });

  it('accepts an explicit plural', () => {
    expect(pluralize(2, 'directory', 'directories')).toBe('2 directories');
  });
});

describe('formatDuration', () => {
  it('formats sub-second durations in milliseconds', () => {
    expect(formatDuration(850)).toBe('850ms');
  });

  it('formats seconds with one decimal place', () => {
    expect(formatDuration(1234)).toBe('1.2s');
  });

  it('formats minutes with zero-padded seconds', () => {
    expect(formatDuration(125_000)).toBe('2m 05s');
  });

  it('does not render 60.0s near the minute boundary', () => {
    expect(formatDuration(59_970)).toBe('1m 00s');
  });

  it('guards against negative or invalid input', () => {
    expect(formatDuration(-5)).toBe('0ms');
    expect(formatDuration(Number.NaN)).toBe('0ms');
  });
});

describe('truncateMiddle', () => {
  it('returns short strings unchanged', () => {
    expect(truncateMiddle('short.png', 20)).toBe('short.png');
  });

  it('keeps both ends of long strings', () => {
    const result = truncateMiddle('/Users/me/Desktop/Screenshot 2024-01-01.png', 20);
    expect(result).toHaveLength(20);
    expect(result.startsWith('/Users/m')).toBe(true);
    expect(result.endsWith('01.png')).toBe(true);
    expect(result).toContain('...');
  });

  it('handles tiny limits', () => {
    expect(truncateMiddle('abcdef', 2)).toBe('..');
    expect(truncateMiddle('abcdef', 0)).toBe('');
  });
});
