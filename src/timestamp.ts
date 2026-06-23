import { basename, extname } from 'node:path';
import { stat as statAsync } from 'node:fs/promises';
import type { Stats } from 'node:fs';

/**
 * Where a capture date was derived from. Filename timestamps are preferred
 * because file metadata is often rewritten when screenshots are synced,
 * copied or restored from backups.
 */
export type CaptureDateSource = 'filename' | 'birthtime' | 'mtime';

export interface CaptureDate {
  date: Date;
  source: CaptureDateSource;
}

type Meridiem = 'AM' | 'PM';

interface TimestampParts {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
  meridiem?: Meridiem;
}

interface FilenamePattern {
  /** Human-readable label, useful when debugging unexpected matches. */
  label: string;
  /** Capture groups must be: year, month, day, hour, minute, second, [meridiem]. */
  regex: RegExp;
}

/**
 * Default screenshot naming schemes of common operating systems and tools.
 * All timestamps embedded in these names are in local time.
 */
const FILENAME_PATTERNS: readonly FilenamePattern[] = [
  {
    // macOS: "Screenshot 2024-03-05 at 10.22.11.png"
    //        "Screen Shot 2019-01-02 at 9.05.33 AM.png" (U+202F before AM/PM on Ventura+)
    label: 'macos',
    regex:
      /^screen ?shot (\d{4})-(\d{2})-(\d{2}) at (\d{1,2})\.(\d{2})\.(\d{2})(?:[\s\u202f]*(AM|PM))?/i,
  },
  {
    // GNOME: "Screenshot from 2024-03-05 10-22-11.png" / "Screenshot From ..."
    label: 'gnome',
    regex: /^screenshot from (\d{4})-(\d{2})-(\d{2}) (\d{2})-(\d{2})-(\d{2})/i,
  },
  {
    // Windows Snipping Tool: "Screenshot 2024-03-05 101530.png"
    label: 'windows',
    regex: /^screenshot (\d{4})-(\d{2})-(\d{2}) (\d{2})(\d{2})(\d{2})/i,
  },
  {
    // KDE Spectacle: "Screenshot_20240305_102211.png"
    // Android-style: "Screenshot_20240305-102211.png"
    label: 'compact',
    regex: /^screenshot_(\d{4})(\d{2})(\d{2})[_-](\d{2})(\d{2})(\d{2})/i,
  },
];

function toDate(parts: TimestampParts): Date | null {
  const { year, month, day, minute, second, meridiem } = parts;
  let { hour } = parts;

  if (meridiem) {
    if (hour < 1 || hour > 12) return null;
    if (meridiem === 'PM' && hour < 12) hour += 12;
    if (meridiem === 'AM' && hour === 12) hour = 0;
  }

  if (month < 1 || month > 12) return null;
  if (day < 1 || day > 31) return null;
  if (hour > 23 || minute > 59 || second > 59) return null;

  const date = new Date(year, month - 1, day, hour, minute, second);

  // Reject rollovers such as Feb 30 -> Mar 1.
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) {
    return null;
  }

  return date;
}

/**
 * Extracts the capture timestamp embedded in a screenshot filename.
 * Accepts either a bare filename or a full path. Returns null when the
 * name does not follow a known scheme or encodes an impossible date.
 */
export function parseScreenshotTimestamp(fileName: string): Date | null {
  const base = basename(fileName);
  const stem = base.slice(0, base.length - extname(base).length);

  for (const { regex } of FILENAME_PATTERNS) {
    const match = regex.exec(stem);
    if (!match) continue;

    const [, year, month, day, hour, minute, second, meridiem] = match;
    return toDate({
      year: Number(year),
      month: Number(month),
      day: Number(day),
      hour: Number(hour),
      minute: Number(minute),
      second: Number(second),
      meridiem: meridiem ? (meridiem.toUpperCase() as Meridiem) : undefined,
    });
  }

  return null;
}

function isUsableTime(ms: number): boolean {
  // Some filesystems (e.g. many Linux setups) report birthtime as the epoch.
  return Number.isFinite(ms) && ms > 0;
}

/**
 * Determines when a screenshot was taken, preferring the filename timestamp,
 * then the file's birth time, and finally its modification time.
 *
 * Pre-fetched stats may be passed to avoid an extra filesystem call when the
 * caller (e.g. the watcher) already has them.
 */
export async function resolveCaptureDate(
  filePath: string,
  stats?: Pick<Stats, 'birthtimeMs' | 'mtimeMs'>,
): Promise<CaptureDate> {
  const fromName = parseScreenshotTimestamp(filePath);
  if (fromName) {
    return { date: fromName, source: 'filename' };
  }

  const info = stats ?? (await statAsync(filePath));

  if (isUsableTime(info.birthtimeMs)) {
    return { date: new Date(info.birthtimeMs), source: 'birthtime' };
  }

  return { date: new Date(info.mtimeMs), source: 'mtime' };
}
