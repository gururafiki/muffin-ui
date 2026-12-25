/**
 * Whose documents a company's business lines come from, as one line under them.
 *
 * NAMING THE SOURCE IS A CONDITION OF USING ONE OF THEM: Brazil's regulator publishes its data under
 * the Open Database License, which asks that the source and the licence be named wherever the data is
 * shown. Every other regulator is named the same way, so a reader always knows whose filing it is.
 *
 * Pure, so `scripts/segment-source-check.ts` can drive it offline.
 */
const SOURCES: Record<string, string> = {
  'sec-segments': 'company filings with the SEC (United States)',
  cninfo: 'annual reports on CNINFO (China)',
  cvm: 'CVM (Brazil), yearly statements, under the Open Database License (ODbL)',
  dart: 'company filings on DART (Korea)',
  edinet: 'company filings on EDINET (Japan)',
  hkex: 'annual reports on HKEXnews (Hong Kong)',
  mops: 'annual reports on MOPS (Taiwan)',
  nse: 'company results on NSE (India)',
  'xbrl-org': 'European annual reports, from filings.xbrl.org',
};

/** "Source: …" for the codes on the page, or null where there are none. An unknown code is shown
 *  as it is rather than dropped: a source left out reads as a figure with none. */
export function segmentSource(codes: readonly (string | null | undefined)[]): string | null {
  const named = [...new Set(codes.filter((c): c is string => !!c))].map((c) => SOURCES[c] ?? c);
  return named.length > 0 ? `Source: ${named.join('; ')}` : null;
}
