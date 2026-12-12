// `segment-note-tables.ts` — offline, no credentials, no browser.
//
// WHY THIS EXISTS. The section shows a filing's tables as printed (the user, 2026-12-07). What can
// go wrong is not arithmetic but fidelity: a cell edited, a column dropped that held text, the
// filing's order lost, or a pathological table rendered whole. Each case below is one of those.
import {
  MAX_SHOWN_ROWS,
  prepareNoteTables,
  reasonFor,
  trimTable,
} from '../src/features/markets/segment-note-tables';

let failures = 0;
function check(label: string, ok: boolean, detail = ''): void {
  if (!ok) failures++;
  console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${label}${detail ? ` — ${detail}` : ''}`);
}

console.log('\nA table is shown as printed');
const printed = [
  ['', '報告セグメント', '', '報告セグメント'],
  ['', 'たばこ', '', '加工食品'],
  ['', '', '', ''],
  ['売上収益', '1,234,5', '', '△17,121'],
];
const trimmed = trimTable(printed);
check('an empty row is dropped', trimmed.length === 3, JSON.stringify(trimmed));
check('a column with no text in any row is dropped', trimmed.every((r) => r.length === 3));
check('a cell is never edited', trimmed[2][1] === '1,234,5' && trimmed[2][2] === '△17,121', JSON.stringify(trimmed[2]));
check('a label column with text stays', trimmed[2][0] === '売上収益');

console.log('\nThe note keeps its order, and a long table is bounded');
const tables = prepareNoteTables([
  { position: 2, heading: 'のれん', rows: [['', 'A'], ['残高', '3']], kind: 'skip', outcome: 'skipped_kind' },
  { position: 0, heading: ' 主要な顧客 ', rows: [['顧客', '売上高'], ['X', '9']], kind: 'skip', outcome: 'skipped_kind' },
  { position: 1, heading: '', rows: [[''], ['']], kind: null, outcome: 'no_kind' },
  { position: 3, heading: 'long', rows: Array.from({ length: 55 }, (_, i) => ['r', String(i)]), kind: 'business', outcome: 'no_anchor' },
]);
check('in the filing\'s order', tables.map((t) => t.key).join(',') === '0,2,3', tables.map((t) => t.key).join(','));
check('a table that prints nothing is not shown', !tables.some((t) => t.key === '1'));
check('a heading is trimmed, not rewritten', tables[0].heading === '主要な顧客');
check('a long table is bounded and says how much is not shown',
  tables[2].rows.length === MAX_SHOWN_ROWS && tables[2].hidden === 55 - MAX_SHOWN_ROWS);

console.log('\nWhy a table is not read is said in words');
check('a skipped table', reasonFor('skipped_kind') === 'Other segment information');
check('a read table is shown and says so', reasonFor('read') === 'Read into the figures above');
check('an outcome this app does not know is still shown', reasonFor('something_new') === 'Not read into figures');

console.log(failures === 0 ? '\nALL SEGMENT NOTE TABLE CHECKS PASSED' : `\n${failures} CHECK(S) FAILED`);
if (failures > 0) process.exit(1);
