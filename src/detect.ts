import path from 'node:path';

/**
 * Platforms whose default screenshot naming scheme we recognise.
 * `generic` covers anything containing "screenshot" that does not match
 * a more specific pattern.
 */
export type ScreenshotPlatform = 'macos' | 'gnome' | 'kde' | 'windows' | 'generic';

export interface ScreenshotMatch {
  platform: ScreenshotPlatform;
  /** Capture timestamp parsed from the filename, or null if the name carries none. */
  capturedAt: Date | null;
}

export const IMAGE_EXTENSIONS: ReadonlySet<string> = new Set([
  '.png',
  '.jpg',
  '.jpeg',
  '.webp',
  '.bmp',
  '.tif',
  '.tiff',
]);

// Whitespace class that includes the narrow no-break space macOS Sonoma
// inserts before AM/PM, plus the regular no-break space.
const WS = '[\\s\\u00a0\\u202f]';

const MACOS_PATTERN = new RegExp(
  `^Screen${WS}?[Ss]hot${WS}(\\d{4})-(\\d{2})-(\\d{2})${WS}at${WS}(\\d{1,2})\\.(\\d{2})\\.(\\d{2})(?:${WS}?([AaPp][Mm]))?`,
);
const GNOME_PATTERN = /^Screenshot from (\d{4})-(\d{2})-(\d{2})[ _](\d{2})-(\d{2})-(\d{2})/;
const KDE_PATTERN = /^Screenshot_(\d{4})(\d{2})(\d{2})_(\d{2})(\d{2})(\d{2})/;
const WINDOWS_DATED_PATTERN = /^Screenshot (\d{4})-(\d{2})-(\d{2}) (\d{2})(\d{2})(\d{2})/;
const WINDOWS_COUNTER_PATTERN = /^Screenshot \(\d+\)$/;
const GENERIC_PATTERN = /screen[\s_-]?shot/i;

export function isImageFile(filePath: string): boolean {
  return IMAGE_EXTENSIONS.has(path.extname(filePath).toLowerCase());
}

function buildDate(
  year: string,
  month: string,
  day: string,
  hour: string,
  minute: string,
  second: string,
  meridiem?: string,
): Date | null {
  const y = Number(year);
  const mo = Number(month);
  const d = Number(day);
  let h = Number(hour);
  const mi = Number(minute);
  const s = Number(second);

  if (meridiem) {
    if (h < 1 || h > 12) return null;
    const pm = meridiem.toUpperCase() === 'PM';
    if (h === 12) h = pm ? 12 : 0;
    else if (pm) h += 12;
  }

  if (mo < 1 || mo > 12 || d < 1 || d > 31 || h > 23 || mi > 59 || s > 59) {
    return null;
  }

  const date = new Date(y, mo - 1, d, h, mi, s);
  // Reject rollovers such as Feb 31 -> Mar 3.
  if (date.getMonth() !== mo - 1 || date.getDate() !== d) return null;
  return date;
}

/**
 * Inspect a file path and decide whether it looks like a desktop screenshot.
 * Returns null for non-images or images that do not resemble screenshots.
 */
export function detectScreenshot(filePath: string): ScreenshotMatch | null {
  if (!isImageFile(filePath)) return null;

  const stem = path.basename(filePath, path.extname(filePath));

  const mac = MACOS_PATTERN.exec(stem);
  if (mac) {
    const [, y, mo, d, h, mi, s, ampm] = mac;
    return { platform: 'macos', capturedAt: buildDate(y, mo, d, h, mi, s, ampm) };
  }

  const gnome = GNOME_PATTERN.exec(stem);
  if (gnome) {
    const [, y, mo, d, h, mi, s] = gnome;
    return { platform: 'gnome', capturedAt: buildDate(y, mo, d, h, mi, s) };
  }

  const kde = KDE_PATTERN.exec(stem);
  if (kde) {
    const [, y, mo, d, h, mi, s] = kde;
    return { platform: 'kde', capturedAt: buildDate(y, mo, d, h, mi, s) };
  }

  const win = WINDOWS_DATED_PATTERN.exec(stem);
  if (win) {
    const [, y, mo, d, h, mi, s] = win;
    return { platform: 'windows', capturedAt: buildDate(y, mo, d, h, mi, s) };
  }

  if (WINDOWS_COUNTER_PATTERN.test(stem)) {
    return { platform: 'windows', capturedAt: null };
  }

  if (GENERIC_PATTERN.test(stem)) {
    return { platform: 'generic', capturedAt: null };
  }

  return null;
}

/**
 * Best-effort capture date: prefer the timestamp embedded in the filename,
 * otherwise use the supplied fallback (typically the file's mtime).
 */
export function resolveCaptureDate(filePath: string, fallback: Date): Date {
  return detectScreenshot(filePath)?.capturedAt ?? fallback;
}
