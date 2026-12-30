/**
 * What a split's figures cover: a fiscal year, or one quarter.
 *
 * A QUARTER MUST NEVER READ AS A YEAR. A company that listed this year has no full year of business
 * lines until its first annual report, so its newest quarter is shown (`security_segment_quarter`),
 * and "FY 2026" over it would claim four times what it holds.
 *
 * Pure, so `scripts/segment-dimensions-check.ts` can drive it offline.
 */
export function periodLabel(periodEnding: string | null, quarter: boolean): string | null {
  if (!periodEnding) return null;
  if (!quarter) return `FY ${periodEnding.slice(0, 4)}`;
  const day = new Date(`${periodEnding}T00:00:00Z`).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });
  return `Quarter to ${day}`;
}
