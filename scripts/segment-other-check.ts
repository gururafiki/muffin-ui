// `segment-other.ts` — offline, no credentials, no browser.
//
// WHY THIS EXISTS. "More from the filing" shows every figure a filing states that no split shows
// (the user's rule, 2026-12-06). Its rows are labels and groupings, not numbers, and a label is what
// no other check in this repo reads: a dimension rendered as `srt:MajorCustomersAxis`, an
// acquisition's goodwill in a block of its own, or a superseded year first would all pass the
// typecheck. Each case below is one of those.
import {
  dimensionLabel,
  groupOtherFigures,
  qualifierText,
  type OtherFigure,
} from '../src/features/markets/segment-other';

let failures = 0;
function check(label: string, ok: boolean, detail = ''): void {
  if (!ok) failures++;
  console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${label}${detail ? ` — ${detail}` : ''}`);
}

console.log('\nA dimension is named, not printed as a code');
for (const [code, want] of [
  ['srt:MajorCustomersAxis', 'Major customers'],
  ['us-gaap:StatementBusinessSegmentsAxis', 'Business segments'],
  ['srt:ConsolidationItemsAxis', 'Consolidation items'],
  ['dei:LegalEntityAxis', 'Legal entity'],
  ['ifrs-full:SegmentConsolidationItemsAxis', 'Segment consolidation items'],
  ['edinet:報告セグメント', '報告セグメント'],
  ['hkex:segments', 'segments'],
] as const) {
  check(`${code} -> ${want}`, dimensionLabel(code) === want, dimensionLabel(code));
}

console.log('\nA figure says what else it is');
const q = qualifierText(
  'srt:ConsolidationItemsAxis=us-gaap:IntersegmentEliminationMember;srt:MajorCustomersAxis=x:CustomerOneMember',
);
check(
  'each other dimension, named, in the order stored',
  q === 'Consolidation items: Intersegment Elimination · Major customers: Customer One',
  String(q),
);
check('no qualifiers, no detail', qualifierText('') === null);

console.log('\nYears and groups');
const base = { kind: null, memberLabel: null, parentMember: null, qualifiers: '', currency: 'EUR', partition: 0 };
const fig = (o: Partial<OtherFigure>): OtherFigure => ({
  ...base,
  axis: 'ifrs-full:SegmentsAxis',
  memberCode: 'x:AMember',
  metric: 'revenue',
  periodType: 'annual',
  periodEnding: '2025-12-31',
  value: 1,
  ...o,
});
const years = groupOtherFigures([
  fig({ memberCode: 'country:ES', memberLabel: 'Spain', value: 11990 }),
  fig({ memberCode: 'country:BR', memberLabel: 'Brazil', value: 12602 }),
  fig({ periodEnding: '2024-12-31', value: 7 }),
  // An acquisition's goodwill, stated at the acquisition date.
  fig({ axis: 'us-gaap:BusinessAcquisitionAxis', memberCode: 'x:WizMember', metric: 'goodwill', periodType: 'instant', periodEnding: '2025-03-11', value: 22705 }),
  fig({ memberCode: 'x:A1Member', parentMember: 'x:AMember', qualifiers: 'srt:ConsolidationItemsAxis=us-gaap:IntersegmentEliminationMember', value: -4 }),
  fig({ memberCode: 'x:DMember', partition: 2, value: 100 }),
]);
check('newest year first', years.map((y) => y.periodEnding).join(',') === '2025-12-31,2024-12-31',
  years.map((y) => y.periodEnding).join(','));
const fy25 = years[0];
check(
  "an acquisition's goodwill joins the year it falls in",
  fy25.groups.some((g) => g.title === 'Business acquisition' && g.rows[0].metric === 'Goodwill'),
  fy25.groups.map((g) => g.title).join(' | '),
);
const segs = fy25.groups.find((g) => g.title === 'Segments');
check('a place keeps its published label', !!segs?.rows.some((r) => r.label === 'Spain'));
check('the larger figure first within a metric', segs?.rows[0].label === 'Brazil', segs?.rows[0].label);
check(
  'a cross-tab cell names its parent',
  !!segs?.rows.some((r) => r.label === 'A › A1' && r.detail === 'Consolidation items: Intersegment Elimination'),
  segs?.rows.map((r) => `${r.label} [${r.detail}]`).join('; '),
);
check(
  'a second split says it is one',
  !!segs?.rows.some((r) => r.label === 'D' && r.detail === 'Another split the filing also states'),
);
const gross = groupOtherFigures([
  fig({ metric: 'revenue_including_intersegment', value: 62 }),
  fig({ memberCode: 'x:BMember', metric: 'revenue', value: 40 }),
])[0].groups[0].rows;
check(
  'revenue including intersegment sales is named and follows revenue',
  gross.map((r) => r.metric).join(',') === 'Revenue,Revenue incl. intersegment sales',
  gross.map((r) => r.metric).join(','),
);
check('nothing in, nothing out', groupOtherFigures([]).length === 0);

if (failures) {
  console.error(`\n${failures} check(s) failed`);
  process.exit(1);
}
console.log('\nall segment-other checks passed');
