/**
 * Premiums by segment, for an insurer that states them. Nothing for anyone else.
 *
 * BELOW THE BUSINESS LINES AND APART FROM THEM: its own heading, its own tabs, its own year. It is
 * drawn by the same component, so a premium split reads the way a revenue split does, and it is
 * handed no revenue to be checked against (`segment-measure.ts`).
 */
import { useState } from 'react';

import { usePremiums } from './api/use-premiums';
import type { SegmentKind } from './api/use-segments';
import { SegmentBreakdown } from './segment-breakdown';

export function PremiumsSection({ securityId }: { securityId: string | null | undefined }) {
  const { kinds, byKind, periodByKind, currency } = usePremiums(securityId);
  const [chosen, setChosen] = useState<SegmentKind | null>(null);
  // The insurer's own segments first: products and regions are finer cuts of the same premiums.
  const first = kinds.includes('business') ? 'business' : (kinds[0] ?? null);
  const kind = chosen && kinds.includes(chosen) ? chosen : first;
  if (!kind) return null;
  return (
    <SegmentBreakdown
      title="Premiums"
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
