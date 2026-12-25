/**
 * An insurer's premiums by segment — a split of its own, never revenue.
 *
 * ITS OWN VIEW AND ITS OWN HOOK, so the two cannot be mixed by accident (the user's decision,
 * 2026-12-25). Arch, Everest and RenaissanceRe state premiums by segment and no revenue; Travelers
 * and AIG state their revenue by region and only their premiums by business.
 *
 * The lines have the shape of a revenue split's, with `premiums` set and everything else null, so
 * `SegmentBreakdown` draws them and `segmentMeasure` names them.
 */
import { useQuery } from '@tanstack/react-query';
import { z } from 'zod';

import { memberLabel } from '@/features/markets/segment-label';
import { parseArray } from '@/lib/agent/schemas';
import { getSupabase } from '@/lib/auth/client';

import { groupByDimension } from '../segment-dimensions';
import { MarketUnavailableError } from './market-client';
import type { SegmentKind, SegmentLine } from './use-segments';

const zPremium = z.looseObject({
  axis: z.string(),
  kind: z.string(),
  member_code: z.string(),
  concept_name: z.string().nullish(),
  member_label: z.string().nullish(),
  // PostgREST sends `numeric` as a JSON number; `coerce` guards a driver that quotes it.
  premiums: z.coerce.number().nullish(),
  reconciled_to: z.coerce.number().nullish(),
  currency_code: z.string().nullish(),
  period_ending: z.string().nullish(),
});

const KINDS: SegmentKind[] = ['product', 'business', 'geography'];
const isKind = (k: string): k is SegmentKind => (KINDS as string[]).includes(k);

export function usePremiums(securityId: string | null | undefined) {
  const query = useQuery({
    queryKey: ['market', 'premiums', securityId ?? null],
    queryFn: async () => {
      const supabase = getSupabase();
      if (!supabase) throw new MarketUnavailableError();
      const { data, error } = await supabase
        .schema('market')
        .from('security_segment_premiums')
        .select(
          'axis,kind,member_code,concept_name,member_label,premiums,reconciled_to,currency_code,period_ending',
        )
        .eq('security_id', securityId as string)
        .order('premiums', { ascending: false, nullsFirst: false });
      if (error) throw new Error(`market.security_segment_premiums read failed: ${error.message}`);
      return parseArray(zPremium, data ?? [], 'security_segment_premiums');
    },
    enabled: !!securityId,
    // A filing does not change; this moves when a company files its next annual report.
    staleTime: 24 * 60 * 60_000,
    gcTime: 7 * 24 * 60 * 60_000,
    retry: (count, error) => !(error instanceof MarketUnavailableError) && count < 1,
  });

  const lines: SegmentLine[] = (query.data ?? [])
    .filter((r) => isKind(r.kind))
    .map((r) => ({
      axis: r.axis,
      kind: r.kind as SegmentKind,
      memberCode: r.member_code,
      label: r.concept_name ?? r.member_label ?? memberLabel(r.member_code),
      filedTotal: r.reconciled_to ?? null,
      premiums: r.premiums ?? null,
      revenue: null,
      totalIncome: null,
      operatingIncome: null,
      capex: null,
      depreciation: null,
      assets: null,
      longLivedAssets: null,
      goodwill: null,
      marginPct: null,
      sharePct: null,
      currency: r.currency_code ?? null,
      periodEnding: r.period_ending ?? null,
      children: [],
    }));
  const grouped = groupByDimension(lines, KINDS);
  const byKind = grouped.byKind as Map<SegmentKind, SegmentLine[]>;

  return {
    kinds: KINDS.filter((k) => byKind.has(k)),
    byKind,
    periodByKind: grouped.periodByKind as Map<SegmentKind, string | null>,
    currency: lines.find((l) => l.currency)?.currency ?? null,
  };
}
