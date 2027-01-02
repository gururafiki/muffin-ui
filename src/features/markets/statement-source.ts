/**
 * Whose figures a company's income statement shows. The section named Yahoo whatever the row said,
 * and most US companies' figures are the ones they filed with the SEC. So are, since January 2027,
 * those of Japanese, Korean and Indian companies with their own regulator.
 *
 * Pure, so `scripts/segment-source-check.ts` can drive it offline.
 */
const SOURCES: Record<string, string> = {
  'sec-xbrl': 'SEC filings',
  sec: 'SEC filings',
  edinet: 'EDINET (Japan)',
  dart: 'DART (Korea)',
  nse: 'NSE (India)',
  yfinance: 'Yahoo Finance',
};

/** The sources of the rows shown, each once and newest row's first. An unknown code is shown as it
 *  is; null where no row names one. */
export function statementSource(codes: readonly (string | null | undefined)[]): string | null {
  const named = [...new Set(codes.filter((c): c is string => !!c).map((c) => SOURCES[c] ?? c))];
  return named.length > 0 ? named.join(', ') : null;
}
