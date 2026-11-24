import path from 'node:path';

const BYTE_UNITS = ['B', 'KB', 'MB', 'GB', 'TB'] as const;
const ELLIPSIS = '\u2026';
const ARROW = '\u2192';

/**
 * Human-readable byte size, e.g. `1.5 KB`, `12 MB`.
 * Values that round up to the next unit are promoted, so the output
 * never shows things like `1024 KB`.
 */
export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';

  let value = bytes;
  let unit = 0;
  while (value >= 1024 && unit < BYTE_UNITS.length - 1) {
    value /= 1024;
    unit++;
  }

  let rendered = renderUnitValue(value, unit);
  if (Number.parseFloat(rendered) >= 1024 && unit < BYTE_UNITS.length - 1) {
    value /= 1024;
    unit++;
    rendered = renderUnitValue(value, unit);
  }

  return `${rendered} ${BYTE_UNITS[unit]}`;
}

function renderUnitValue(value: number, unit: number): string {
  const precision = unit === 0 || value >= 10 ? 0 : 1;
  return value.toFixed(precision);
}

/**
 * Compact duration: `340ms`, `1.5s`, `12s`, `2m 05s`.
 */
export function formatDuration(ms: number): string {
  const rounded = Number.isFinite(ms) ? Math.max(0, Math.round(ms)) : 0;

  if (rounded < 1000) return `${rounded}ms`;

  if (rounded < 59_500) {
    const seconds = rounded / 1000;
    return seconds < 9.95 ? `${seconds.toFixed(1)}s` : `${Math.round(seconds)}s`;
  }

  const totalSeconds = Math.round(rounded / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}m ${String(seconds).padStart(2, '0')}s`;
}

/**
 * `pluralize(1, 'file')` -> `1 file`, `pluralize(3, 'file')` -> `3 files`.
 */
export function pluralize(count: number, singular: string, plural = `${singular}s`): string {
  return `${count} ${count === 1 ? singular : plural}`;
}

/**
 * Shortens long strings by removing characters from the middle, which keeps
 * both the folder prefix and the file extension visible in terminal output.
 */
export function truncateMiddle(text: string, max: number): string {
  if (max <= 0) return '';
  if (text.length <= max) return text;
  if (max === 1) return ELLIPSIS;

  const keep = max - 1;
  const head = Math.ceil(keep / 2);
  const tail = keep - head;
  return `${text.slice(0, head)}${ELLIPSIS}${tail > 0 ? text.slice(-tail) : ''}`;
}

/**
 * Shows a path relative to `cwd` when it lives underneath it, otherwise the
 * absolute path. Separators are normalised to `/` for stable output.
 */
export function toDisplayPath(filePath: string, cwd: string = process.cwd()): string {
  const relative = path.relative(cwd, filePath);
  const inside = relative !== '' && !relative.startsWith('..') && !path.isAbsolute(relative);
  const shown = relative === '' ? '.' : inside ? relative : filePath;
  return shown.split(path.sep).join('/');
}

/**
 * Single-line description of a rename, e.g. `shot.png \u2192 2024/05/invoice-acme.png`.
 */
export function formatRename(from: string, to: string, cwd: string = process.cwd()): string {
  return `${toDisplayPath(from, cwd)} ${ARROW} ${toDisplayPath(to, cwd)}`;
}
