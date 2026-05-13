import path from 'node:path';

/**
 * A single planned file move produced by the pipeline before anything
 * touches the filesystem. Used by dry-run mode to show the user what
 * would happen.
 */
export interface PlannedMove {
  source: string;
  destination: string;
  /** Name of the routing rule that matched, if any. */
  rule?: string;
}

export interface PreviewOptions {
  /** Paths are displayed relative to this directory when possible. */
  cwd?: string;
  /** Emit ANSI colors. Defaults to false. */
  color?: boolean;
  /** Maximum width of a rendered line before paths are truncated. */
  maxWidth?: number;
}

export interface DestinationConflict {
  destination: string;
  sources: string[];
}

export interface PlanSummary {
  total: number;
  unchanged: number;
  byRule: Record<string, number>;
  conflicts: DestinationConflict[];
}

const DEFAULT_MAX_WIDTH = 120;
const UNROUTED = '(default)';
const ARROW = ' -> ';

const ansi = {
  dim: (s: string) => `\u001b[2m${s}\u001b[22m`,
  green: (s: string) => `\u001b[32m${s}\u001b[39m`,
  yellow: (s: string) => `\u001b[33m${s}\u001b[39m`,
  bold: (s: string) => `\u001b[1m${s}\u001b[22m`,
};

type Paint = (s: string) => string;
const identity: Paint = (s) => s;

export function truncateMiddle(value: string, max: number): string {
  if (max <= 0) return '';
  if (value.length <= max) return value;
  if (max === 1) return '…';
  const keep = max - 1;
  const head = Math.ceil(keep / 2);
  const tail = Math.floor(keep / 2);
  return value.slice(0, head) + '…' + (tail > 0 ? value.slice(value.length - tail) : '');
}

export function displayPath(target: string, cwd: string = process.cwd()): string {
  const rel = path.relative(cwd, target);
  const chosen = rel === '' || rel.startsWith('..') || path.isAbsolute(rel) ? target : rel;
  return chosen.split(path.sep).join('/');
}

export function findDestinationConflicts(moves: readonly PlannedMove[]): DestinationConflict[] {
  const byDest = new Map<string, string[]>();
  for (const move of moves) {
    const key = path.resolve(move.destination);
    const list = byDest.get(key);
    if (list) {
      list.push(move.source);
    } else {
      byDest.set(key, [move.source]);
    }
  }

  const conflicts: DestinationConflict[] = [];
  for (const [destination, sources] of byDest) {
    if (sources.length > 1) {
      conflicts.push({ destination, sources });
    }
  }
  return conflicts;
}

export function summarizePlan(moves: readonly PlannedMove[]): PlanSummary {
  const byRule: Record<string, number> = {};
  let unchanged = 0;

  for (const move of moves) {
    if (path.resolve(move.source) === path.resolve(move.destination)) {
      unchanged += 1;
    }
    const rule = move.rule ?? UNROUTED;
    byRule[rule] = (byRule[rule] ?? 0) + 1;
  }

  return {
    total: moves.length,
    unchanged,
    byRule,
    conflicts: findDestinationConflicts(moves),
  };
}

export function formatPlan(moves: readonly PlannedMove[], options: PreviewOptions = {}): string {
  const cwd = options.cwd ?? process.cwd();
  const maxWidth = Math.max(options.maxWidth ?? DEFAULT_MAX_WIDTH, 20);
  const paint = options.color
    ? { dim: ansi.dim, ok: ansi.green, warn: ansi.yellow, bold: ansi.bold }
    : { dim: identity, ok: identity, warn: identity, bold: identity };

  if (moves.length === 0) {
    return paint.dim('Dry run: no screenshots to process.');
  }

  const summary = summarizePlan(moves);
  const lines: string[] = [];
  const noun = moves.length === 1 ? 'file' : 'files';
  lines.push(paint.bold(`Dry run: ${moves.length} ${noun} would be moved`));

  const rows = moves.map((move) => ({
    source: displayPath(move.source, cwd),
    destination: displayPath(move.destination, cwd),
    rule: move.rule ?? UNROUTED,
  }));

  const ruleWidth = Math.max(...rows.map((r) => r.rule.length)) + 3;
  const available = Math.max(maxWidth - 2 - ARROW.length - ruleWidth, 10);
  const sourceWidth = Math.min(
    Math.max(...rows.map((r) => r.source.length)),
    Math.floor(available / 2),
  );
  const destWidth = available - sourceWidth;

  for (const row of rows) {
    const src = truncateMiddle(row.source, sourceWidth).padEnd(sourceWidth);
    const dest = truncateMiddle(row.destination, destWidth);
    lines.push(`  ${src}${paint.dim(ARROW)}${paint.ok(dest)}  ${paint.dim(`[${row.rule}]`)}`);
  }

  if (summary.unchanged > 0) {
    lines.push('');
    lines.push(paint.dim(`${summary.unchanged} already in place and would be skipped.`));
  }

  if (summary.conflicts.length > 0) {
    lines.push('');
    lines.push(paint.warn(`Warning: ${summary.conflicts.length} destination collision(s) detected:`));
    for (const conflict of summary.conflicts) {
      lines.push(paint.warn(`  ${displayPath(conflict.destination, cwd)}`));
      for (const source of conflict.sources) {
        lines.push(paint.dim(`    <- ${displayPath(source, cwd)}`));
      }
    }
    lines.push(paint.dim('Colliding files will receive numeric suffixes when applied.'));
  }

  lines.push('');
  lines.push(paint.dim('No files were changed. Re-run without --dry-run to apply.'));

  return lines.join('\n');
}
