// `segmentSource` — offline, no credentials, no browser.
//
// Brazil's data is used under a licence whose condition is that it is named where it is shown, so a
// missing or unnamed source is more than a cosmetic fault.
import { segmentSource } from '../src/features/markets/segment-source';
import { statementSource } from '../src/features/markets/statement-source';

let failures = 0;
function check(label: string, ok: boolean, detail = ''): void {
  if (!ok) failures++;
  console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${label}${detail ? ` — ${detail}` : ''}`);
}

const cvm = segmentSource(['cvm', 'cvm', null]) ?? '';
check('Brazil names its regulator and its licence', /CVM \(Brazil\)/.test(cvm) && /Open Database License/.test(cvm), cvm);
check('a source named by several rows is named once', cvm.match(/CVM/g)?.length === 1, cvm);
const every = ['sec-segments', 'cninfo', 'cvm', 'dart', 'edinet', 'hkex', 'mops', 'nse', 'xbrl-org'];
for (const code of every) {
  const text = segmentSource([code]) ?? '';
  check(`${code} is named in words`, text.startsWith('Source: ') && !text.endsWith(` ${code}`), text);
}
check('a source not in the list is shown as it is', segmentSource(['new-one']) === 'Source: new-one');
check('two sources are both named', /SEC.*;.*CNINFO/.test(segmentSource(['sec-segments', 'cninfo']) ?? ''));
check('no rows, no line', segmentSource([null, undefined]) === null && segmentSource([]) === null);

// The income statement: SEC's two codes are one source, and Yahoo is named only where a row is its.
check('filed figures are the SEC\'s', statementSource(['sec-xbrl', 'sec', null]) === 'SEC filings');
check('two sources are both named, the newest first', statementSource(['yfinance', 'sec-xbrl']) === 'Yahoo Finance, SEC filings');
for (const [code, country] of [['edinet', 'Japan'], ['dart', 'Korea'], ['nse', 'India']] as const) {
  check(`accounts filed in ${country} name their regulator`, statementSource([code])?.includes(country) === true);
}
check('an unknown statement source is shown as it is', statementSource(['new-one']) === 'new-one');
check('no statement rows, no source', statementSource([null, undefined]) === null);

console.log(failures === 0 ? '\nALL SEGMENT SOURCE CHECKS PASSED' : `\n${failures} CHECK(S) FAILED`);
if (failures > 0) process.exit(1);
