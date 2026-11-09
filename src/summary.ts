import { formatDuration, pluralize, truncateMiddle } from './format';

export type SummaryOutcome = 'moved' | 'previewed' | 'skipped' | 'duplicate' | 'failed';

export interface SummaryEntry {
  source: string;
  destination?: string;
  outcome: SummaryOutcome;
  reason?: string;
}

export interface Summary {
  entries: SummaryEntry[];
  startedAt: number;
  finishedAt?: number;
}

export interface FormatSummaryOptions {
  dryRun?: boolean;
  maxPathLength?: number;
}

const OUTCOME_ORDER: SummaryOutcome[] = ['moved', 'previewed', 'duplicate', 'skipped', 'failed'];

export function createSummary(now: number = Date.now()): Summary {
  return { entries: [], startedAt: now };
}

export function recordEntry(summary: Summary, entry: SummaryEntry): void {
  summary.entries.push(entry);
}

export function finishSummary(summary: Summary, now: number = Date.now()): Summary {
  summary.finishedAt = now;
  return summary;
}

export function countByOutcome(summary: Summary): Record<SummaryOutcome, number> {
  const counts: Record<SummaryOutcome, number> = {
    moved: 0,
    previewed: 0,
    skipped: 0,
    duplicate: 0,
    failed: 0,
  };
  for (const entry of summary.entries) {
    counts[entry.outcome] += 1;
  }
  return counts;
}

export function formatSummary(summary: Summary, options: FormatSummaryOptions = {}): string {
  const { dryRun = false, maxPathLength = 60 } = options;
  const total = summary.entries.length;
  const elapsed = (summary.finishedAt ?? Date.now()) - summary.startedAt;
  const verb = dryRun ? 'Previewed' : 'Sorted';

  if (total === 0) {
    return `${verb} 0 screenshots - nothing to do.`;
  }

  const lines: string[] = [`${verb} ${pluralize(total, 'screenshot')} in ${formatDuration(elapsed)}`];

  const counts = countByOutcome(summary);
  const breakdown = OUTCOME_ORDER.filter((outcome) => counts[outcome] > 0)
    .map((outcome) => `${outcome}: ${counts[outcome]}`)
    .join(', ');
  if (breakdown) {
    lines.push(`  ${breakdown}`);
  }

  const failures = summary.entries.filter((entry) => entry.outcome === 'failed');
  if (failures.length > 0) {
    lines.push('');
    lines.push(`  ${pluralize(failures.length, 'failure')}:`);
    for (const failure of failures) {
      const source = truncateMiddle(failure.source, maxPathLength);
      lines.push(`    x ${source}${failure.reason ? ` - ${failure.reason}` : ''}`);
    }
  }

  return lines.join('\n');
}
