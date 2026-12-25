/**
 * An old ticker leads to its company, and a page never leads to itself.
 *
 * A company is shown under the symbol its price comes from, so `TCTZF` became `0700.HK`. A saved
 * link still says `TCTZF`, and `market.symbol_alias` names where it goes.
 */
import { aliasedIds, currentSymbol } from '../src/features/markets/api/symbol-alias';

// The drift warning in `parseArray` asks Metro's flag, which nothing defines under tsx.
(globalThis as { __DEV__?: boolean }).__DEV__ = false;

let failures = 0;
const check = (ok: boolean, label: string, detail = '') => {
  if (!ok) failures++;
  console.log(`  ${ok ? 'PASS' : 'FAIL'}  ${label}${detail ? ` — ${detail}` : ''}`);
};

const tencent = { symbol: 'TCTZF', current_symbol: '0700.HK', security_id: 'a' };

check(currentSymbol([tencent], 'TCTZF') === '0700.HK', 'an old ticker leads to the one we show');
check(currentSymbol([], 'TCTZF') === null, 'an unknown ticker leads nowhere');
check(currentSymbol(null, 'TCTZF') === null, 'and neither does a failed read');
// The rows must be about the ticker asked for: a loose filter would send every page to Tencent.
check(currentSymbol([tencent], 'BABAF') === null, "another ticker's row is not this one's");
// A page redirecting to itself would do so for ever.
check(
  currentSymbol([{ ...tencent, symbol: 'AAPL', current_symbol: 'aapl' }], 'AAPL') === null,
  'a page never leads to itself, whatever the case',
);
check(currentSymbol([{ symbol: 'TCTZF' }], 'TCTZF') === null, 'a row naming no symbol leads nowhere');

const ids = aliasedIds([
  tencent,
  { symbol: 'TCEHY', current_symbol: '0700.HK', security_id: 'a' },
  { symbol: 'TCTA', current_symbol: 'X.L', security_id: 'b' },
  { symbol: 'TCTB', current_symbol: 'Y.L', security_id: null },
]);
check(ids.join() === 'a,b', 'a company found under two old tickers is one hit', ids.join());

console.log(failures === 0 ? '\nall symbol-alias checks passed' : `\n${failures} FAILED`);
process.exit(failures === 0 ? 0 : 1);
