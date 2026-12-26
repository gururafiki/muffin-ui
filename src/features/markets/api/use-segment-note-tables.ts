/**
 * The newest report's segment-note tables that were not read into figures
 * (`market.security_segment_note_table`), as the filing printed them. Keyed on `security_id`, as
 * every segment read is.
 */
import { useQuery } from '@tanstack/react-query';
import { z } from 'zod';

import { parseArray } from '@/lib/agent/schemas';
import { getSupabase } from '@/lib/auth/client';

import { prepareNoteTables } from '../segment-note-tables';
import { MarketUnavailableError } from './market-client';

const zTable = z.looseObject({
  position: z.coerce.number(),
  heading: z.string().nullish(),
  rows: z.array(z.array(z.string())),
  kind: z.string().nullish(),
  outcome: z.string(),
  filing_date: z.string().nullish(),
  source_code: z.string().nullish(),
});

export function useSegmentNoteTables(securityId: string | null | undefined) {
  const query = useQuery({
    queryKey: ['market', 'segment-note-tables', securityId ?? null],
    queryFn: async () => {
      const supabase = getSupabase();
      if (!supabase) throw new MarketUnavailableError();
      const { data, error } = await supabase
        .schema('market')
        .from('security_segment_note_table')
        .select('position,heading,rows,kind,outcome,filing_date,source_code')
        .eq('security_id', securityId as string)
        .order('position');
      if (error) throw new Error(`market.security_segment_note_table read failed: ${error.message}`);
      return parseArray(zTable, data ?? [], 'security_segment_note_table');
    },
    enabled: !!securityId,
    // As `use-segments.ts`: a filing is immutable, and a re-read happens on a parser bump.
    staleTime: 24 * 60 * 60_000,
    gcTime: 7 * 24 * 60 * 60_000,
    retry: (count, error) => !(error instanceof MarketUnavailableError) && count < 1,
  });

  const rows = query.data ?? [];
  return {
    tables: prepareNoteTables(
      rows.map((r) => ({
        position: r.position,
        heading: r.heading ?? '',
        rows: r.rows,
        kind: r.kind ?? null,
        outcome: r.outcome,
      })),
    ),
    filingDate: rows[0]?.filing_date ?? null,
    sources: [...new Set(rows.map((r) => r.source_code ?? null))],
    // A DISABLED QUERY IS NOT A PENDING ONE: see `use-segments.ts`.
    loading: query.isPending && !!securityId,
  };
}
