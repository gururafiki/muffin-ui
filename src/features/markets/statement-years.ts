/**
 * The income statement by year, from the figures the server has already chosen.
 *
 * It read `security_statement`'s jsonb by key, and `Number(null)` is 0: a line Yahoo sent empty was
 * shown as "¥0". About 1,500 companies read "Revenue ¥0", and a year Yahoo knew nothing about read
 * "Net income ¥0". `security_metric_series` has no row where there is no figure, and it is what the
 * statement tables further down already read, so the two cannot disagree.
 *
 * Pure, so `scripts/statement-years-check.ts` can drive it offline.
 */
export interface YearFigure {
  metric_code: string;
  as_of: string;
  value: number;
  currency_code?: string | null;
  source_code?: string | null;
}

export interface StatementPeriod {
  period: string;
  currency: string | null;
  revenue: number | null;
  netIncome: number | null;
  grossProfit: number | null;
  operatingIncome: number | null;
}

const LINES: Record<string, 'revenue' | 'netIncome' | 'grossProfit' | 'operatingIncome'> = {
  revenue: 'revenue',
  net_income: 'netIncome',
  gross_profit: 'grossProfit',
  operating_income: 'operatingIncome',
};

/** The metrics the section asks for. */
export const YEAR_LINES = Object.keys(LINES);

/** How many years it shows. */
export const YEARS = 4;

/** The newest years, newest first. A line with no figure is null, never zero, and a year with none of
 *  the four is not a year here. */
export function statementYears(rows: readonly YearFigure[], years = YEARS): StatementPeriod[] {
  const byPeriod = new Map<string, StatementPeriod>();
  for (const r of rows) {
    const line = LINES[r.metric_code];
    if (!line) continue;
    const p = byPeriod.get(r.as_of) ?? {
      period: r.as_of,
      currency: null,
      revenue: null,
      netIncome: null,
      grossProfit: null,
      operatingIncome: null,
    };
    p[line] = r.value;
    p.currency = p.currency ?? r.currency_code ?? null;
    byPeriod.set(r.as_of, p);
  }
  return [...byPeriod.values()].sort((a, b) => b.period.localeCompare(a.period)).slice(0, years);
}
