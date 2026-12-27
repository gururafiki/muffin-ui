/**
 * One cell of the financial statements.
 *
 * EARNINGS PER SHARE KEEP THEIR CENTS. The table sent every figure in money through `formatMoney`,
 * which drops decimals below a million: UnitedHealth's 13.23 a share read "$13" and SAP's 6.05 "€6".
 *
 * Pure, so `scripts/money-check.ts` can drive it offline.
 */
import { formatMoney, formatPerShare } from './money';

export function formatStatementFigure(
  line: { code: string; unit: string | null },
  value: number,
  currency: string | null | undefined,
): string {
  if (line.unit !== 'currency') return value.toLocaleString('en-US');
  return line.code.startsWith('eps_') ? formatPerShare(value, currency) : formatMoney(value, currency);
}
