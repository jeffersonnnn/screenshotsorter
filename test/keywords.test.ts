import { describe, expect, it } from 'vitest';
import {
  containsAnyKeyword,
  createKeywordMatcher,
  findMatchingKeywords,
  normalizeText,
  tokenize,
} from '../src/keywords';

describe('normalizeText', () => {
  it('lowercases and collapses punctuation and whitespace', () => {
    expect(normalizeText('  INVOICE #1234 --  Paid!\n')).toBe('invoice 1234 paid');
  });

  it('strips diacritics', () => {
    expect(normalizeText('Résumé Café')).toBe('resume cafe');
  });

  it('returns an empty string for punctuation-only input', () => {
    expect(normalizeText('--- ... !!!')).toBe('');
  });
});

describe('tokenize', () => {
  it('produces a set of unique tokens', () => {
    expect([...tokenize('Total total TOTAL due')]).toEqual(['total', 'due']);
  });

  it('returns an empty set for empty input', () => {
    expect(tokenize('   ').size).toBe(0);
  });
});

describe('findMatchingKeywords', () => {
  it('matches single keywords as whole tokens only', () => {
    expect(findMatchingKeywords('Invoices overview', ['invoice'])).toEqual([]);
    expect(findMatchingKeywords('Your invoice is ready', ['invoice'])).toEqual(['invoice']);
  });

  it('matches multi-word phrases on word boundaries', () => {
    const keywords = ['order confirmation'];
    expect(findMatchingKeywords('ORDER   Confirmation #42', keywords)).toEqual(keywords);
    expect(findMatchingKeywords('reorder confirmations', keywords)).toEqual([]);
  });

  it('returns original keyword spelling in declaration order', () => {
    const keywords = ['Receipt', 'Total Due', 'missing'];
    expect(findMatchingKeywords('total due on this receipt', keywords)).toEqual([
      'Receipt',
      'Total Due',
    ]);
  });

  it('ignores keywords that normalize to nothing', () => {
    expect(findMatchingKeywords('anything', ['', '!!!'])).toEqual([]);
  });
});

describe('createKeywordMatcher', () => {
  it('can be reused across many inputs', () => {
    const match = createKeywordMatcher(['slack', 'zoom meeting']);
    expect(match('New Slack message')).toEqual(['slack']);
    expect(match('Zoom meeting starts soon')).toEqual(['zoom meeting']);
    expect(match('nothing relevant')).toEqual([]);
  });
});

describe('containsAnyKeyword', () => {
  it('reports whether any keyword is present', () => {
    expect(containsAnyKeyword('Boarding pass', ['boarding pass', 'ticket'])).toBe(true);
    expect(containsAnyKeyword('Terminal output', ['ticket'])).toBe(false);
  });
});
