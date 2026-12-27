/**
 * A security's income statement, by fiscal year: four lines of the newest four years.
 *
 * READ FROM THE METRIC SERIES, like the statement tables further down the page. Each provider names
 * its lines in its own words, and the server resolves them once (`metric_source_field`): which name,
 * whose figure where two providers state it, and what currency it is in. A copy of that here, over
 * the raw statement, showed lines a provider left empty as zero (`statement-years.ts`).
 */
import { useQuery } from '@tanstack/react-query';
import { z } from 'zod';

import { parseArray } from '@/lib/agent/schemas';
import { getSupabase } from '@/lib/auth/client';

import { statementSource } from '../statement-source';
import { statementYears, YEAR_LINES, YEARS } from '../statement-years';
import { MarketUnavailableError } from './market-client';

const zRow = z.looseObject({
  metric_code: z.string(),
  as_of: z.string(),
  // PostgREST v14 sends `numeric` as a JSON number; coerce guards a driver that quotes it.
  value: z.coerce.number(),
  // The filing's own currency. Null where nobody knows it, and then the figure goes out unlabelled:
  // no unit is far better than the wrong one.
  currency_code: z.string().nullish(),
  source_code: z.string().nullish(),
});

export function useStatements(symbol: string | undefined) {
  const query = useQuery({
    queryKey: ['market', 'statements', symbol ?? null],
    queryFn: async () => {
      const supabase = getSupabase();
      if (!supabase) throw new MarketUnavailableError();
      const { data, error } = await supabase
        .schema('market')
        .from('security_metric_series')
        .select('metric_code,as_of,value,currency_code,source_code')
        .eq('symbol', symbol as string)
        // YEARS ONLY. The series holds quarters and trailing years too, and nothing on a row shown
        // here would tell them apart.
        .eq('period_type', 'annual')
        .in('metric_code', YEAR_LINES)
        .order('as_of', { ascending: false })
        // Enough for every line of every year shown, so the last year is never cut in half.
        .limit(YEARS * YEAR_LINES.length);
      if (error) throw new Error(`market.security_metric_series read failed: ${error.message}`);
      return parseArray(zRow, data ?? [], 'security_metric_series');
    },
    enabled: !!symbol,
    staleTime: 24 * 60 * 60_000,
    retry: (count, error) => !(error instanceof MarketUnavailableError) && count < 1,
  });

  const rows = query.data ?? [];
  const periods = statementYears(rows);
  const shown = new Set(periods.map((p) => p.period));
  const source = statementSource(rows.filter((r) => shown.has(r.as_of)).map((r) => r.source_code));

  return { periods, source, pending: query.isPending };
}
