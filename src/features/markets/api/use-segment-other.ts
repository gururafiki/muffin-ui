/**
 * The figures a filing states that no split on the page shows (`market.security_segment_other`).
 *
 * One read per security, for the newest three fiscal years, from each period's newest filing: the
 * view chooses the filing, so this never ranks or sums anything. Keyed on `security_id`, as every
 * segment read is.
 */
import { useQuery } from '@tanstack/react-query';
import { z } from 'zod';

import { parseArray } from '@/lib/agent/schemas';
import { getSupabase } from '@/lib/auth/client';

import { groupOtherFigures, type OtherFigure } from '../segment-other';
import { MarketUnavailableError } from './market-client';

// `coerce` for the same reason as `use-segments.ts`: a quoted `numeric` must not drop every row.
const zOther = z.looseObject({
  axis: z.string(),
  kind: z.string().nullish(),
  member_code: z.string(),
  member_label: z.string().nullish(),
  parent_member: z.string().nullish(),
  qualifiers: z.string().nullish(),
  metric_code: z.string(),
  period_type: z.string(),
  period_ending: z.string(),
  value: z.coerce.number(),
  currency_code: z.string().nullish(),
  partition_id: z.coerce.number(),
  source_code: z.string().nullish(),
});

export function useSegmentOther(securityId: string | null | undefined) {
  const query = useQuery({
    queryKey: ['market', 'segment-other', securityId ?? null],
    queryFn: async () => {
      const supabase = getSupabase();
      if (!supabase) throw new MarketUnavailableError();
      const { data, error } = await supabase
        .schema('market')
        .from('security_segment_other')
        .select(
          'axis,kind,member_code,member_label,parent_member,qualifiers,metric_code,period_type,' +
            'period_ending,value,currency_code,partition_id,source_code',
        )
        .eq('security_id', securityId as string)
        .order('period_ending', { ascending: false });
      if (error) throw new Error(`market.security_segment_other read failed: ${error.message}`);
      return parseArray(zOther, data ?? [], 'security_segment_other');
    },
    enabled: !!securityId,
    // As `use-segments.ts`: a filing is immutable, and a re-read happens on a parser bump.
    staleTime: 24 * 60 * 60_000,
    gcTime: 7 * 24 * 60 * 60_000,
    retry: (count, error) => !(error instanceof MarketUnavailableError) && count < 1,
  });

  const figures: OtherFigure[] = (query.data ?? []).map((r) => ({
    axis: r.axis,
    kind: r.kind ?? null,
    memberCode: r.member_code,
    memberLabel: r.member_label ?? null,
    parentMember: r.parent_member ?? null,
    qualifiers: r.qualifiers ?? '',
    metric: r.metric_code,
    periodType: r.period_type,
    periodEnding: r.period_ending,
    value: r.value,
    currency: r.currency_code ?? null,
    partition: r.partition_id,
  }));

  return {
    years: groupOtherFigures(figures),
    count: figures.length,
    sources: [...new Set((query.data ?? []).map((r) => r.source_code ?? null))],
    // A DISABLED QUERY IS NOT A PENDING ONE: see `use-segments.ts`.
    loading: query.isPending && !!securityId,
  };
}
