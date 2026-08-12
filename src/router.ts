import type { RoutingRule } from './types';
import { createKeywordMatcher, type KeywordMatcher } from './keywords';

export interface RouteResult {
  /** Destination folder from the matching rule, or null if nothing matched. */
  destination: string | null;
  /** The rule that matched, if any. */
  rule: RoutingRule | null;
  /** Keywords from the matching rule that were found in the text. */
  matched: string[];
}

export type Router = (text: string) => RouteResult;

interface CompiledRule {
  rule: RoutingRule;
  match: KeywordMatcher;
}

const NO_MATCH: RouteResult = Object.freeze({
  destination: null,
  rule: null,
  matched: [],
}) as RouteResult;

/**
 * Builds a router from the configured rules. Rules are evaluated in config
 * order and the first rule with at least one matching keyword wins.
 */
export function createRouter(rules: readonly RoutingRule[]): Router {
  const compiled: CompiledRule[] = rules.map((rule) => ({
    rule,
    match: createKeywordMatcher(rule.keywords),
  }));

  return (text: string): RouteResult => {
    for (const { rule, match } of compiled) {
      const matched = match(text);
      if (matched.length > 0) {
        return { destination: rule.destination, rule, matched };
      }
    }
    return { ...NO_MATCH, matched: [] };
  };
}

/**
 * Routes a single piece of text without keeping a router around.
 * Long-running callers such as the watcher should use createRouter instead.
 */
export function routeByText(text: string, rules: readonly RoutingRule[]): RouteResult {
  return createRouter(rules)(text);
}
