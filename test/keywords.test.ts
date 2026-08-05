import { describe, expect, it } from 'vitest';
import { compileKeyword, compileKeywords, findMatches, normalizeText, tokenize } from '../src/keywords.js';

describe('normalizeText', () => {
  it('lowercases and collapses punctuation', () => {
    expect(normalizeText('  INVOICE #1234 -- Paid! ')).toBe('invoice 1234 paid');
  });

  it('strips diacritics', () => {
    expect(normalizeText('Café Reçu')).toBe('cafe recu');
  });

  it('joins words split across lines', () => {
    expect(normalizeText('order\nconfirmation')).toBe('order confirmation');
  });
});

describe('tokenize', () => {
  it('returns an empty list for blank text', () => {
    expect(tokenize('  ...  ')).toEqual([]);
  });

  it('splits normalized words', () => {
    expect(tokenize('Hello, World')).toEqual(['hello', 'world']);
  });
});

describe('compileKeywords', () => {
  it('drops keywords that normalize to nothing', () => {
    expect(compileKeyword('!!!')).toBeNull();
  });

  it('removes duplicates after normalization', () => {
    const compiled = compileKeywords(['Invoice', 'invoice', 'INVOICE!']);
    expect(compiled).toHaveLength(1);
    expect(compiled[0]?.raw).toBe('Invoice');
  });
});

describe('findMatches', () => {
  const keywords = compileKeywords(['invoice', 'order confirmation', 'tax']);

  it('matches whole words only', () => {
    expect(findMatches('Syntax error on line 3', keywords)).toEqual([]);
  });

  it('matches multi-word phrases across noisy separators', () => {
    expect(findMatches('ORDER -- Confirmation #88', keywords)).toEqual(['order confirmation']);
  });

  it('returns every keyword present', () => {
    expect(findMatches('Invoice incl. tax', keywords)).toEqual(['invoice', 'tax']);
  });
});
