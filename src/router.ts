/**
 * Keyword-based routing.
 *
 * Given OCR text extracted from a screenshot and a list of routing rules
 * from the config file, decide which destination folder (relative to the
 * output root) the screenshot should be filed under. For example, a rule
 * with keywords ["invoice", "receipt"] can send matching files to
 * "receipts".
 */

export type MatchMode = 'any' | 'all';

export interface RoutingRule {
  /** Human-readable rule name, used in logs. */
  name?: string;
  /** Keywords to look for in the OCR text. */
  keywords: string[];
  /** Destination folder, relative to the output root. */
  destination: string;
  /** Whether any keyword or all keywords must match. Defaults to 'any'. */
  match?: MatchMode;
  /** Case-sensitive matching. Defaults to false. */
  caseSensitive?: boolean;
  /** Higher priority rules are evaluated first. Defaults to 0. */
  priority?: number;
}

export interface RouteResult {
  /** Destination folder relative to the output root, or null for no match. */
  destination: string | null;
  /** The rule that matched, if any. */
  rule: RoutingRule | null;
  /** Keywords that were found in the text for the matching rule. */
  matchedKeywords: string[];
}

const NO_MATCH: RouteResult = {
  destination: null,
  rule: null,
  matchedKeywords: [],
};

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Returns true when the keyword appears in the text as a whole word
 * (or phrase). Word boundaries avoid matching "bill" inside "billboard".
 */
function containsKeyword(text: string, keyword: string, caseSensitive: boolean): boolean {
  const trimmed = keyword.trim();
  if (trimmed.length === 0) {
    return false;
  }
  const pattern = new RegExp(`\\b${escapeRegExp(trimmed)}\\b`, caseSensitive ? '' : 'i');
  return pattern.test(text);
}

function evaluateRule(text: string, rule: RoutingRule): string[] | null {
  const caseSensitive = rule.caseSensitive ?? false;
  const mode: MatchMode = rule.match ?? 'any';
  const matched = rule.keywords.filter((keyword) =>
    containsKeyword(text, keyword, caseSensitive),
  );

  if (mode === 'all') {
    return matched.length === rule.keywords.length && matched.length > 0 ? matched : null;
  }
  return matched.length > 0 ? matched : null;
}

/**
 * Sorts rules by descending priority while keeping config order stable
 * for rules with equal priority.
 */
export function sortRules(rules: readonly RoutingRule[]): RoutingRule[] {
  return rules
    .map((rule, index) => ({ rule, index }))
    .sort((a, b) => {
      const diff = (b.rule.priority ?? 0) - (a.rule.priority ?? 0);
      return diff !== 0 ? diff : a.index - b.index;
    })
    .map(({ rule }) => rule);
}

/**
 * Resolves the destination folder for a piece of OCR text. The first rule
 * (by priority, then config order) that matches wins.
 */
export function resolveRoute(text: string, rules: readonly RoutingRule[]): RouteResult {
  if (!text || rules.length === 0) {
    return NO_MATCH;
  }

  for (const rule of sortRules(rules)) {
    const matched = evaluateRule(text, rule);
    if (matched) {
      return {
        destination: rule.destination,
        rule,
        matchedKeywords: matched,
      };
    }
  }

  return NO_MATCH;
}

/**
 * Validates raw routing rules loaded from JSON. Throws a descriptive error
 * on the first invalid entry so config mistakes surface early.
 */
export function parseRoutingRules(raw: unknown): RoutingRule[] {
  if (raw === undefined || raw === null) {
    return [];
  }
  if (!Array.isArray(raw)) {
    throw new Error('Config error: "rules" must be an array');
  }

  return raw.map((entry, index): RoutingRule => {
    const where = `rules[${index}]`;
    if (typeof entry !== 'object' || entry === null) {
      throw new Error(`Config error: ${where} must be an object`);
    }
    const candidate = entry as Record<string, unknown>;

    const keywords = candidate.keywords;
    if (
      !Array.isArray(keywords) ||
      keywords.length === 0 ||
      !keywords.every((k) => typeof k === 'string' && k.trim().length > 0)
    ) {
      throw new Error(`Config error: ${where}.keywords must be a non-empty array of strings`);
    }

    const destination = candidate.destination;
    if (typeof destination !== 'string' || destination.trim().length === 0) {
      throw new Error(`Config error: ${where}.destination must be a non-empty string`);
    }

    const match = candidate.match;
    if (match !== undefined && match !== 'any' && match !== 'all') {
      throw new Error(`Config error: ${where}.match must be "any" or "all"`);
    }

    const priority = candidate.priority;
    if (priority !== undefined && (typeof priority !== 'number' || !Number.isFinite(priority))) {
      throw new Error(`Config error: ${where}.priority must be a finite number`);
    }

    const caseSensitive = candidate.caseSensitive;
    if (caseSensitive !== undefined && typeof caseSensitive !== 'boolean') {
      throw new Error(`Config error: ${where}.caseSensitive must be a boolean`);
    }

    const name = candidate.name;
    if (name !== undefined && typeof name !== 'string') {
      throw new Error(`Config error: ${where}.name must be a string`);
    }

    return {
      name: name as string | undefined,
      keywords: (keywords as string[]).map((k) => k.trim()),
      destination: destination.trim(),
      match: match as MatchMode | undefined,
      caseSensitive: caseSensitive as boolean | undefined,
      priority: priority as number | undefined,
    };
  });
}
