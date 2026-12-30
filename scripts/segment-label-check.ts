// `memberLabel` — offline, no credentials, no browser.
//
// WHY THIS EXISTS. Samsung's business lines rendered on the deployed page as
//
//   "Dx Division Member Of Reportable Segments Member Of Disclosure Of Operating Segments Table Of"
//
// — a 90-character machine path where a division name belongs, on all four of its segments. It was
// found by LOOKING at the page; nothing else could see it, because a label is not a number and no
// assertion in this repo read one. That is the gap this file closes.
//
// The cause is that SEC and DART name a member differently. `amzn:AmazonWebServicesSegmentMember`
// needs one trailing `Member` removed; a Korean code is a whole PATH,
// `<Name>MemberOf<Parent>MemberOf<Table>TableOfMember`, and only its head is the name. So the two
// vocabularies are asserted TOGETHER here — a rule that fixes Korea and quietly mangles the US
// would pass a Korea-only check.
import { memberLabel } from '../src/features/markets/segment-label';

let failures = 0;
function check(label: string, ok: boolean, detail = ''): void {
  if (!ok) failures++;
  console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${label}${detail ? ` — ${detail}` : ''}`);
}

console.log('\nDART — a member code is a path, and only its head is the name');
const DART = 'entity00126380:DxDivisionMemberOfReportableSegmentsMemberOfDisclosureOfOperatingSegmentsTableOfMember';
check('the head of the path is the name', memberLabel(DART) === 'Dx Division', memberLabel(DART));
check(
  'and none of the path survives',
  !/MemberOf|Table Of|Disclosure/i.test(memberLabel(DART)),
  memberLabel(DART),
);
check(
  'a one-word division keeps its word',
  memberLabel('entity00126380:HarmanMemberOfReportableSegmentsMemberOfDisclosureOfOperatingSegmentsTableOfMember') === 'Harman',
);
check(
  'a geography member resolves the same way',
  memberLabel('entity00164788:EuropeMemberOfForeignCountriesMemberOfDisclosureOfGeographicalAreasTableOfMember') === 'Europe',
);
check(
  'a multi-word head keeps every word',
  memberLabel('entity00164788:PartsOfAfterSalesServicesMemberOfReportableSegmentsMemberOfDisclosureOfOperatingSegmentsTableOfMember')
    === 'Parts Of After Sales Services',
);

// THE OTHER VOCABULARY, WHICH THE FIX MUST NOT TOUCH. An SEC code contains no `MemberOf`, so the
// path rule is inert for it — asserted rather than assumed, because "fix Korea" and "break the US"
// is one edit away and 320 of 380 member codes in the universe are SEC extensions.
console.log('\nSEC — unchanged by the path rule');
check('an extension member still reads as a name',
  memberLabel('amzn:AmazonWebServicesSegmentMember') === 'Amazon Web Services');
check('a standard member does too', memberLabel('us-gaap:ProductMember') === 'Product');
check('a non-segment member keeps its Segment',
  memberLabel('us-gaap:CorporateNonSegmentMember') === 'Corporate Non Segment', memberLabel('us-gaap:CorporateNonSegmentMember'));
check('a country member is left alone', memberLabel('dart:USMember') === 'US');
check('an abbreviation is parted from the next word',
  memberLabel('spcx:SISolutionsAndInfrastructureMember') === 'SI Solutions And Infrastructure'
    && memberLabel('x:NonUSAndNonUKMember') === 'Non US And Non UK',
  memberLabel('spcx:SISolutionsAndInfrastructureMember'));
check('and is left whole at the end, in a plural, and before a glued "and"',
  memberLabel('spcx:SIMember') === 'SI' && memberLabel('x:ATVsMember') === 'ATVs'
    && memberLabel('x:AutoCADandFamilyMember') === 'Auto CADand Family',
  memberLabel('x:AutoCADandFamilyMember'));
check('a namespace is never part of the label', !memberLabel('amzn:AmazonWebServicesSegmentMember').includes(':'));

console.log('\nCNINFO, EDINET, ESEF and MOPS — a printed name passes through whole');
check('a CNINFO name with a unit is not split', memberLabel('cninfo:1.5MW-2MW') === '1.5MW-2MW', memberLabel('cninfo:1.5MW-2MW'));
check('a CNINFO name with a product code is not split', memberLabel('cninfo:3C数码') === '3C数码', memberLabel('cninfo:3C数码'));
check('an EDINET name passes through', memberLabel('edinet:自動車事業') === '自動車事業');
check('an EDINET name ending in a Latin word keeps it', memberLabel('edinet:ICT Segment') === 'ICT Segment', memberLabel('edinet:ICT Segment'));
check('an ESEF name keeps its camel case', memberLabel('esef:iPhone') === 'iPhone', memberLabel('esef:iPhone'));
check('a printed name ending in Member keeps it', memberLabel('esef:Other Member') === 'Other Member');
check('a MOPS name with a Latin code in it passes through',
  memberLabel('mops:智能系統事業群(iSystem)') === '智能系統事業群(iSystem)', memberLabel('mops:智能系統事業群(iSystem)'));
check('a MOPS name ending in a camel-case word keeps it',
  memberLabel('mops:綜合服務事業及其他(AS+andOthers)') === '綜合服務事業及其他(AS+andOthers)',
  memberLabel('mops:綜合服務事業及其他(AS+andOthers)'));
check('a Hong Kong name keeps its capitals and its last word',
  memberLabel('hkex:FinTech and Business Services') === 'FinTech and Business Services' &&
  memberLabel('hkex:Mining segment') === 'Mining segment' && memberLabel('hkex:6-APA') === '6-APA',
  memberLabel('hkex:FinTech and Business Services'));
check('a Brazilian name keeps its capitals and its brackets',
  memberLabel('cvm:UTEs e PCHs') === 'UTEs e PCHs' && memberLabel('cvm:Raízen (JV)') === 'Raízen (JV)',
  memberLabel('cvm:UTEs e PCHs'));
check('an XBRL code in a filer namespace is still split', memberLabel('cninfox:FooBarMember') === 'Foo Bar');

console.log('\ndegenerate input');
check('a code that reduces to nothing falls back to itself', memberLabel('Member') === 'Member');
check('an empty string does not throw', memberLabel('') === '');

console.log(failures === 0 ? '\nALL SEGMENT LABEL CHECKS PASSED' : `\n${failures} CHECK(S) FAILED`);
if (failures > 0) process.exit(1);
