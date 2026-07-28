import { compileKeywords, findMatches, type CompiledKeyword } from './keywords.js';

/**
 * Minimal shape a routing rule must have. The router is generic so it does
 * not need to know how destinations are represented in the config.
 */
export interface KeywordRule {
  keywords: string[];
}

export interface RouteMatch<R extends KeywordRule> {
  rule: R;
  /** Index of the rule in the original config, useful for logging. */
  index: number;
  /** Keywords from the rule that were found in the OCR text. */
  matched: string[];
}

interface CompiledRule<R extends KeywordRule> {
  rule: R;
  index: number;
  keywords: CompiledKeyword[];
}

export type Router<R extends KeywordRule> = (text: string) => RouteMatch<R> | null;

/**
 * Builds a router that compiles every rule's keywords up front. Rules are
 * evaluated in declaration order and the first rule with at least one
 * matching keyword wins, so more specific rules should be listed first.
 */
export function createRouter<R extends KeywordRule>(rules: readonly R[]): Router<R> {
  const compiled: CompiledRule<R>[] = rules
    .map((rule, index) => ({ rule, index, keywords: compileKeywords(rule.keywords) }))
    .filter((entry) => entry.keywords.length > 0);

  return (text: string): RouteMatch<R> | null => {
    for (const entry of compiled) {
      const matched = findMatches(text, entry.keywords);
      if (matched.length > 0) {
        return { rule: entry.rule, index: entry.index, matched };
      }
    }
    return null;
  };
}

/**
 * One-shot routing helper. Recompiles the rules on each call, so long-running
 * callers such as the watcher should hold on to a router from createRouter().
 */
export function routeByText<R extends KeywordRule>(text: string, rules: readonly R[]): RouteMatch<R> | null {
  return createRouter(rules)(text);
}
