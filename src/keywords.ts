/**
 * Keyword matching utilities used by the routing layer.
 *
 * Keywords are compiled once into regular expressions so OCR text can be
 * matched repeatedly without rebuilding patterns for every file. Matching is
 * case-insensitive, accent-insensitive and respects word boundaries, so a
 * keyword like "invoice" matches "Invoice #123" but not "invoiced".
 * Multi-word keywords such as "order confirmation" tolerate arbitrary
 * whitespace (including line breaks) between words, which is common in OCR
 * output.
 */

export interface CompiledKeyword {
  /** The keyword exactly as it appeared in the config. */
  readonly source: string;
  /** Normalized form used for matching and deduplication. */
  readonly normalized: string;
  readonly pattern: RegExp;
}

const DIACRITICS = /[\u0300-\u036f]/g;
const REGEX_SPECIAL = /[.*+?^${}()|[\]\\]/g;

/**
 * Lowercases text, strips diacritics and collapses whitespace runs into a
 * single space.
 */
export function normalizeText(text: string): string {
  return text
    .normalize('NFKD')
    .replace(DIACRITICS, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

function escapeRegex(value: string): string {
  return value.replace(REGEX_SPECIAL, '\\$&');
}

/**
 * Compiles a single keyword into a reusable matcher. Returns null for
 * keywords that are empty after normalization.
 */
export function compileKeyword(keyword: string): CompiledKeyword | null {
  const normalized = normalizeText(keyword);
  if (normalized.length === 0) {
    return null;
  }

  const body = normalized.split(' ').map(escapeRegex).join('\\s+');
  // Use explicit alphanumeric lookarounds instead of \b so keywords that
  // start or end with punctuation (e.g. "c++") still behave sensibly.
  const pattern = new RegExp(`(?<![\\p{L}\\p{N}])${body}(?![\\p{L}\\p{N}])`, 'u');

  return { source: keyword, normalized, pattern };
}

/**
 * Compiles a list of keywords, dropping empty entries and duplicates that
 * normalize to the same value.
 */
export function compileKeywords(keywords: readonly string[]): CompiledKeyword[] {
  const seen = new Set<string>();
  const compiled: CompiledKeyword[] = [];

  for (const keyword of keywords) {
    const result = compileKeyword(keyword);
    if (result === null || seen.has(result.normalized)) {
      continue;
    }
    seen.add(result.normalized);
    compiled.push(result);
  }

  return compiled;
}

/**
 * Returns the source form of every compiled keyword found in the text,
 * preserving the order the keywords were declared in.
 */
export function findMatches(text: string, keywords: readonly CompiledKeyword[]): string[] {
  if (keywords.length === 0) {
    return [];
  }

  const haystack = normalizeText(text);
  if (haystack.length === 0) {
    return [];
  }

  return keywords.filter((keyword) => keyword.pattern.test(haystack)).map((keyword) => keyword.source);
}

/**
 * Convenience wrapper for one-off checks. Prefer compiling keywords once via
 * compileKeywords() when matching against many documents.
 */
export function matchKeywords(text: string, keywords: readonly string[]): string[] {
  return findMatches(text, compileKeywords(keywords));
}
