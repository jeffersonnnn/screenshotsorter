import { describe, expect, it } from 'vitest';
import { detectScreenshot, isImageFile, resolveCaptureDate } from '../src/detect';

describe('isImageFile', () => {
  it('accepts common image extensions case-insensitively', () => {
    expect(isImageFile('/tmp/a.PNG')).toBe(true);
    expect(isImageFile('/tmp/a.jpeg')).toBe(true);
    expect(isImageFile('/tmp/a.webp')).toBe(true);
  });

  it('rejects non-image files', () => {
    expect(isImageFile('/tmp/notes.txt')).toBe(false);
    expect(isImageFile('/tmp/Screenshot.pdf')).toBe(false);
  });
});

describe('detectScreenshot', () => {
  it('parses macOS 24h names', () => {
    const m = detectScreenshot('/Desktop/Screenshot 2024-03-05 at 14.07.09.png');
    expect(m?.platform).toBe('macos');
    expect(m?.capturedAt).toEqual(new Date(2024, 2, 5, 14, 7, 9));
  });

  it('parses macOS 12h names with narrow no-break space', () => {
    const m = detectScreenshot('/Desktop/Screenshot 2024-03-05 at 12.07.09\u202fAM.png');
    expect(m?.platform).toBe('macos');
    expect(m?.capturedAt).toEqual(new Date(2024, 2, 5, 0, 7, 9));

    const pm = detectScreenshot('/Desktop/Screen Shot 2021-11-30 at 3.15.00 PM.png');
    expect(pm?.capturedAt).toEqual(new Date(2021, 10, 30, 15, 15, 0));
  });

  it('parses GNOME names', () => {
    const m = detectScreenshot('Screenshot from 2023-07-01 09-30-15.png');
    expect(m?.platform).toBe('gnome');
    expect(m?.capturedAt).toEqual(new Date(2023, 6, 1, 9, 30, 15));
  });

  it('parses KDE Spectacle names', () => {
    const m = detectScreenshot('Screenshot_20220115_231501.png');
    expect(m?.platform).toBe('kde');
    expect(m?.capturedAt).toEqual(new Date(2022, 0, 15, 23, 15, 1));
  });

  it('handles Windows dated and counter names', () => {
    const dated = detectScreenshot('Screenshot 2024-12-24 181530.png');
    expect(dated?.platform).toBe('windows');
    expect(dated?.capturedAt).toEqual(new Date(2024, 11, 24, 18, 15, 30));

    const counter = detectScreenshot('Screenshot (42).png');
    expect(counter).toEqual({ platform: 'windows', capturedAt: null });
  });

  it('falls back to generic detection', () => {
    expect(detectScreenshot('my-screen_shot-final.jpg')).toEqual({
      platform: 'generic',
      capturedAt: null,
    });
  });

  it('returns null capturedAt for impossible dates', () => {
    const m = detectScreenshot('Screenshot from 2023-02-31 09-30-15.png');
    expect(m?.platform).toBe('gnome');
    expect(m?.capturedAt).toBeNull();
  });

  it('ignores unrelated images', () => {
    expect(detectScreenshot('holiday-photo.jpg')).toBeNull();
  });
});

describe('resolveCaptureDate', () => {
  const fallback = new Date(2000, 0, 1);

  it('prefers the filename timestamp', () => {
    expect(resolveCaptureDate('Screenshot_20220115_231501.png', fallback)).toEqual(
      new Date(2022, 0, 15, 23, 15, 1),
    );
  });

  it('uses the fallback when no timestamp is available', () => {
    expect(resolveCaptureDate('Screenshot (3).png', fallback)).toBe(fallback);
    expect(resolveCaptureDate('random.png', fallback)).toBe(fallback);
  });
});
