import { describe, expect, it } from 'vitest';
import { extractKeywords, isLikelyNoise, keywordSlug, tokenize } from '../src/keywords';

describe('tokenize', () => {
  it('lowercases, strips diacritics and splits on non-alphanumerics', () => {
    expect(tokenize('Café Résumé — Draft_v2!')).toEqual(['cafe', 'resume', 'draft', 'v2']);
  });

  it('returns an empty array for blank input', () => {
    expect(tokenize('   \n\t ')).toEqual([]);
  });
});

describe('isLikelyNoise', () => {
  it('flags long consonant clusters and repeated glyphs', () => {
    expect(isLikelyNoise('qwrtzp')).toBe(true);
    expect(isLikelyNoise('aaaa')).toBe(true);
  });

  it('accepts ordinary words and numbers', () => {
    expect(isLikelyNoise('settings')).toBe(false);
    expect(isLikelyNoise('2024')).toBe(false);
  });
});

describe('extractKeywords', () => {
  it('ranks by frequency and preserves reading order', () => {
    const text = 'The Invoice for ACME Corp - Invoice #12345 due 2024';
    expect(extractKeywords(text, { maxWords: 3 })).toEqual(['invoice', 'acme', 'corp']);
  });

  it('drops OCR noise tokens', () => {
    expect(extractKeywords('Settings qwrtzp panel aaaa')).toEqual(['settings', 'panel']);
  });

  it('respects the minimum length', () => {
    expect(extractKeywords('ok go settings')).toEqual(['settings']);
  });

  it('keeps numbers when requested', () => {
    expect(extractKeywords('Order 98765 shipped', { keepNumbers: true })).toEqual([
      'order',
      '98765',
      'shipped',
    ]);
  });

  it('supports extra stopwords', () => {
    expect(extractKeywords('Slack message from Dana', { extraStopwords: ['Slack'] })).toEqual([
      'message',
      'dana',
    ]);
  });

  it('returns nothing when maxWords is zero', () => {
    expect(extractKeywords('anything at all', { maxWords: 0 })).toEqual([]);
  });
});

describe('keywordSlug', () => {
  it('joins keywords in kebab-case', () => {
    expect(keywordSlug('Quarterly Revenue Report Q3')).toBe('quarterly-revenue-report');
  });

  it('returns an empty string when no keywords survive filtering', () => {
    expect(keywordSlug('the and for 123')).toBe('');
  });
});
