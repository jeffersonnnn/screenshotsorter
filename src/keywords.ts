/**
 * Keyword matching utilities shared by the router and filename generation.
 *
 * OCR output is noisy: mixed case, stray punctuation, accented characters and
 * line breaks in the middle of phrases. Everything here works on a normalized
 * form of the text so that rules like "invoice" or "order confirmation" match
 * reliably without callers having to clean the text themselves.
 */

export interface CompiledKeyword {
  /** The keyword exactly as written in the config. */
  raw: string;
  /** Normalized, space-separated phrase used for matching. */
  phrase: string;
}

const DIACRITICS = /[\u0300-\u036f]/g;
const NON_ALNUM = /[^a-z0-9]+/g;

/**
 * Lowercase, strip diacritics, and collapse any run of non-alphanumeric
 * characters into a single space.
 */
export function normalizeText(text: string): string {
  return text
    .normalize('NFKD')
    .replace(DIACRITICS, '')
    .toLowerCase()
    .replace(NON_ALNUM, ' ')
    .trim();
}

/** Split text into its normalized word tokens. */
export function tokenize(text: string): string[] {
  const normalized = normalizeText(text);
  return normalized.length === 0 ? [] : normalized.split(' ');
}

/**
 * Prepare a keyword for repeated matching. Returns null for keywords that
 * normalize to nothing (e.g. "!!!"), since they could never match.
 */
export function compileKeyword(keyword: string): CompiledKeyword | null {
  const phrase = normalizeText(keyword);
  if (phrase.length === 0) return null;
  return { raw: keyword, phrase };
}

/** Compile a list of keywords, dropping empties and duplicates. */
export function compileKeywords(keywords: readonly string[]): CompiledKeyword[] {
  const seen = new Set<string>();
  const compiled: CompiledKeyword[] = [];
  for (const keyword of keywords) {
    const result = compileKeyword(keyword);
    if (!result || seen.has(result.phrase)) continue;
    seen.add(result.phrase);
    compiled.push(result);
  }
  return compiled;
}

/**
 * Pad normalized text with spaces so whole-word phrase checks can be done
 * with a simple substring search.
 */
export function prepareHaystack(text: string): string {
  return ` ${normalizeText(text)} `;
}

/** Whole-word (or whole-phrase) match against a prepared haystack. */
export function matchesKeyword(keyword: CompiledKeyword, haystack: string): boolean {
  return haystack.includes(` ${keyword.phrase} `);
}

/** Return the raw form of every keyword found in the text. */
export function findMatches(text: string, keywords: readonly CompiledKeyword[]): string[] {
  const haystack = prepareHaystack(text);
  return keywords.filter((keyword) => matchesKeyword(keyword, haystack)).map((k) => k.raw);
}
