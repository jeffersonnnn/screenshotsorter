/**
 * Small presentation helpers shared by the CLI summary, preview and logger.
 * These are intentionally dependency-free and side-effect free so they are
 * trivial to unit test.
 */

const BYTE_UNITS = ['B', 'KB', 'MB', 'GB', 'TB'] as const;
const ELLIPSIS = '\u2026';

function trimTrailingZero(value: string): string {
  return value.replace(/\.0$/, '');
}

/**
 * Render a byte count in a compact human-readable form, e.g. `1.5 KB`.
 * Invalid or negative input is clamped to `0 B` instead of producing `NaN`.
 * Values below 10 keep one decimal place; larger values are rounded.
 */
export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return '0 B';
  if (bytes < 1024) return `${Math.round(bytes)} B`;

  let value = bytes;
  let unit = 0;
  while (value >= 1024 && unit < BYTE_UNITS.length - 1) {
    value /= 1024;
    unit += 1;
  }

  // Avoid awkward output such as "1024 KB" caused by rounding up.
  if (Math.round(value) >= 1024 && unit < BYTE_UNITS.length - 1) {
    value /= 1024;
    unit += 1;
  }

  const rendered = value >= 10 ? Math.round(value).toString() : trimTrailingZero(value.toFixed(1));
  return `${rendered} ${BYTE_UNITS[unit]}`;
}

/**
 * Render a duration in milliseconds: `250ms`, `1.5s`, `1m 5s`, `2m`.
 * Negative or non-finite input is treated as zero.
 */
export function formatDuration(ms: number): string {
  if (!Number.isFinite(ms) || ms < 0) return '0ms';
  if (ms < 1000) return `${Math.round(ms)}ms`;
  if (ms < 60_000) return `${trimTrailingZero((ms / 1000).toFixed(1))}s`;

  const totalSeconds = Math.round(ms / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return seconds === 0 ? `${minutes}m` : `${minutes}m ${seconds}s`;
}

/**
 * Prefix a count with a correctly pluralised noun: `1 file`, `3 files`.
 */
export function pluralize(count: number, singular: string, plural = `${singular}s`): string {
  return `${count} ${count === 1 ? singular : plural}`;
}

/**
 * Shorten long strings (typically file paths) by collapsing the middle,
 * keeping both the leading directory and the trailing filename visible.
 */
export function truncateMiddle(text: string, maxLength: number): string {
  if (maxLength <= 0) return '';
  if (text.length <= maxLength) return text;
  if (maxLength === 1) return ELLIPSIS;

  const available = maxLength - 1;
  const head = Math.ceil(available / 2);
  const tail = available - head;
  return `${text.slice(0, head)}${ELLIPSIS}${tail > 0 ? text.slice(-tail) : ''}`;
}

/**
 * Consistent arrow notation for rename previews and summaries.
 */
export function formatRename(from: string, to: string): string {
  return `${from} \u2192 ${to}`;
}
