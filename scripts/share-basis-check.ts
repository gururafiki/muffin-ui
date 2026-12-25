/**
 * A segment share must be a share of something the reader can name.
 *
 * Found on the rendered page, not in a diff: Chevron showed Downstream 77.2%, Upstream 47.9% and
 * All Other 0.3% — 125.4% — beneath a caption correctly stating the shares were of the $231.37B
 * the filing totals those lines to. The caption was right and the arithmetic used reported revenue
 * ($184.43B) instead.
 *
 * THE FIXTURE MAKES THE THREE BASES DISAGREE, because a filer whose lines happen to equal revenue
 * cannot tell them apart.
 */
import { shareBasis } from '../src/features/markets/share-basis';
import {
  companyFigure,
  figureOf,
  MEASURE_LABEL,
  segmentMeasure,
} from '../src/features/markets/segment-measure';

let failures = 0;
const check = (ok: boolean, label: string, detail = '') => {
  if (!ok) failures++;
  console.log(`  ${ok ? 'PASS' : 'FAIL'}  ${label}${detail ? ` — ${detail}` : ''}`);
};

// CHEVRON: lines add to a filed total ABOVE reported revenue (segments before intersegment
// eliminations). The filed total is the denominator, and shares sum to 100.
{
  const r = shareBasis({ revenue: 184_432, disclosed: 231_370, filedTotal: 231_370 });
  check(r.basis === 'filed' && r.total === 231_370,
    'lines that add up to a filed total are shares OF that total, even above revenue',
    `basis=${r.basis} total=${r.total}`);
  const sum = [142_410, 88_379, 581].reduce((a, v) => a + (v / (r.total as number)) * 100, 0);
  check(Math.abs(sum - 100) < 0.5, 'and the shares sum to 100', `${sum.toFixed(1)}%`);
  const wrong = [142_410, 88_379, 581].reduce((a, v) => a + (v / 184_432) * 100, 0);
  check(Math.abs(wrong - 125.4) < 0.5,
    'the old denominator is what produced 125.4% on the page', `${wrong.toFixed(1)}%`);
}

// NOVO: the filer discloses only part of itself. Shares are of REVENUE and the gap is nameable.
{
  const r = shareBasis({ revenue: 309_064, disclosed: 114_000, filedTotal: null });
  check(r.basis === 'revenue' && r.total === 309_064,
    'a partial disclosure is shares of revenue, so the undisclosed gap can be shown',
    `basis=${r.basis}`);
}

// OVER AND RECONCILING TO NOTHING: no honest denominator exists.
{
  const r = shareBasis({ revenue: 100_000, disclosed: 400_000, filedTotal: null });
  check(r.basis === 'none' && r.total === null,
    'lines exceeding revenue that reconcile to nothing get figures and no percentages',
    `basis=${r.basis} total=${r.total}`);
}

// A filed total the lines do NOT add up to is not a denominator either.
{
  const r = shareBasis({ revenue: 100_000, disclosed: 400_000, filedTotal: 999_999 });
  check(r.basis === 'none', 'a filed total the lines miss is ignored, not trusted', `basis=${r.basis}`);
}

// No revenue at all: fall back to the lines' own sum rather than withholding everything.
{
  const r = shareBasis({ revenue: null, disclosed: 500, filedTotal: null });
  check(r.basis === 'filed' && r.total === 500,
    'with no reported revenue the split is still shown against its own total');
}

// A BANK'S SPLIT IS ITS TOTAL INCOME, AND ITS SHARES ARE OF THE FILED TOTAL, NEVER OF REVENUE.
// SMFG's segments sum to its filed gross operating profit, ¥4,844,693 m (measured 2026-11-29). The
// members and the company revenue below are ILLUSTRATIVE: a bank's ordinary revenue (経常収益) is
// larger than that total, which is exactly what makes the two rules disagree. Checked against
// revenue, the split reads as a partial disclosure and every share is of the wrong figure.
{
  const bank = [
    { revenue: null, totalIncome: 2_500_000 },
    { revenue: null, totalIncome: 1_600_000 },
    { revenue: null, totalIncome: 744_693 },
  ];
  const measure = segmentMeasure(bank);
  check(measure === 'total_income' && MEASURE_LABEL[measure] === 'Total income',
    'a split that states only total income is drawn and labelled as total income', measure);
  const disclosed = bank.reduce((a, l) => a + (figureOf(l, measure) ?? 0), 0);
  const companyRevenue = 9_000_000; // illustrative ordinary revenue, above the split
  // With the filed total in hand the split reconciles and revenue is never consulted.
  const filed = shareBasis({
    revenue: companyFigure(measure, companyRevenue), disclosed, filedTotal: 4_844_693,
  });
  check(filed.basis === 'filed' && filed.total === 4_844_693,
    'its shares are of the filed total', `basis=${filed.basis} total=${filed.total}`);
  // WHERE REVENUE IS CONSULTED: a target the lines do not add up to. `reconciled_to` in the serving
  // view is the largest target among a member's metrics, so it can belong to another metric. Then a
  // revenue split falls back to revenue, and a total-income split must fall back to its own sum.
  const unreconciled = shareBasis({
    revenue: companyFigure(measure, companyRevenue), disclosed, filedTotal: 7_777_777,
  });
  check(unreconciled.basis === 'filed' && unreconciled.total === disclosed,
    'without a matching target its shares are of its own total, never of revenue',
    `basis=${unreconciled.basis} total=${unreconciled.total}`);
  const asRevenue = shareBasis({ revenue: companyRevenue, disclosed, filedTotal: 7_777_777 });
  check(asRevenue.basis === 'revenue',
    'checked against revenue it would read as a partial disclosure (the rule this guards)',
    `basis=${asRevenue.basis}`);
}

// A split stating revenue stays a revenue split even when some lines also carry total income.
{
  const mixed = [
    { revenue: 60, totalIncome: 20 },
    { revenue: 40, totalIncome: 80 },
  ];
  check(segmentMeasure(mixed) === 'revenue', 'revenue wins where any line states it');
  check(companyFigure('revenue', 100) === 100 && companyFigure('total_income', 100) === null,
    'only a revenue split is checked against reported revenue');
}

// SMFG AS SERVED (2026-12-04, ¥ m): a negative head-office line is what makes the five lines add up
// to the filed ¥4,844,693 m. Shares must be of that total and match the served
// `total_income_share_pct` (retail 32.11), not of the positive lines' ¥5,057,700 m (30.8%).
{
  const lines = [1_555_600, 1_550_900, 1_253_400, 697_800, -213_007];
  const positive = lines.filter((v) => v > 0).reduce((a, v) => a + v, 0);
  const net = lines.reduce((a, v) => a + v, 0);
  const r = shareBasis({ revenue: null, disclosed: positive, filedTotal: 4_844_693, net });
  check(r.basis === 'filed' && r.total === 4_844_693,
    'a negative line that makes the split add up keeps the filed total as the denominator',
    `basis=${r.basis} total=${r.total}`);
  const retail = (1_555_600 / (r.total as number)) * 100;
  check(Math.abs(retail - 32.11) < 0.01, 'retail is 32.11%, as served', `${retail.toFixed(2)}%`);
  const sum = lines.reduce((a, v) => a + (v / (r.total as number)) * 100, 0);
  check(Math.abs(sum - 100) < 0.01, 'and every line, the negative one included, sums to 100',
    `${sum.toFixed(2)}%`);
  const old = shareBasis({ revenue: null, disclosed: positive, filedTotal: 4_844_693 });
  check(old.total === positive, 'without the signed sum the positive lines were the denominator',
    `total=${old.total}`);
}

// VISA FY2026, as served on 2026-12-06: four revenue lines sum to $64.22B and client incentives
// (−$18.317B) bring them to the $45.903B the filing states, which is reported revenue. Before the
// user's decision of 2026-12-04 the positive lines exceeded revenue by 40% and every share was
// withheld; now they are shares of the net total, as the serving view's `revenue_share_pct` is.
{
  const lines = [23_374, 19_918, 15_251, 5_677, -18_317];
  const positive = lines.filter((v) => v > 0).reduce((a, v) => a + v, 0);
  const net = lines.reduce((a, v) => a + v, 0);
  const r = shareBasis({ revenue: 45_903, disclosed: positive, filedTotal: 45_903, net });
  check(r.basis === 'filed' && r.total === 45_903 && r.signed,
    'a revenue split that adds up only with its negative line takes the net total',
    `basis=${r.basis} total=${r.total} signed=${r.signed}`);
  const data = (23_374 / (r.total as number)) * 100;
  check(Math.abs(data - 50.92) < 0.01, 'data processing is 50.92%, as served', `${data.toFixed(2)}%`);
  const without = shareBasis({ revenue: 45_903, disclosed: positive, filedTotal: 45_903 });
  check(without.basis === 'none', 'without the signed sum the split reads as an over-coverage',
    `basis=${without.basis}`);
  const chevron = shareBasis({ revenue: 184_432, disclosed: 231_370, filedTotal: 231_370 });
  check(!chevron.signed, 'a split whose positive lines reconcile is not signed');
  // A NEGATIVE LINE THAT DOES NOT MAKE THE SPLIT ADD UP CHANGES NOTHING: the over-coverage stands.
  const stray = shareBasis({ revenue: 45_903, disclosed: positive, filedTotal: 45_903, net: 50_000 });
  check(stray.basis === 'none' && !stray.signed,
    'a signed sum that reconciles to nothing does not rescue the split', `basis=${stray.basis}`);
}

// ARCH CAPITAL FY2025: premiums by segment and no segment revenue. They are shares of the premiums
// the filing states, whatever revenue is held: its revenue is larger, and against it Reinsurance
// would read 43.0% rather than 47.6%.
{
  const none = { revenue: null, totalIncome: null };
  const arch = [8_122, 7_771, 1_172].map((premiums) => ({ ...none, premiums }));
  const measure = segmentMeasure(arch);
  check(measure === 'premiums' && MEASURE_LABEL[measure] === 'Premiums',
    'a split that states only premiums is drawn and labelled as premiums', measure);
  const disclosed = arch.reduce((a, l) => a + (figureOf(l, measure) ?? 0), 0);
  const r = shareBasis({
    revenue: companyFigure(measure, 18_900), disclosed, filedTotal: 17_065, net: disclosed,
  });
  const share = (8_122 / (r.total as number)) * 100;
  check(r.basis === 'filed' && Math.abs(share - 47.59) < 0.01,
    'and its shares are of the premiums, never of revenue', `${share.toFixed(2)}%`);
  check(segmentMeasure([{ revenue: 5, totalIncome: null, premiums: 9 }]) === 'revenue',
    'premiums never take the place of a revenue split');
}

console.log(failures === 0 ? '\nSHARE BASIS CHECK PASSED' : `\n${failures} CHECK(S) FAILED`);
if (failures > 0) process.exit(1);
