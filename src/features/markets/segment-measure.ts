/**
 * What a segment split measures: revenue, a bank's total income, or an insurer's premiums.
 *
 * A BANK'S BUSINESS LINES ARE NOT REVENUE. SMFG, Sumitomo Mitsui Trust, Resona, SBI Shinsei and
 * Aozora state their segments as gross operating profit (業務粗利益), and the serving view carries
 * that as `total_income` beside an empty `revenue` (the user's decisions of 2026-11-27: its own
 * metric, labelled "Total income", shares taken of it). Read as revenue, the split would vanish
 * from the donuts and every row would read "—"; relabelled as revenue, it would claim a figure the
 * filing never states.
 *
 * A TOTAL-INCOME SPLIT IS NEVER CHECKED AGAINST REPORTED REVENUE. A bank's ordinary revenue
 * (経常収益) is a different and larger figure, so `shareBasis` would call the split a partial
 * disclosure and take every share of the wrong denominator. Its shares are of the total the filing
 * reconciles it to.
 *
 * AN INSURER'S PREMIUMS ARE A SPLIT OF THEIR OWN (the user's decision, 2026-12-25), in a section of
 * their own and from a view of their own (`security_segment_premiums`). They are never drawn beside
 * revenue nor checked against it: an insurer earns on its investments too.
 *
 * PURE, AND IN ITS OWN MODULE FOR THAT REASON — `segment-breakdown.tsx` imports react-native, which
 * `tsx` cannot transform (the same split as `share-basis.ts`).
 */
export type SegmentMeasure = 'revenue' | 'total_income' | 'premiums';

export interface Measured {
  revenue: number | null;
  totalIncome: number | null;
  /** Set only on a line of the premiums split, which carries nothing else. */
  premiums?: number | null;
}

export const MEASURE_LABEL: Record<SegmentMeasure, string> = {
  revenue: 'Revenue',
  total_income: 'Total income',
  premiums: 'Premiums',
};

/**
 * Revenue wherever any line states it; total income only for a split that states no revenue, and
 * premiums only for one that states neither.
 */
export function segmentMeasure(lines: readonly Measured[]): SegmentMeasure {
  if (lines.some((l) => l.revenue !== null && l.revenue > 0)) return 'revenue';
  if (lines.some((l) => l.totalIncome !== null && l.totalIncome > 0)) return 'total_income';
  if (lines.some((l) => (l.premiums ?? 0) > 0)) return 'premiums';
  return 'revenue';
}

/** A line's figure under the split's measure. */
export function figureOf(line: Measured, measure: SegmentMeasure): number | null {
  if (measure === 'premiums') return line.premiums ?? null;
  return measure === 'revenue' ? line.revenue : line.totalIncome;
}

/**
 * The company figure a split's shares may be checked against: reported revenue for a revenue
 * split, and nothing for total income or premiums, which no statement in this schema carries.
 */
export function companyFigure(measure: SegmentMeasure, revenue: number | null): number | null {
  return measure === 'revenue' ? revenue : null;
}
