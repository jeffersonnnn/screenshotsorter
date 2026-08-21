import path from 'node:path';

export interface MovedOutcome {
  kind: 'moved';
  source: string;
  destination: string;
  route?: string;
}

export interface SkippedOutcome {
  kind: 'skipped';
  source: string;
  reason: string;
}

export interface FailedOutcome {
  kind: 'failed';
  source: string;
  error: string;
}

export type Outcome = MovedOutcome | SkippedOutcome | FailedOutcome;

export interface SummaryCounts {
  moved: number;
  skipped: number;
  failed: number;
  total: number;
}

export const DEFAULT_ROUTE_LABEL = 'default';

function errorMessage(err: unknown): string {
  if (err instanceof Error) return err.message;
  return String(err);
}

/**
 * Collects the outcome of every file handled during a run so a concise
 * report can be printed when the CLI exits (or periodically in watch mode).
 */
export class RunSummary {
  private readonly outcomes: Outcome[] = [];
  private readonly startedAt: number;

  constructor(private readonly now: () => number = Date.now) {
    this.startedAt = now();
  }

  moved(source: string, destination: string, route?: string): void {
    this.outcomes.push({ kind: 'moved', source, destination, route });
  }

  skipped(source: string, reason: string): void {
    this.outcomes.push({ kind: 'skipped', source, reason });
  }

  failed(source: string, err: unknown): void {
    this.outcomes.push({ kind: 'failed', source, error: errorMessage(err) });
  }

  all(): readonly Outcome[] {
    return this.outcomes;
  }

  get counts(): SummaryCounts {
    const counts: SummaryCounts = { moved: 0, skipped: 0, failed: 0, total: 0 };
    for (const outcome of this.outcomes) {
      counts[outcome.kind] += 1;
      counts.total += 1;
    }
    return counts;
  }

  /** Number of moved files per routing rule, sorted by count then name. */
  routeBreakdown(): Array<[string, number]> {
    const byRoute = new Map<string, number>();
    for (const outcome of this.outcomes) {
      if (outcome.kind !== 'moved') continue;
      const label = outcome.route ?? DEFAULT_ROUTE_LABEL;
      byRoute.set(label, (byRoute.get(label) ?? 0) + 1);
    }
    return [...byRoute.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  }

  elapsedMs(): number {
    return Math.max(0, this.now() - this.startedAt);
  }

  isEmpty(): boolean {
    return this.outcomes.length === 0;
  }
}

export interface FormatSummaryOptions {
  dryRun?: boolean;
  verbose?: boolean;
}

export function formatDuration(ms: number): string {
  if (ms < 1000) return `${Math.round(ms)}ms`;
  return `${(ms / 1000).toFixed(1)}s`;
}

export function formatSummary(summary: RunSummary, options: FormatSummaryOptions = {}): string {
  const { dryRun = false, verbose = false } = options;
  const counts = summary.counts;
  const header = dryRun ? 'Summary (dry run)' : 'Summary';

  if (summary.isEmpty()) {
    return `${header}: no screenshots processed`;
  }

  const movedVerb = dryRun ? 'would be moved' : 'moved';
  const lines: string[] = [
    `${header}: ${counts.moved} ${movedVerb}, ${counts.skipped} skipped, ${counts.failed} failed in ${formatDuration(summary.elapsedMs())}`,
  ];

  const routes = summary.routeBreakdown();
  if (routes.length > 0) {
    lines.push('Routes:');
    for (const [route, count] of routes) {
      lines.push(`  ${route}: ${count}`);
    }
  }

  const failures = summary.all().filter((o): o is FailedOutcome => o.kind === 'failed');
  if (failures.length > 0) {
    lines.push('Failures:');
    for (const failure of failures) {
      lines.push(`  x ${path.basename(failure.source)}: ${failure.error}`);
    }
  }

  if (verbose) {
    const skips = summary.all().filter((o): o is SkippedOutcome => o.kind === 'skipped');
    if (skips.length > 0) {
      lines.push('Skipped:');
      for (const skip of skips) {
        lines.push(`  - ${path.basename(skip.source)}: ${skip.reason}`);
      }
    }
  }

  return lines.join('\n');
}
