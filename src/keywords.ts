/**
 * Keyword extraction for OCR output.
 *
 * Raw OCR text from screenshots is noisy: it contains UI chrome, stray
 * glyph fragments, numbers, and common filler words. This module reduces
 * that text to a short list of meaningful keywords that can be turned into
 * a readable kebab-case filename.
 */

export interface KeywordOptions {
  /** Maximum number of keywords to return. Defaults to 5. */
  maxWords?: number;
  /** Minimum token length to consider. Defaults to 3. */
  minLength?: number;
  /** Maximum token length to consider. Longer tokens are usually OCR junk. Defaults to 24. */
  maxLength?: number;
  /** Additional stopwords merged with the defaults. */
  extraStopwords?: Iterable<string>;
  /** Keep purely numeric tokens (e.g. invoice numbers). Defaults to false. */
  keepNumbers?: boolean;
}

export const DEFAULT_STOPWORDS: ReadonlySet<string> = new Set([
  'the', 'and', 'for', 'with', 'from', 'this', 'that', 'are', 'was', 'were',
  'you', 'your', 'our', 'has', 'have', 'had', 'not', 'but', 'all', 'any',
  'can', 'will', 'its', 'into', 'out', 'about', 'then', 'than', 'them',
  'they', 'their', 'there', 'here', 'what', 'when', 'where', 'which', 'who',
  'how', 'why', 'also', 'just', 'more', 'most', 'some', 'such', 'only',
  'own', 'same', 'very', 'via', 'per', 'off', 'yes',
  // common UI chrome that shows up in nearly every screenshot
  'file', 'edit', 'view', 'help', 'window', 'close', 'cancel', 'menu',
  'http', 'https', 'www', 'com',
]);

const DEFAULTS = {
  maxWords: 5,
  minLength: 3,
  maxLength: 24,
  keepNumbers: false,
} as const;

const CONSONANT_RUN = /[bcdfghjklmnpqrstvwxz]{5,}/;
const REPEATED_CHAR = /(.)\1{2,}/;
const NUMERIC = /^[0-9]+$/;
const HAS_LETTER = /[a-z]/;

/**
 * Lowercases, strips diacritics, and splits text into alphanumeric tokens.
 */
export function tokenize(text: string): string[] {
  return text
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((token) => token.length > 0);
}

/**
 * Heuristic check for tokens that are almost certainly OCR artifacts,
 * such as long consonant clusters ("qwrtzp") or repeated glyphs ("aaaa").
 */
export function isLikelyNoise(token: string): boolean {
  if (NUMERIC.test(token)) return false;
  if (!HAS_LETTER.test(token)) return true;
  return CONSONANT_RUN.test(token) || REPEATED_CHAR.test(token);
}

/**
 * Extracts the most relevant keywords from OCR text.
 *
 * Tokens are ranked by frequency (ties broken by first appearance), the top
 * `maxWords` are selected, and the result is returned in the order they first
 * appeared in the text so the filename still reads naturally.
 */
export function extractKeywords(text: string, options: KeywordOptions = {}): string[] {
  const maxWords = options.maxWords ?? DEFAULTS.maxWords;
  const minLength = options.minLength ?? DEFAULTS.minLength;
  const maxLength = options.maxLength ?? DEFAULTS.maxLength;
  const keepNumbers = options.keepNumbers ?? DEFAULTS.keepNumbers;

  if (maxWords <= 0) return [];

  const stopwords = new Set(DEFAULT_STOPWORDS);
  for (const word of options.extraStopwords ?? []) {
    stopwords.add(word.toLowerCase());
  }

  const stats = new Map<string, { count: number; firstIndex: number }>();
  let index = 0;

  for (const token of tokenize(text)) {
    const position = index++;
    if (token.length < minLength || token.length > maxLength) continue;
    if (stopwords.has(token)) continue;
    if (!keepNumbers && NUMERIC.test(token)) continue;
    if (isLikelyNoise(token)) continue;

    const existing = stats.get(token);
    if (existing) {
      existing.count += 1;
    } else {
      stats.set(token, { count: 1, firstIndex: position });
    }
  }

  return [...stats.entries()]
    .sort(([, a], [, b]) => b.count - a.count || a.firstIndex - b.firstIndex)
    .slice(0, maxWords)
    .sort(([, a], [, b]) => a.firstIndex - b.firstIndex)
    .map(([token]) => token);
}

/**
 * Convenience helper that returns a kebab-case slug built from the extracted
 * keywords, or an empty string when nothing meaningful was found.
 */
export function keywordSlug(text: string, options: KeywordOptions = {}): string {
  return extractKeywords(text, options).join('-');
}
