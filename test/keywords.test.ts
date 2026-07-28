import { describe, expect, it } from 'vitest';
import { compileKeyword, compileKeywords, findMatches, matchKeywords, normalizeText } from '../src/keywords.js';

describe('normalizeText', () => {
  it('lowercases, strips accents and collapses whitespace', () => {
    expect(normalizeText('  Café\n\tRECEIPT  ')).toBe('cafe receipt');
  });
});

describe('compileKeyword', () => {
  it('returns null for blank keywords', () => {
    expect(compileKeyword('   ')).toBeNull();
  });

  it('keeps the original keyword as source', () => {
    expect(compileKeyword('Invoice')?.source).toBe('Invoice');
  });
});

describe('compileKeywords', () => {
  it('drops duplicates that normalize to the same value', () => {
    const compiled = compileKeywords(['Invoice', 'invoice ', 'receipt', '']);
    expect(compiled.map((k) => k.source)).toEqual(['Invoice', 'receipt']);
  });
});

describe('findMatches', () => {
  it('matches case-insensitively on word boundaries', () => {
    const keywords = compileKeywords(['invoice']);
    expect(findMatches('INVOICE #4821', keywords)).toEqual(['invoice']);
    expect(findMatches('invoiced yesterday', keywords)).toEqual([]);
  });

  it('matches multi-word keywords across line breaks', () => {
    const keywords = compileKeywords(['order confirmation']);
    expect(findMatches('Your Order\n  Confirmation', keywords)).toEqual(['order confirmation']);
  });

  it('handles keywords containing regex characters', () => {
    const keywords = compileKeywords(['c++', 'total ($)']);
    expect(findMatches('Learning C++ today', keywords)).toEqual(['c++']);
    expect(findMatches('Total ($) 42.00', keywords)).toEqual(['total ($)']);
  });

  it('preserves declaration order of matches', () => {
    const keywords = compileKeywords(['receipt', 'invoice']);
    expect(findMatches('invoice and receipt', keywords)).toEqual(['receipt', 'invoice']);
  });

  it('returns nothing for empty text', () => {
    expect(findMatches('   ', compileKeywords(['invoice']))).toEqual([]);
  });
});

describe('matchKeywords', () => {
  it('compiles and matches in one call', () => {
    expect(matchKeywords('Résumé draft', ['resume'])).toEqual(['resume']);
  });
});
