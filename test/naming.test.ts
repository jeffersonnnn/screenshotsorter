import { describe, expect, it } from 'vitest';
import { deriveBaseName, toKebabCase, truncateSlug } from '../src/naming';

describe('toKebabCase', () => {
  it('lowercases and joins words with hyphens', () => {
    expect(toKebabCase('Quarterly Report  Q3')).toBe('quarterly-report-q3');
  });

  it('transliterates accented characters instead of dropping them', () => {
    expect(toKebabCase('Café Menü')).toBe('cafe-menu');
  });

  it('removes apostrophes without splitting words', () => {
    expect(toKebabCase("Don't Panic")).toBe('dont-panic');
  });

  it('strips leading and trailing separators', () => {
    expect(toKebabCase('--- Hello ---')).toBe('hello');
  });
});

describe('truncateSlug', () => {
  it('returns short slugs unchanged', () => {
    expect(truncateSlug('invoice-2024', 20)).toBe('invoice-2024');
  });

  it('never ends with a hyphen', () => {
    const result = truncateSlug('quarterly-report-final', 17);
    expect(result).toBe('quarterly-report');
    expect(result.endsWith('-')).toBe(false);
  });

  it('backs off to the previous word boundary', () => {
    expect(truncateSlug('quarterly-report-final', 20)).toBe('quarterly-report');
  });

  it('hard-cuts a single long word', () => {
    expect(truncateSlug('supercalifragilistic', 10)).toBe('supercalif');
  });
});

describe('deriveBaseName', () => {
  it('drops stopwords and single-letter noise', () => {
    expect(deriveBaseName('The invoice for a | Acme Corp')).toBe('invoice-acme-corp');
  });

  it('keeps single digits', () => {
    expect(deriveBaseName('Step 2 of setup')).toBe('step-2-setup');
  });

  it('falls back when OCR text contains nothing usable', () => {
    expect(deriveBaseName('')).toBe('screenshot');
    expect(deriveBaseName('|| ~ ^ !!')).toBe('screenshot');
    expect(deriveBaseName('a i o')).toBe('screenshot');
  });

  it('honours a custom fallback', () => {
    expect(deriveBaseName('', { fallback: 'Untitled Capture' })).toBe('untitled-capture');
  });

  it('limits the number of words', () => {
    expect(deriveBaseName('one two three four five', { maxWords: 3 })).toBe('one-two-three');
  });

  it('escapes Windows reserved device names', () => {
    expect(deriveBaseName('CON')).toBe('con-screenshot');
    expect(deriveBaseName('nul')).toBe('nul-screenshot');
  });

  it('respects maxLength without trailing hyphens', () => {
    const name = deriveBaseName('Monthly budget overview spreadsheet export', { maxLength: 22 });
    expect(name.length).toBeLessThanOrEqual(22);
    expect(name.endsWith('-')).toBe(false);
  });
});
