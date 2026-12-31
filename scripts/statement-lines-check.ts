/**
 * A statement's lines are in a statement's order, and no two of its columns share a name.
 */
import { orderLines, periodColumns, periodLabels } from '../src/features/markets/statement-lines';

let failures = 0;
const check = (ok: boolean, label: string, detail = '') => {
  if (!ok) failures++;
  console.log(`  ${ok ? 'PASS' : 'FAIL'}  ${label}${detail ? ` — ${detail}` : ''}`);
};
const order = (...codes: string[]) => orderLines(codes.map((code) => ({ code }))).map((l) => l.code).join(' ');

// The orders the rows of NVIDIA and Costco came in on 2026-12-27.
const nvda = order('eps_basic', 'net_income', 'income_tax', 'sga_expense', 'operating_income', 'gross_profit', 'cost_of_revenue', 'revenue');
check(nvda === 'revenue cost_of_revenue gross_profit sga_expense operating_income income_tax net_income eps_basic',
  'an income statement runs from revenue to earnings per share', nvda);
const cash = order('buyback', 'free_cash_flow', 'capital_expenditure', 'operating_cash_flow');
check(cash === 'operating_cash_flow capital_expenditure free_cash_flow buyback', 'cash earned, spent, left, paid out', cash);
const balance = order('total_equity', 'total_debt', 'total_assets', 'cash_and_equivalents');
check(balance === 'cash_and_equivalents total_assets total_debt total_equity', 'owned, then owed, then the owners\'', balance);
const unknown = order('something_new', 'revenue', 'another_new');
check(unknown === 'revenue something_new another_new', 'a line nobody listed goes last, and is not lost', unknown);

const years = periodLabels(['2026-01-25', '2025-01-26', '2024-01-28'], 'annual').join(', ');
check(years === '2026, 2025, 2024', 'a year is named by its year', years);
const changed = periodLabels(['2025-12-31', '2024-12-31', '2023-12-31', '2023-10-31'], 'annual').join(', ');
check(changed === '2025, 2024, Dec 2023, Oct 2023', 'two year ends in one year are told apart', changed);
const quarters = periodLabels(['2026-09-26', '2026-06-27', '2026-03-28', '2025-12-27'], 'quarter').join(', ');
check(quarters === 'Sep 2026, Jun 2026, Mar 2026, Dec 2025', 'a quarter is named by the month it ended', quarters);

const read = ['2024-12-31', '2025-12-31', '2025-12-31', '2010-12-31', '2023-12-31'];
const all = periodColumns(read, 1000).join(' ');
check(all === '2025-12-31 2024-12-31 2023-12-31 2010-12-31', 'every period held is a column, newest first', all);
const cut = periodColumns(read, 5).join(' ');
check(cut === '2025-12-31 2024-12-31 2023-12-31', 'the period a full read may have stopped inside is left out', cut);
const one = periodColumns(['2025-12-31', '2025-12-31'], 2).join(' ');
check(one === '2025-12-31', 'unless it is all there is', one);

console.log(failures ? `\n${failures} failed` : '\nall passed');
process.exit(failures ? 1 : 0);
