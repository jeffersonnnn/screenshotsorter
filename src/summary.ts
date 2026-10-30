import { basename } from 'node:path';

export type OutcomeKind = 'moved' | 'previewed' | 'skipped' | 'duplicate' | 'failed';

export interface SummaryEntry {
  kind: OutcomeKind;
  source: string;
  destination?: string;
  reason?: string;
}

export interface FormatOptions {
  dryRun?: boolean;
  now?: number;
}

const ORDER: readonly OutcomeKind[] = ['moved', 'previewed', 'skipped', 'duplicate', 'failed'];

const LABELS: Record<OutcomeKind, string> = {
  moved: 'moved',
  previewed: 'would move',
  skipped: 'skipped',
  duplicate: 'duplicates',
  failed: 'failed',
};

export function pluralize(count: number, singular: string, plural = `${singular}s`): string {
  return count === 1 ? singular : plural;
}

export function formatDuration(ms: number): string {
  const safe = Math.max(0, Math.round(ms));
  if (safe < 1000) {
    return `${safe}ms`;
  }
  if (safe < 60_000) {
    return `${(safe / 1000).toFixed(1)}s`;
  }
  const minutes = Math.floor(safe / 60_000);
  const seconds = Math.floor((safe % 60_000) / 1000);
  return seconds === 0 ? `${minutes}m` : `${minutes}m ${seconds}s`;
}

export class RunSummary {
  private readonly entries: SummaryEntry[] = [];
  private readonly startedAt: number;

  constructor(private readonly now: () => number = Date.now) {
    this.startedAt = now();
  }

  record(entry: SummaryEntry): void {
    this.entries.push(entry);
  }

  get total(): number {
    return this.entries.length;
  }

  counts(): Record<OutcomeKind, number> {
    const result: Record<OutcomeKind, number> = {
      moved: 0,
      previewed: 0,
      skipped: 0,
      duplicate: 0,
      failed: 0,
    };
    for (const entry of this.entries) {
      result[entry.kind] += 1;
    }
    return result;
  }

  hasFailures(): boolean {
    return this.entries.some((entry) => entry.kind === 'failed');
  }

  format(options: FormatOptions = {}): string {
    const now = options.now ?? this.now();
    const elapsed = Math.max(0, now - this.startedAt);
    const total = this.entries.length;
    const prefix = options.dryRun ? 'Dry run' : 'Done';
    const header = `${prefix}: ${total} ${pluralize(total, 'file')} in ${formatDuration(elapsed)}`;

    if (total === 0) {
      return `${header}\n  nothing to do`;
    }

    const counts = this.counts();
    const rows = ORDER.filter((kind) => counts[kind] > 0).map(
      (kind) => [LABELS[kind], String(counts[kind])] as const,
    );
    const labelWidth = Math.max(...rows.map(([label]) => label.length));
    const countWidth = Math.max(...rows.map(([, count]) => count.length));

    const lines = [
      header,
      ...rows.map(([label, count]) => `  ${label.padEnd(labelWidth)}  ${count.padStart(countWidth)}`),
    ];

    const failures = this.entries.filter((entry) => entry.kind === 'failed');
    if (failures.length > 0) {
      lines.push('', `${pluralize(failures.length, 'Failure')}:`);
      for (const failure of failures) {
        const reason = failure.reason ? `: ${failure.reason}` : '';
        lines.push(`  - ${basename(failure.source)}${reason}`);
      }
    }

    return lines.join('\n');
  }
}
