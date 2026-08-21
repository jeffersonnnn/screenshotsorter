import { describe, expect, it } from 'vitest';
import { RunSummary, formatDuration, formatSummary } from '../src/summary';

function fakeClock(times: number[]): () => number {
  let i = 0;
  return () => times[Math.min(i++, times.length - 1)];
}

describe('RunSummary', () => {
  it('counts outcomes by kind', () => {
    const summary = new RunSummary(fakeClock([0, 10]));
    summary.moved('/in/a.png', '/out/2024/05/a.png', 'receipts');
    summary.moved('/in/b.png', '/out/2024/05/b.png');
    summary.skipped('/in/c.png', 'duplicate');
    summary.failed('/in/d.png', new Error('ocr crashed'));

    expect(summary.counts).toEqual({ moved: 2, skipped: 1, failed: 1, total: 4 });
  });

  it('groups moved files by route, sorted by count then name', () => {
    const summary = new RunSummary();
    summary.moved('/a.png', '/x/a.png', 'receipts');
    summary.moved('/b.png', '/x/b.png', 'receipts');
    summary.moved('/c.png', '/x/c.png', 'code');
    summary.moved('/d.png', '/x/d.png');

    expect(summary.routeBreakdown()).toEqual([
      ['receipts', 2],
      ['code', 1],
      ['default', 1],
    ]);
  });

  it('stringifies non-Error failures', () => {
    const summary = new RunSummary();
    summary.failed('/a.png', 'EACCES');
    const [outcome] = summary.all();
    expect(outcome).toMatchObject({ kind: 'failed', error: 'EACCES' });
  });
});

describe('formatDuration', () => {
  it('uses milliseconds under one second', () => {
    expect(formatDuration(420)).toBe('420ms');
  });

  it('uses seconds with one decimal above one second', () => {
    expect(formatDuration(1530)).toBe('1.5s');
  });
});

describe('formatSummary', () => {
  it('reports an empty run', () => {
    expect(formatSummary(new RunSummary())).toBe('Summary: no screenshots processed');
  });

  it('uses dry-run wording', () => {
    const summary = new RunSummary(fakeClock([0, 250]));
    summary.moved('/in/a.png', '/out/a.png', 'receipts');

    const output = formatSummary(summary, { dryRun: true });
    expect(output.split('\n')[0]).toBe(
      'Summary (dry run): 1 would be moved, 0 skipped, 0 failed in 250ms',
    );
    expect(output).toContain('  receipts: 1');
  });

  it('always lists failures but only lists skips when verbose', () => {
    const summary = new RunSummary(fakeClock([0, 5]));
    summary.skipped('/in/dup.png', 'duplicate of /out/x.png');
    summary.failed('/in/bad.png', new Error('unreadable image'));

    const quiet = formatSummary(summary);
    expect(quiet).toContain('  x bad.png: unreadable image');
    expect(quiet).not.toContain('Skipped:');

    const verbose = formatSummary(summary, { verbose: true });
    expect(verbose).toContain('Skipped:');
    expect(verbose).toContain('  - dup.png: duplicate of /out/x.png');
  });
});
