/**
 * A figure we do not have is left out of the income statement by year, never shown as zero.
 *
 * About 1,500 companies read "Revenue ¥0" (2026-12-27): the section read the raw statement, where a line
 * Yahoo left empty is null, and `Number(null)` is 0.
 */
import { type YearFigure, statementYears } from '../src/features/markets/statement-years';

let failures = 0;
const check = (ok: boolean, label: string, detail = '') => {
  if (!ok) failures++;
  console.log(`  ${ok ? 'PASS' : 'FAIL'}  ${label}${detail ? ` — ${detail}` : ''}`);
};
const row = (metric_code: string, as_of: string, value: number, currency_code: string | null = 'JPY'): YearFigure =>
  ({ metric_code, as_of, value, currency_code, source_code: 'yfinance' });

// Out of order on purpose, as rows of one date arrive in any order. 2024 has no gross profit. 2023 has a real
// zero, which is a figure. 2022 names its currency on its second row only. 2021 is a fifth year.
const years = statementYears([
  row('net_income', '2024-07-31', 5.5), row('revenue', '2026-07-31', 198.5), row('gross_profit', '2026-07-31', 55.7),
  row('revenue', '2024-07-31', 172.3), row('operating_income', '2026-07-31', 9), row('net_income', '2026-07-31', 5),
  row('revenue', '2023-07-31', 0), row('revenue', '2022-07-31', 140, null), row('net_income', '2022-07-31', 4),
  row('revenue', '2021-07-31', 130), row('total_assets', '2025-07-31', 80),
]);

check(years.map((y) => y.period).join(' ') === '2026-07-31 2024-07-31 2023-07-31 2022-07-31',
  'the newest four years that state one of the lines, newest first', years.map((y) => y.period).join(' '));
check(years[1]?.grossProfit === null && years[1]?.operatingIncome === null, 'a line a year does not state is null, not zero',
  JSON.stringify(years[1]));
check(years[2]?.revenue === 0, 'a stated zero stays zero', String(years[2]?.revenue));
check(years[0]?.revenue === 198.5 && years[0]?.grossProfit === 55.7 && years[0]?.operatingIncome === 9 && years[0]?.netIncome === 5,
  'each line lands in its own place', JSON.stringify(years[0]));
check(years[3]?.currency === 'JPY', 'a currency on any row of the year is the year\'s', String(years[3]?.currency));
check(statementYears([]).length === 0, 'no rows, no years');

console.log(failures ? `\n${failures} failed` : '\nall passed');
process.exit(failures ? 1 : 0);
