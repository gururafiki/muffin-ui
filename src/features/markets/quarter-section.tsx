/**
 * Business lines for one quarter, where a company has no full year of them. Nothing for anyone else.
 *
 * Drawn by the same component as a year's split, under the quarter's own date, and handed no revenue
 * to be checked against: the page holds the year's, and a quarter is not a part of it.
 */
import { useState } from 'react';

import type { useSegmentQuarter } from './api/use-segment-quarter';
import type { SegmentKind } from './api/use-segments';
import { SegmentBreakdown } from './segment-breakdown';

export function QuarterSection({ quarter }: { quarter: ReturnType<typeof useSegmentQuarter> }) {
  const { kinds, byKind, periodByKind, currency } = quarter;
  const [chosen, setChosen] = useState<SegmentKind | null>(null);
  const kind = chosen && kinds.includes(chosen) ? chosen : (kinds[0] ?? null);
  if (!kind) return null;
  return (
    <SegmentBreakdown
      quarter
      kinds={kinds}
      kind={kind}
      onKindChange={setChosen}
      lines={byKind.get(kind) ?? []}
      currency={currency}
      periodEnding={periodByKind.get(kind) ?? null}
      revenue={null}
    />
  );
}
