import { describe, expect, it } from 'vitest';
import { RunSummary, formatDuration, pluralize } from '../src/summary';

describe('pluralize', () => {
  it('uses singular for exactly one', () => {
    expect(pluralize(1, 'file')).toBe('file');
  });

  it('uses plural for zero and many', () => {
    expect(pluralize(0, 'file')).toBe('files');
    expect(pluralize(3, 'file')).toBe('files');
  });

  it('accepts an explicit plural form', () => {
    expect(pluralize(2, 'entry', 'entries')).toBe('entries');
  });
});

describe('formatDuration', () => {
  it('formats sub-second durations in milliseconds', () => {
    expect(formatDuration(42)).toBe('42ms');
  });

  it('formats seconds with one decimal', () => {
    expect(formatDuration(1250)).toBe('1.3s');
  });

  it('formats minutes and seconds', () => {
    expect(formatDuration(125_000)).toBe('2m 5s');
    expect(formatDuration(120_000)).toBe('2m');
  });

  it('clamps negative values to zero', () => {
    expect(formatDuration(-5)).toBe('0ms');
  });
});

describe('RunSummary', () => {
  it('reports when there was nothing to do', () => {
    let t = 0;
    const summary = new RunSummary(() => t);
    t = 10;
    expect(summary.format()).toBe('Done: 0 files in 10ms\n  nothing to do');
  });

  it('uses singular wording for a single file', () => {
    let t = 0;
    const summary = new RunSummary(() => t);
    summary.record({ kind: 'moved', source: 'a.png', destination: '2024/05/a.png' });
    t = 5;
    expect(summary.format().split('\n')[0]).toBe('Done: 1 file in 5ms');
  });

  it('aligns rows and omits zero counts', () => {
    let t = 0;
    const summary = new RunSummary(() => t);
    for (let i = 0; i < 12; i += 1) {
      summary.record({ kind: 'moved', source: `shot-${i}.png` });
    }
    summary.record({ kind: 'duplicate', source: 'dup.png' });
    t = 1500;

    expect(summary.format()).toBe(
      ['Done: 13 files in 1.5s', '  moved       12', '  duplicates   1'].join('\n'),
    );
  });

  it('labels dry runs and lists failures by basename', () => {
    let t = 0;
    const summary = new RunSummary(() => t);
    summary.record({ kind: 'previewed', source: '/home/me/Desktop/one.png' });
    summary.record({ kind: 'failed', source: '/home/me/Desktop/two.png', reason: 'OCR timed out' });
    summary.record({ kind: 'failed', source: '/home/me/Desktop/three.png' });
    t = 200;

    const output = summary.format({ dryRun: true });
    expect(output).toBe(
      [
        'Dry run: 3 files in 200ms',
        '  would move  1',
        '  failed      2',
        '',
        'Failures:',
        '  - two.png: OCR timed out',
        '  - three.png',
      ].join('\n'),
    );
    expect(summary.hasFailures()).toBe(true);
  });

  it('tallies counts per outcome', () => {
    const summary = new RunSummary(() => 0);
    summary.record({ kind: 'skipped', source: 'x.txt' });
    summary.record({ kind: 'skipped', source: 'y.txt' });
    summary.record({ kind: 'moved', source: 'z.png' });

    expect(summary.total).toBe(3);
    expect(summary.counts()).toEqual({
      moved: 1,
      previewed: 0,
      skipped: 2,
      duplicate: 0,
      failed: 0,
    });
    expect(summary.hasFailures()).toBe(false);
  });
});
