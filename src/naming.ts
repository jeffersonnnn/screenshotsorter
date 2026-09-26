/**
 * Turns raw OCR text into a short, filesystem-safe kebab-case base name.
 *
 * Fixes in this revision:
 * - Truncation could cut mid-word and leave a trailing hyphen
 *   (e.g. "quarterly-report-").
 * - Accented characters were stripped instead of transliterated, so text
 *   like "Café Menü" collapsed to "caf-men" or even an empty string.
 * - OCR output with only symbols or single letters produced an empty base
 *   name, which led to files named ".png".
 * - Slugs matching Windows reserved device names (con, nul, ...) could not
 *   be written on Windows or synced network shares.
 */

const DEFAULT_MAX_LENGTH = 60;
const DEFAULT_MAX_WORDS = 8;
const DEFAULT_FALLBACK = 'screenshot';

const STOPWORDS = new Set([
  'a',
  'an',
  'and',
  'are',
  'as',
  'at',
  'be',
  'by',
  'for',
  'from',
  'in',
  'is',
  'it',
  'of',
  'on',
  'or',
  'the',
  'to',
  'with',
]);

const WINDOWS_RESERVED = new Set([
  'con',
  'prn',
  'aux',
  'nul',
  ...Array.from({ length: 9 }, (_, i) => `com${i + 1}`),
  ...Array.from({ length: 9 }, (_, i) => `lpt${i + 1}`),
]);

export interface NameOptions {
  /** Maximum number of characters in the resulting slug. */
  maxLength?: number;
  /** Maximum number of meaningful words kept from the OCR text. */
  maxWords?: number;
  /** Name used when OCR yields nothing usable. */
  fallback?: string;
}

/**
 * Converts arbitrary text into lowercase kebab-case containing only
 * [a-z0-9-]. Diacritics are transliterated to their base letters.
 */
export function toKebabCase(input: string): string {
  return input
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/['\u2019]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/-{2,}/g, '-')
    .replace(/^-+|-+$/g, '');
}

/**
 * Shortens a slug to at most `maxLength` characters, preferring to cut on a
 * word boundary and never leaving a dangling hyphen.
 */
export function truncateSlug(slug: string, maxLength: number): string {
  if (maxLength <= 0) return '';
  if (slug.length <= maxLength) return slug;

  const cut = slug.slice(0, maxLength);
  // If the character right after the cut is a hyphen we already ended on a
  // full word.
  if (slug.charAt(maxLength) === '-') {
    return cut.replace(/-+$/, '');
  }

  const lastHyphen = cut.lastIndexOf('-');
  // Only back off to the previous word boundary if that keeps a reasonable
  // amount of the name; otherwise hard-cut the single long word.
  const trimmed = lastHyphen >= Math.floor(maxLength / 2) ? cut.slice(0, lastHyphen) : cut;
  return trimmed.replace(/-+$/, '');
}

function isMeaningfulWord(word: string): boolean {
  if (word.length === 0) return false;
  if (STOPWORDS.has(word)) return false;
  // Single letters are almost always OCR noise; single digits are kept
  // because they often carry meaning ("step-2", "page-3").
  return word.length > 1 || /\d/.test(word);
}

/**
 * Derives a descriptive base name (without extension) from OCR text.
 * Always returns a non-empty, filesystem-safe string.
 */
export function deriveBaseName(ocrText: string, options: NameOptions = {}): string {
  const maxLength = options.maxLength ?? DEFAULT_MAX_LENGTH;
  const maxWords = options.maxWords ?? DEFAULT_MAX_WORDS;
  const fallback = toKebabCase(options.fallback ?? DEFAULT_FALLBACK) || DEFAULT_FALLBACK;

  const words = toKebabCase(ocrText ?? '')
    .split('-')
    .filter(isMeaningfulWord)
    .slice(0, Math.max(0, maxWords));

  let slug = truncateSlug(words.join('-'), maxLength);

  if (!slug) {
    return fallback;
  }

  if (WINDOWS_RESERVED.has(slug)) {
    slug = `${slug}-${fallback}`;
  }

  return slug;
}
