/**
 * The two segment sections, composed so they cannot disagree.
 *
 * THE SELECTED DIMENSION LIVES HERE, not in either section. The Sankey's left column and the
 * breakdown's donuts are the SAME split drawn twice, so a reader who switches to Geography must see
 * geographies in both — two independent `useState` calls would drift apart the moment a tab is
 * tapped, and the diagram would silently show products while the list below showed countries.
 *
 * Both sections render independently of each other's data: the waterfall appears for any filer with
 * statements (8,949 of them), the breakdown only where segments are disclosed (66). Neither blocks
 * the other.
 */
import { useState } from 'react';

import { Text } from '@/components/ui';

import { useIncomeFlow } from './api/use-income-flow';
import { useSegmentNoteTables } from './api/use-segment-note-tables';
import { useSegmentOther } from './api/use-segment-other';
import { useSegmentQuarter } from './api/use-segment-quarter';
import { useSegments, type SegmentKind } from './api/use-segments';
import { IncomeFlowSection } from './income-flow-section';
import { PremiumsSection } from './premiums-section';
import { QuarterSection } from './quarter-section';
import { SegmentBreakdown } from './segment-breakdown';
import { SegmentNoteTablesSection } from './segment-note-tables-section';
import { SegmentOtherSection } from './segment-other-section';
import { segmentSource } from './segment-source';

export function BusinessLines({ securityId }: { securityId: string | null | undefined }) {
  const { kinds, byKind, currency, periodByKind, sources, loading, empty } = useSegments(securityId);
  // THE SAME QUERIES THE TWO SECTIONS BELOW RUN, served from cache: a company with no split still
  // shows its filing's other figures, and those need their source named too.
  const other = useSegmentOther(securityId);
  const tables = useSegmentNoteTables(securityId);
  // A NEW COMPANY HAS NO FULL YEAR YET, so its newest quarter stands in, apart from the chart above.
  const quarter = useSegmentQuarter(!loading && empty ? securityId : null);
  const source = segmentSource([
    ...sources,
    ...quarter.sources,
    ...(other.count > 0 ? other.sources : []),
    ...(tables.tables.length > 0 ? tables.sources : []),
  ]);
  // THE COMPANY'S OWN REVENUE, so the breakdown can check the split the way the chart does. This is
  // the SAME query `IncomeFlowSection` runs — identical queryKey, so React Query serves it from
  // cache and no second request is made.
  const { flowFor } = useIncomeFlow(securityId);
  const [chosen, setChosen] = useState<SegmentKind | null>(null);

  // Falls back to the first disclosed dimension rather than storing it, so a security whose
  // segments arrive after first render does not sit on a stale null.
  const kind = chosen && kinds.includes(chosen) ? chosen : (kinds[0] ?? null);
  const lines = kind ? (byKind.get(kind) ?? []) : [];
  const period = kind ? (periodByKind.get(kind) ?? null) : null;
  // THE SPLIT'S OWN YEAR'S REVENUE, never the newest: Enel's FY2024 split was checked against its
  // FY2025 revenue. Where that year's statements are not held, there is no figure to check against.
  const split = flowFor(period);
  const revenue = split.matched
    ? (split.nodes.find((n) => n.key === 'revenue')?.value ?? null)
    : null;

  return (
    <>
      <IncomeFlowSection
        securityId={securityId}
        streams={lines}
        streamsPeriod={period}
      />
      {!loading && !empty && kind ? (
        <SegmentBreakdown
          kinds={kinds}
          kind={kind}
          onKindChange={setChosen}
          lines={lines}
          currency={currency}
          periodEnding={period}
          revenue={revenue}
        />
      ) : null}
      <QuarterSection quarter={quarter} />
      <PremiumsSection securityId={securityId} />
      {/* EVERY FIGURE IS SHOWN (the user's rule, 2026-12-06), including for a filer with no split. */}
      <SegmentOtherSection securityId={securityId} />
      {/* EVERY TABLE OF THE NOTE (the user, 2026-12-07): those not read, as printed. */}
      <SegmentNoteTablesSection securityId={securityId} />
      {source ? (
        <Text variant="muted" className="mt-2 text-[11px]">
          {source}
        </Text>
      ) : null}
    </>
  );
}
