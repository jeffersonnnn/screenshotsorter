import { describe, expect, it } from 'vitest';
import {
  displayPath,
  findDestinationConflicts,
  formatPlan,
  summarizePlan,
  truncateMiddle,
  type PlannedMove,
} from '../src/preview';

const cwd = '/home/user/Desktop';

describe('truncateMiddle', () => {
  it('returns short strings untouched', () => {
    expect(truncateMiddle('abc', 5)).toBe('abc');
  });

  it('keeps both ends of long strings', () => {
    const out = truncateMiddle('abcdefghij', 5);
    expect(out).toHaveLength(5);
    expect(out.startsWith('ab')).toBe(true);
    expect(out.endsWith('ij')).toBe(true);
  });
});

describe('displayPath', () => {
  it('shows paths relative to cwd when nested', () => {
    expect(displayPath('/home/user/Desktop/2024/05/a.png', cwd)).toBe('2024/05/a.png');
  });

  it('keeps absolute paths outside cwd', () => {
    expect(displayPath('/tmp/a.png', cwd)).toBe('/tmp/a.png');
  });
});

describe('plan analysis', () => {
  const moves: PlannedMove[] = [
    {
      source: '/home/user/Desktop/Screenshot 1.png',
      destination: '/home/user/Desktop/receipts/2024/05/invoice-acme.png',
      rule: 'receipts',
    },
    {
      source: '/home/user/Desktop/Screenshot 2.png',
      destination: '/home/user/Desktop/receipts/2024/05/invoice-acme.png',
      rule: 'receipts',
    },
    {
      source: '/home/user/Desktop/Screenshot 3.png',
      destination: '/home/user/Desktop/2024/05/terminal-output.png',
    },
  ];

  it('detects colliding destinations', () => {
    const conflicts = findDestinationConflicts(moves);
    expect(conflicts).toHaveLength(1);
    expect(conflicts[0].sources).toHaveLength(2);
  });

  it('counts moves per rule', () => {
    const summary = summarizePlan(moves);
    expect(summary.total).toBe(3);
    expect(summary.byRule).toEqual({ receipts: 2, '(default)': 1 });
    expect(summary.unchanged).toBe(0);
  });

  it('renders a readable plan without color', () => {
    const output = formatPlan(moves, { cwd });
    expect(output).toContain('Dry run: 3 files would be moved');
    expect(output).toContain('[receipts]');
    expect(output).toContain('destination collision');
    expect(output).toContain('No files were changed');
    expect(output).not.toContain('\u001b[');
  });

  it('handles an empty plan', () => {
    expect(formatPlan([], { cwd })).toBe('Dry run: no screenshots to process.');
  });
});
