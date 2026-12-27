/**
 * The valuation chart says WHY a ratio is withheld and WHICH earnings a P/E uses.
 *
 * Since muffin-deployment#433 a ratio takes its quote currency from the bar, so a listing the price
 * lane has not labelled has none. The single old message then said "trades in a different one" of
 * a London line in pence, which states a difference nothing has shown. Each reason is its own
 * fact, so each case below would read wrongly under either of the others' sentences.
 */
import { basisNote, basisSince, withheldNote } from '../src/features/markets/ratio-notes';

let failures = 0;
const check = (ok: boolean, label: string, detail = '') => {
  if (!ok) failures++;
  console.log(`  ${ok ? 'PASS' : 'FAIL'}  ${label}${detail ? ` — ${detail}` : ''}`);
};

// A LONDON LINE BEFORE ITS RELABEL: the report currency is known, the quote currency is not.
{
  const n = withheldNote('P/E', 'GBP', null);
  check(/not known/.test(n) && /listing/.test(n), 'an unlabelled listing says its currency is not known', n);
  check(!/different/.test(n) && !/exchange rate is held/.test(n),
    'and claims no difference and no missing rate', n);
}

// NO REPORTING CURRENCY: a metric with none and no fallback on the company.
{
  const n = withheldNote('P/E', null, 'USD');
  check(/reports in is not known/.test(n) && /USD/.test(n), 'an unknown reporting currency is named as such', n);
}

// BOTH KNOWN, NO RATE: the ADR case.
{
  const n = withheldNote('P/E', 'DKK', 'USD');
  check(/DKK/.test(n) && /USD/.test(n) && /exchange rate/.test(n), 'a missing rate names both currencies', n);
}

// THE BASIS: two known values and nothing invented for a third.
check(/trailing twelve/.test(basisNote('ttm') ?? ''), 'ttm reads as trailing twelve months', String(basisNote('ttm')));
check(/fiscal year/.test(basisNote('annual') ?? ''), 'annual reads as the fiscal year', String(basisNote('annual')));
check(basisNote(null) === null && basisNote('quarter') === null, 'an unknown basis gets no caption');

// A CHART THAT BEGINS ON FISCAL YEARS AND ENDS ON TRAILING ONES (muffin-deployment#663): it says where.
{
  // Newest first, as the hook reads them, with a bar from before the first report.
  const bars = [
    { date: '2026-10-02', eps_basis: 'ttm' }, { date: '2026-05-01', eps_basis: 'ttm' },
    { date: '2026-01-09', eps_basis: 'annual' }, { date: '2024-01-05', eps_basis: 'annual' },
    { date: '2023-01-06', eps_basis: null },
  ];
  check(basisSince(bars) === '2026-05-01', 'the change is the first bar on the newest basis', String(basisSince(bars)));
  check(basisSince([...bars].reverse()) === '2026-05-01', 'whichever way the bars are ordered');
  check(basisSince(bars.slice(0, 2)) === null && basisSince(bars.slice(2)) === null,
    'one basis throughout has no change to name, and an unlabelled bar is not one');
  check(basisSince([]) === null, 'nor has an empty chart');
  const n = basisNote('ttm', '2026-05-01') ?? '';
  check(/from May 2026/.test(n) && /fiscal year/.test(n), 'the caption names both and the month', n);
  check(!/no trailing/.test(n), 'and does not say there is no trailing figure');
}

if (failures) {
  console.log(`\n${failures} failure(s)`);
  process.exit(1);
}
console.log('\nratio notes: every reason and basis reads as its own fact');
