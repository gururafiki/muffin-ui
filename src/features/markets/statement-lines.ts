/**
 * How a statement's table is laid out: its lines in the order a statement has, its columns told apart.
 *
 * The lines came in whatever order the rows did, so NVIDIA's income statement began with earnings per
 * share and Costco's with net income. The columns were named by year alone, so four quarters read
 * "2026, 2026, 2026, 2025", and a company that changed its year end had two years called 2023.
 *
 * Pure, so `scripts/statement-lines-check.ts` can drive it offline.
 */
const ORDER = [
  // Income: what comes in, what it costs, what is left.
  'revenue',
  'net_interest_income',
  'noninterest_income',
  'cost_of_revenue',
  'gross_profit',
  'rd_expense',
  'sga_expense',
  'operating_income',
  'pretax_income',
  'income_tax',
  'net_income',
  'eps_basic',
  'eps_diluted',
  // Balance: what it owns, then what it owes, then what is the owners'.
  'cash_and_equivalents',
  'goodwill',
  'long_lived_assets',
  'noncurrent_assets',
  'total_assets',
  'short_term_debt',
  'long_term_debt',
  'total_debt',
  'total_liabilities',
  'total_equity',
  // Cash: added back, earned, spent, paid out.
  'depreciation',
  'stock_based_comp',
  'operating_cash_flow',
  'capital_expenditure',
  'free_cash_flow',
  'dividends_paid',
  'buyback',
];

/** In a statement's order. A line this list does not know keeps its place at the end. */
export function orderLines<T extends { code: string }>(lines: readonly T[]): T[] {
  const place = (code: string) => {
    const i = ORDER.indexOf(code);
    return i < 0 ? ORDER.length : i;
  };
  return [...lines].sort((a, b) => place(a.code) - place(b.code));
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/**
 * One label per column. A year is its year; a quarter is the month it ended; two years that end in one
 * year are told apart by their months. Read from the date's PARTS: `new Date('2026-06-30')` is UTC
 * midnight, which is the 29th west of Greenwich.
 */
export function periodLabels(periods: readonly string[], kind: string): string[] {
  const year = (iso: string) => iso.slice(0, 4);
  return periods.map((iso) => {
    const twice = periods.filter((other) => year(other) === year(iso)).length > 1;
    if (kind === 'annual' && !twice) return year(iso);
    const month = MONTHS[Number(iso.slice(5, 7)) - 1];
    return month ? `${month} ${year(iso)}` : iso;
  });
}

/**
 * The period columns of a statement, newest first: every one the read returned.
 *
 * A read that filled its limit may have stopped inside its oldest period, whose column would then
 * lack lines the company does report. So that one is left out, unless it is all there is.
 */
export function periodColumns(asOf: readonly string[], limit: number): string[] {
  const periods = [...new Set(asOf)].sort().reverse();
  return asOf.length >= limit && periods.length > 1 ? periods.slice(0, -1) : periods;
}
