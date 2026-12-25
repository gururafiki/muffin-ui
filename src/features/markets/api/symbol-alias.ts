/**
 * Another symbol a company is known by, and the one it is shown under (`market.symbol_alias`).
 *
 * Pure, so `scripts/symbol-alias-check.ts` can assert it without a client.
 */
import { z } from 'zod';

import { parseArray } from '@/lib/agent/schemas';

const zAlias = z.looseObject({
  symbol: z.string(),
  current_symbol: z.string(),
  security_id: z.string().nullish(),
});

/**
 * Where a page asked for `symbol` should go, or null to stay. Never back to the symbol asked for:
 * that would be a page redirecting to itself for ever.
 */
export function currentSymbol(rows: unknown, symbol: string): string | null {
  const alias = parseArray(zAlias, Array.isArray(rows) ? rows : [], 'market.symbol_alias').find(
    (r) => r.symbol === symbol,
  );
  if (!alias || !alias.current_symbol) return null;
  return alias.current_symbol.toUpperCase() === symbol.toUpperCase() ? null : alias.current_symbol;
}

/** The securities a typed ticker names under another symbol, in the order given, each once. */
export function aliasedIds(rows: unknown): string[] {
  const ids = parseArray(zAlias, Array.isArray(rows) ? rows : [], 'market.symbol_alias').flatMap(
    (r) => (r.security_id ? [r.security_id] : []),
  );
  return [...new Set(ids)];
}
