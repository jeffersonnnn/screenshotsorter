/**
 * Keyword matching utilities shared by the router and naming logic.
 *
 * OCR output is noisy: mixed case, stray punctuation, accented characters
 * and inconsistent whitespace. Everything here works on a normalized form
 * so callers never have to think about that.
 */

const DIACRITICS = /[\u0300-\u036f]/g;
const NON_WORD = /[^a-z0-9]+/g;

/**
 * Lowercases, strips diacritics and collapses any run of non-alphanumeric
 * characters into a single space.
 */
export function normalizeText(text: string): string {
  return text
    .normalize('NFKD')
    .replace(DIACRITICS, '')
    .toLowerCase()
    .replace(NON_WORD, ' ')
    .trim();
}

/**
 * Splits text into a set of normalized tokens.
 */
export function tokenize(text: string): Set<string> {
  const normalized = normalizeText(text);
  if (normalized.length === 0) {
    return new Set();
  }
  return new Set(normalized.split(' '));
}

interface CompiledKeyword {
  original: string;
  normalized: string;
  isPhrase: boolean;
}

function compileKeyword(keyword: string): CompiledKeyword | null {
  const normalized = normalizeText(keyword);
  if (normalized.length === 0) {
    return null;
  }
  return {
    original: keyword,
    normalized,
    isPhrase: normalized.includes(' '),
  };
}

function matchesCompiled(
  compiled: CompiledKeyword,
  paddedText: string,
  tokens: Set<string>,
): boolean {
  if (compiled.isPhrase) {
    // paddedText is wrapped in spaces so phrases only match on word boundaries.
    return paddedText.includes(` ${compiled.normalized} `);
  }
  return tokens.has(compiled.normalized);
}

export type KeywordMatcher = (text: string) => string[];

/**
 * Builds a matcher for a fixed list of keywords. Keywords are normalized
 * once up front. The matcher returns the original spelling of every
 * keyword found in the given text, in the order they were declared.
 */
export function createKeywordMatcher(keywords: readonly string[]): KeywordMatcher {
  const compiled = keywords
    .map(compileKeyword)
    .filter((k): k is CompiledKeyword => k !== null);

  return (text: string): string[] => {
    if (compiled.length === 0) {
      return [];
    }
    const normalized = normalizeText(text);
    if (normalized.length === 0) {
      return [];
    }
    const padded = ` ${normalized} `;
    const tokens = new Set(normalized.split(' '));
    return compiled
      .filter((k) => matchesCompiled(k, padded, tokens))
      .map((k) => k.original);
  };
}

/**
 * One-off convenience wrapper around createKeywordMatcher.
 */
export function findMatchingKeywords(text: string, keywords: readonly string[]): string[] {
  return createKeywordMatcher(keywords)(text);
}

/**
 * Returns true if any of the keywords appear in the text.
 */
export function containsAnyKeyword(text: string, keywords: readonly string[]): boolean {
  return findMatchingKeywords(text, keywords).length > 0;
}
