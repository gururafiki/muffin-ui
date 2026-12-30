/**
 * The newest quarter's business lines of a company that has no full year of them.
 *
 * ITS OWN VIEW AND ITS OWN HOOK, as an insurer's premiums have, so a quarter can never reach what is
 * drawn against a year: the income chart, and the check of a split against the year's revenue.
 * SpaceX listed in June 2026 and files its first annual report in 2027; until then this is all there is.
 *
 * ASKED ONLY WHERE THE YEARLY SPLIT CAME BACK EMPTY: the caller passes null otherwise.
 */
import { useQuery } from '@tanstack/react-query';
import { z } from 'zod';

import { memberLabel } from '@/features/markets/segment-label';
import { parseArray } from '@/lib/agent/schemas';
import { getSupabase } from '@/lib/auth/client';

import { groupByDimension } from '../segment-dimensions';
import { MarketUnavailableError } from './market-client';
import type { SegmentKind, SegmentLine } from './use-segments';

const zQuarterLine = z.looseObject({
  axis: z.string(),
  kind: z.string(),
  member_code: z.string(),
  concept_name: z.string().nullish(),
  member_label: z.string().nullish(),
  // PostgREST sends `numeric` as a JSON number; `coerce` guards a driver that quotes it.
  revenue: z.coerce.number().nullish(),
  operating_income: z.coerce.number().nullish(),
  operating_margin_pct: z.coerce.number().nullish(),
  reconciled_to: z.coerce.number().nullish(),
  currency_code: z.string().nullish(),
  period_ending: z.string().nullish(),
  source_code: z.string().nullish(),
});

const KINDS: SegmentKind[] = ['product', 'business', 'geography'];
const isKind = (k: string): k is SegmentKind => (KINDS as string[]).includes(k);

export function useSegmentQuarter(securityId: string | null | undefined) {
  const query = useQuery({
    queryKey: ['market', 'segment-quarter', securityId ?? null],
    queryFn: async () => {
      const supabase = getSupabase();
      if (!supabase) throw new MarketUnavailableError();
      const { data, error } = await supabase
        .schema('market')
        .from('security_segment_quarter')
        .select(
          'axis,kind,member_code,concept_name,member_label,revenue,operating_income,' +
            'operating_margin_pct,reconciled_to,currency_code,period_ending,source_code',
        )
        .eq('security_id', securityId as string)
        .order('revenue', { ascending: false, nullsFirst: false });
      if (error) throw new Error(`market.security_segment_quarter read failed: ${error.message}`);
      return parseArray(zQuarterLine, data ?? [], 'security_segment_quarter');
    },
    enabled: !!securityId,
    staleTime: 24 * 60 * 60_000,
    gcTime: 7 * 24 * 60 * 60_000,
    retry: (count, error) => !(error instanceof MarketUnavailableError) && count < 1,
  });

  const rows = query.data ?? [];
  const lines: SegmentLine[] = rows
    .filter((r) => isKind(r.kind))
    .map((r) => ({
      axis: r.axis,
      kind: r.kind as SegmentKind,
      memberCode: r.member_code,
      label: r.concept_name ?? r.member_label ?? memberLabel(r.member_code),
      filedTotal: r.reconciled_to ?? null,
      revenue: r.revenue ?? null,
      totalIncome: null,
      operatingIncome: r.operating_income ?? null,
      capex: null,
      depreciation: null,
      assets: null,
      longLivedAssets: null,
      goodwill: null,
      marginPct: r.operating_margin_pct ?? null,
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
    sources: [...new Set(rows.map((r) => r.source_code ?? null))],
  };
}
