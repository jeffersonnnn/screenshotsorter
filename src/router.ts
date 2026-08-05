import { compileKeywords, matchesKeyword, prepareHaystack, type CompiledKeyword } from './keywords.js';

export interface RouteRule {
  /** Optional label used in logs and dry-run previews. */
  name?: string;
  /** Words or phrases that trigger this rule. */
  keywords: string[];
  /** Destination folder, relative to the output root. */
  folder: string;
  /** Higher priority rules win over lower ones regardless of match count. */
  priority?: number;
}

export interface CompiledRule {
  rule: RouteRule;
  keywords: CompiledKeyword[];
  priority: number;
  order: number;
}

export interface RouteMatch {
  rule: RouteRule;
  matched: string[];
}

/**
 * Normalize all rule keywords once up front. The watcher may process many
 * screenshots per session, so avoid re-normalizing config on every file.
 */
export function compileRules(rules: readonly RouteRule[]): CompiledRule[] {
  return rules
    .map((rule, order) => ({
      rule,
      keywords: compileKeywords(rule.keywords),
      priority: rule.priority ?? 0,
      order,
    }))
    .filter((compiled) => compiled.keywords.length > 0);
}

function isBetter(candidate: CompiledRule, matched: number, best: { rule: CompiledRule; matched: number }): boolean {
  if (candidate.priority !== best.rule.priority) return candidate.priority > best.rule.priority;
  if (matched !== best.matched) return matched > best.matched;
  return candidate.order < best.rule.order;
}

/**
 * Pick the best rule for the given OCR text.
 *
 * Ordering: highest priority first, then the rule with the most distinct
 * keyword hits, then whichever rule appears first in the config.
 */
export function routeText(text: string, rules: readonly CompiledRule[]): RouteMatch | null {
  const haystack = prepareHaystack(text);
  let best: { rule: CompiledRule; matched: number; keywords: string[] } | null = null;

  for (const compiled of rules) {
    const hits = compiled.keywords.filter((keyword) => matchesKeyword(keyword, haystack)).map((k) => k.raw);
    if (hits.length === 0) continue;
    if (!best || isBetter(compiled, hits.length, best)) {
      best = { rule: compiled, matched: hits.length, keywords: hits };
    }
  }

  return best ? { rule: best.rule.rule, matched: best.keywords } : null;
}

/** Convenience wrapper returning just the destination folder. */
export function resolveFolder(text: string, rules: readonly CompiledRule[], fallback: string): string {
  return routeText(text, rules)?.rule.folder ?? fallback;
}
