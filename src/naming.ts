/**
 * Utilities for turning OCR output into descriptive kebab-case filenames.
 */

const STOP_WORDS = new Set<string>([
  "a",
  "an",
  "and",
  "are",
  "as",
  "at",
  "be",
  "by",
  "for",
  "from",
  "in",
  "is",
  "it",
  "of",
  "on",
  "or",
  "the",
  "this",
  "to",
  "with",
]);

export interface SlugOptions {
  maxWords?: number;
  maxLength?: number;
}

const DEFAULT_MAX_WORDS = 6;
const DEFAULT_MAX_LENGTH = 60;

/**
 * Convert arbitrary text into a kebab-case slug, dropping stop words
 * and very short tokens that are usually OCR noise.
 */
export function slugify(text: string, options: SlugOptions = {}): string {
  const maxWords = options.maxWords ?? DEFAULT_MAX_WORDS;
  const maxLength = options.maxLength ?? DEFAULT_MAX_LENGTH;

  const words = text
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((word) => word.length > 1 && !STOP_WORDS.has(word));

  const unique: string[] = [];
  for (const word of words) {
    if (!unique.includes(word)) {
      unique.push(word);
    }
    if (unique.length >= maxWords) {
      break;
    }
  }

  let slug = unique.join("-");
  if (slug.length > maxLength) {
    slug = slug.slice(0, maxLength).replace(/-[^-]*$/, "");
  }
  return slug;
}

function pad(value: number): string {
  return value.toString().padStart(2, "0");
}

/**
 * Fallback name used when OCR yields no usable text.
 */
export function fallbackName(date: Date): string {
  const datePart = `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
  const timePart = `${pad(date.getHours())}${pad(date.getMinutes())}${pad(date.getSeconds())}`;
  return `screenshot-${datePart}-${timePart}`;
}

/**
 * Build the base filename (without extension) for a screenshot.
 */
export function buildBaseName(text: string, date: Date, options?: SlugOptions): string {
  const slug = slugify(text, options);
  return slug.length > 0 ? slug : fallbackName(date);
}
