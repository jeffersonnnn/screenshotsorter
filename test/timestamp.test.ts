import { describe, expect, it } from 'vitest';
import { parseScreenshotTimestamp, resolveCaptureDate } from '../src/timestamp';

const local = (y: number, mo: number, d: number, h: number, mi: number, s: number): Date =>
  new Date(y, mo - 1, d, h, mi, s);

describe('parseScreenshotTimestamp', () => {
  it('parses modern macOS 24h names', () => {
    expect(parseScreenshotTimestamp('Screenshot 2024-03-05 at 10.22.11.png')).toEqual(
      local(2024, 3, 5, 10, 22, 11),
    );
  });

  it('parses legacy macOS names with AM/PM', () => {
    expect(parseScreenshotTimestamp('Screen Shot 2019-01-02 at 9.05.33 PM.png')).toEqual(
      local(2019, 1, 2, 21, 5, 33),
    );
    expect(parseScreenshotTimestamp('Screen Shot 2019-01-02 at 12.00.00 AM.png')).toEqual(
      local(2019, 1, 2, 0, 0, 0),
    );
  });

  it('handles the narrow no-break space used by newer macOS', () => {
    expect(parseScreenshotTimestamp('Screenshot 2023-11-20 at 3.14.15\u202fPM.png')).toEqual(
      local(2023, 11, 20, 15, 14, 15),
    );
  });

  it('parses GNOME names regardless of casing', () => {
    expect(parseScreenshotTimestamp('Screenshot from 2024-03-05 10-22-11.png')).toEqual(
      local(2024, 3, 5, 10, 22, 11),
    );
    expect(parseScreenshotTimestamp('Screenshot From 2024-03-05 10-22-11.png')).toEqual(
      local(2024, 3, 5, 10, 22, 11),
    );
  });

  it('parses Windows Snipping Tool names', () => {
    expect(parseScreenshotTimestamp('Screenshot 2024-03-05 101530.png')).toEqual(
      local(2024, 3, 5, 10, 15, 30),
    );
  });

  it('parses KDE and Android style compact names', () => {
    expect(parseScreenshotTimestamp('Screenshot_20240305_102211.png')).toEqual(
      local(2024, 3, 5, 10, 22, 11),
    );
    expect(parseScreenshotTimestamp('Screenshot_20240305-102211.jpg')).toEqual(
      local(2024, 3, 5, 10, 22, 11),
    );
  });

  it('accepts full paths', () => {
    expect(
      parseScreenshotTimestamp('/Users/me/Desktop/Screenshot 2024-03-05 at 10.22.11.png'),
    ).toEqual(local(2024, 3, 5, 10, 22, 11));
  });

  it('rejects impossible dates', () => {
    expect(parseScreenshotTimestamp('Screenshot 2024-02-30 at 10.22.11.png')).toBeNull();
    expect(parseScreenshotTimestamp('Screenshot_20241305_102211.png')).toBeNull();
    expect(parseScreenshotTimestamp('Screen Shot 2019-01-02 at 13.00.00 PM.png')).toBeNull();
  });

  it('returns null for unrelated names', () => {
    expect(parseScreenshotTimestamp('holiday-photo.png')).toBeNull();
    expect(parseScreenshotTimestamp('Screenshot (12).png')).toBeNull();
  });
});

describe('resolveCaptureDate', () => {
  it('prefers the filename timestamp', async () => {
    const result = await resolveCaptureDate('Screenshot 2024-03-05 at 10.22.11.png', {
      birthtimeMs: 1,
      mtimeMs: 2,
    });
    expect(result).toEqual({ date: local(2024, 3, 5, 10, 22, 11), source: 'filename' });
  });

  it('falls back to birthtime when available', async () => {
    const birth = local(2023, 6, 1, 8, 0, 0).getTime();
    const result = await resolveCaptureDate('capture.png', {
      birthtimeMs: birth,
      mtimeMs: birth + 1000,
    });
    expect(result).toEqual({ date: new Date(birth), source: 'birthtime' });
  });

  it('uses mtime when birthtime is unsupported', async () => {
    const mtime = local(2022, 12, 31, 23, 59, 59).getTime();
    const result = await resolveCaptureDate('capture.png', { birthtimeMs: 0, mtimeMs: mtime });
    expect(result).toEqual({ date: new Date(mtime), source: 'mtime' });
  });
});
