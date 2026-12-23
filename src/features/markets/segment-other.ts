/**
 * The figures a filing states that no split on the page shows, grouped for reading.
 *
 * PURE, AND IN ITS OWN MODULE FOR THE SAME REASON AS `segment-label.ts`: the component imports
 * react-native, which `tsx` cannot transform, so a rule left inside it could only be seen on a
 * rendered page. `scripts/segment-other-check.ts` drives this offline.
 *
 * WHY THESE ARE SHOWN AT ALL (the user's rule, 2026-12-06): every figure that may carry relevant
 * information is kept and displayed, even when it does not add up and even when the reader cannot
 * tell what it is. A rule decides the split; it never decides what a reader may see. So a major
 * customer's revenue, an intersegment column, Santander's countries beside its business lines and a
 * second split the filer also stated all land here, under the split rather than inside it.
 *
 * THEY ARE NEVER SUMMED. Each is a figure in its own right, and adding two of them is how a split
 * gets counted twice; the caption says so, and nothing here totals a group.
 */
import { memberLabel } from './segment-label';

/** One row of `market.security_segment_other`, as the hook hands it over. */
export interface OtherFigure {
  axis: string;
  kind: string | null;
  memberCode: string;
  memberLabel: string | null;
  parentMember: string | null;
  qualifiers: string;
  metric: string;
  periodType: string;
  periodEnding: string;
  value: number;
  currency: string | null;
  partition: number;
}

export interface OtherRow {
  key: string;
  label: string;
  /** What else the figure is: its other dimensions, or why it is not in the split. */
  detail: string | null;
  metric: string;
  value: number;
  currency: string | null;
}

export interface OtherGroup {
  title: string;
  rows: OtherRow[];
}

export interface OtherYear {
  /** The fiscal year's end, `YYYY-MM-DD`. */
  periodEnding: string;
  groups: OtherGroup[];
}

export const METRIC_LABEL: Record<string, string> = {
  revenue: 'Revenue',
  // A segment's revenue before intersegment sales are eliminated, which a filing
  // prints beside the external revenue the split is served from (Toyota's 計).
  revenue_including_intersegment: 'Revenue incl. intersegment sales',
  total_income: 'Total income',
  operating_income: 'Operating income',
  cost_of_revenue: 'Cost of revenue',
  // A Chinese securities firm's expenditure per business line (营业支出), kept
  // beside its split rather than served as cost of revenue.
  operating_expenses: 'Operating expenses',
  capital_expenditure: 'Capital expenditure',
  depreciation: 'Depreciation',
  total_assets: 'Assets',
  long_lived_assets: 'Long-lived assets',
  goodwill: 'Goodwill',
};
const METRIC_ORDER = Object.keys(METRIC_LABEL);

/** Namespaces whose codes are printed text, as in `segment-label.ts`. */
const PRINTED = new Set(['cninfo', 'edinet', 'esef', 'mops']);

/**
 * An XBRL dimension made legible: `srt:MajorCustomersAxis` -> "Major customers",
 * `us-gaap:StatementBusinessSegmentsAxis` -> "Business segments".
 */
export function dimensionLabel(code: string): string {
  const colon = code.indexOf(':');
  const bare = colon >= 0 ? code.slice(colon + 1) : code;
  if (colon >= 0 && PRINTED.has(code.slice(0, colon))) return bare.trim() || code;
  const words = bare
    .replace(/Axis$/, '')
    .replace(/^Statement(?=[A-Z])/, '')
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2')
    .trim()
    .split(/\s+/);
  const text = words
    .map((w, i) => (i === 0 || w === w.toUpperCase() ? w : w.toLowerCase()))
    .join(' ');
  return text || code;
}

/** `axis=member;axis=member` as a reader would say it. */
export function qualifierText(qualifiers: string): string | null {
  if (!qualifiers) return null;
  return qualifiers
    .split(';')
    .map((pair) => {
      const eq = pair.indexOf('=');
      if (eq < 0) return memberLabel(pair);
      return `${dimensionLabel(pair.slice(0, eq))}: ${memberLabel(pair.slice(eq + 1))}`;
    })
    .join(' · ');
}

function detailOf(f: OtherFigure): string | null {
  const q = qualifierText(f.qualifiers);
  if (q) return q;
  if (f.partition > 1) return 'Another split the filing also states';
  return null;
}

/**
 * Figures -> fiscal years, newest first, each grouped by dimension.
 *
 * AN INSTANT JOINS THE YEAR IT FALLS IN. Balance-sheet figures are stated at a year end and sit with
 * that year; an acquisition's goodwill is stated at the acquisition date, which belongs to the year
 * that contains it rather than a block of its own.
 */
export function groupOtherFigures(figures: OtherFigure[]): OtherYear[] {
  const yearEnds = [...new Set(figures.filter((f) => f.periodType !== 'instant').map((f) => f.periodEnding))].sort();
  const yearOf = (f: OtherFigure): string => {
    if (f.periodType !== 'instant') return f.periodEnding;
    return yearEnds.find((end) => end >= f.periodEnding) ?? f.periodEnding;
  };

  const byYear = new Map<string, Map<string, OtherFigure[]>>();
  for (const f of figures) {
    const year = yearOf(f);
    const title = dimensionLabel(f.axis);
    const groups = byYear.get(year) ?? new Map<string, OtherFigure[]>();
    groups.set(title, [...(groups.get(title) ?? []), f]);
    byYear.set(year, groups);
  }

  const rank = (metric: string) => {
    const i = METRIC_ORDER.indexOf(metric);
    return i < 0 ? METRIC_ORDER.length : i;
  };
  return [...byYear.entries()]
    .sort(([a], [b]) => (a < b ? 1 : a > b ? -1 : 0))
    .map(([periodEnding, groups]) => ({
      periodEnding,
      groups: [...groups.entries()]
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([title, rows]) => ({
          title,
          rows: [...rows]
            .sort((x, y) => rank(x.metric) - rank(y.metric) || Math.abs(y.value) - Math.abs(x.value))
            .map((f) => {
              const label = f.memberLabel ?? memberLabel(f.memberCode);
              return {
                key: `${f.axis}|${f.memberCode}|${f.parentMember ?? ''}|${f.qualifiers}|${f.metric}|${f.periodType}|${f.periodEnding}`,
                label: f.parentMember ? `${memberLabel(f.parentMember)} › ${label}` : label,
                detail: detailOf(f),
                metric: METRIC_LABEL[f.metric] ?? f.metric,
                value: f.value,
                currency: f.currency,
              };
            }),
        })),
    }));
}
