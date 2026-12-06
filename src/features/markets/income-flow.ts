/**
 * The income statement as a flow — the arithmetic, with no React and no network.
 *
 * SEPARATE FROM THE HOOK ON PURPOSE. A module that imports react-native cannot be loaded by `tsx`,
 * so anything worth asserting has to live outside the component — the same split `money.ts` and
 * `macro-format.ts` already use. What is asserted here is that the diagram's numbers ADD UP, which
 * is the one property a flow chart cannot fake; `scripts/income-flow-check.ts` drives it against
 * Amazon's real FY2025 figures.
 *
 * TWO NODES ARE DERIVED, AND THEY SAY SO. `cost_of_revenue` is held for only 1,559 rows across the
 * universe while `gross_profit` is held for 32,667, so cost of sales is `revenue − gross_profit`;
 * operating costs is `gross_profit − operating_income` for the same reason. Both are produced ONLY
 * when both inputs exist — a missing input means the stage is not drawn, never that it is zero.
 *
 * AND THE RESIDUAL IS KEPT. `pretax − tax − net` is 0.55bn for Amazon FY2025 and that is real:
 * non-controlling interests and equity-method results live there. A flow diagram whose outputs do
 * not sum to its input is lying about arithmetic, so the remainder becomes its own node rather than
 * being quietly dropped.
 */

/** One period's metrics, narrowed to a single `as_of`. */
export type MetricsAt = Map<string, number>;

/** The metric codes this chart draws. Anything else in the catalogue is not part of the waterfall. */
export const FLOW_METRICS = [
  'revenue',
  'gross_profit',
  'operating_income',
  'pretax_income',
  'income_tax',
  'net_income',
] as const;

export interface FlowNode {
  key: string;
  label: string;
  value: number;
  /** `revenue` for the trunk, `profit` for anything retained, `cost` for anything consumed. */
  tone: 'revenue' | 'profit' | 'cost';
  /** True where the figure is a subtraction rather than a reported line; shown as a footnote. */
  derived: boolean;
  /** Which column of the waterfall this sits in. Semantic, never computed — see `sankey.tsx`. */
  depth: number;
  /** Fractional change against the prior annual period, or null when there is no prior. */
  yoy: number | null;
}

export interface FlowLink {
  from: string;
  to: string;
  value: number;
}

export interface Flow {
  nodes: FlowNode[];
  links: FlowLink[];
}

const change = (now: number | null, prior: number | null): number | null =>
  now === null || prior === null || prior === 0 ? null : (now - prior) / Math.abs(prior);

const minus = (a: number | null, b: number | null): number | null =>
  a === null || b === null ? null : a - b;

/**
 * Build the waterfall from one period's metrics, with the prior period only for Y/Y.
 *
 * Returns an empty flow when there is no revenue: without the trunk there is nothing for the other
 * nodes to flow from, and a diagram of disconnected boxes is worse than no diagram.
 */
export function buildFlow(now: MetricsAt, prior: MetricsAt = new Map()): Flow {
  const nodes: FlowNode[] = [];
  const links: FlowLink[] = [];

  const g = (k: string): number | null => now.get(k) ?? null;
  const p = (k: string): number | null => prior.get(k) ?? null;

  // A NODE MUST BE A POSITIVE MAGNITUDE. A Sankey's ribbon width is a quantity, so a negative or
  // zero value has no width to draw — a loss-making company's operating income is handled by the
  // stage simply not being drawn, rather than by an inverted ribbon nobody can read.
  const add = (
    key: string, label: string, value: number | null,
    tone: FlowNode['tone'], depth: number, yoy: number | null, derived = false,
  ): boolean => {
    if (value === null || !Number.isFinite(value) || value <= 0) return false;
    nodes.push({ key, label, value, tone, derived, depth, yoy });
    return true;
  };

  const revenue = g('revenue');
  if (!add('revenue', 'Revenue', revenue, 'revenue', 1, change(revenue, p('revenue')))) {
    return { nodes: [], links: [] };
  }

  // Stage 1 — revenue splits into gross profit and cost of sales.
  const gross = g('gross_profit');
  const costOfSales = minus(revenue, gross);
  if (add('gross_profit', 'Gross profit', gross, 'profit', 2, change(gross, p('gross_profit')))) {
    links.push({ from: 'revenue', to: 'gross_profit', value: gross as number });
  }
  if (add('cost_of_sales', 'Cost of sales', costOfSales, 'cost', 2,
          change(costOfSales, minus(p('revenue'), p('gross_profit'))), true)) {
    links.push({ from: 'revenue', to: 'cost_of_sales', value: costOfSales as number });
  }

  // Stage 2 — gross profit splits into operating income and operating costs. Anchored on gross
  // profit, so a filer that reports no gross profit gets no stage rather than a wrong one.
  const operating = g('operating_income');
  const opCosts = minus(gross, operating);
  const hasGross = nodes.some((n) => n.key === 'gross_profit');
  if (hasGross &&
      add('operating_income', 'Operating income', operating, 'profit', 3,
          change(operating, p('operating_income')))) {
    links.push({ from: 'gross_profit', to: 'operating_income', value: operating as number });
  }
  if (hasGross &&
      add('operating_costs', 'Operating costs', opCosts, 'cost', 3,
          change(opCosts, minus(p('gross_profit'), p('operating_income'))), true)) {
    links.push({ from: 'gross_profit', to: 'operating_costs', value: opCosts as number });
  }

  // Stage 3 — operating income becomes PRETAX income, and the difference is a node of its own.
  //
  // THIS STAGE EXISTS BECAUSE THE TWO FIGURES DIFFER AND THE GAP HAS TO COME FROM SOMEWHERE. For
  // Amazon FY2025 operating income is 80.0bn and pretax is 97.3bn — 17.3bn of interest and other
  // non-operating income. Collapsing the stage and splitting pretax straight out of the
  // operating-income node makes 17.3bn appear from nowhere, and d3-sankey then quietly relabels
  // that node with the larger of its two sides: the deployed chart read "Operating income
  // $97.31B", which is a real number belonging to a different line. A Sankey is a claim that what
  // flows in equals what flows out, so an unbalanced node is not a cosmetic problem.
  if (!nodes.some((n) => n.key === 'operating_income')) return { nodes, links };
  const net = g('net_income');
  const tax = g('income_tax');
  const pretax = g('pretax_income') ?? operating;

  if (!add('pretax_income', 'Pretax income', pretax, 'profit', 4, change(pretax, p('pretax_income') ?? p('operating_income')))) {
    return { nodes, links };
  }
  const carried = Math.min(operating as number, pretax as number);
  links.push({ from: 'operating_income', to: 'pretax_income', value: carried });

  const nonOperating = (pretax as number) - (operating as number);
  if (nonOperating > 0) {
    // Income earned outside operations — interest, investments, equity-method results. A SOURCE
    // node: it enters the statement here rather than flowing from anything to its left.
    if (add('non_operating', 'Other income', nonOperating, 'profit', 3, null, true)) {
      links.push({ from: 'non_operating', to: 'pretax_income', value: nonOperating });
    }
  } else if (nonOperating < 0) {
    // Interest and other costs, consumed out of operating income before tax.
    if (add('non_operating', 'Interest & other', -nonOperating, 'cost', 4, null, true)) {
      links.push({ from: 'operating_income', to: 'non_operating', value: -nonOperating });
    }
  }

  // Stage 4 — pretax splits into what is kept, what is taxed, and the remainder.
  if (add('net_income', 'Net income', net, 'profit', 5, change(net, p('net_income')))) {
    links.push({ from: 'pretax_income', to: 'net_income', value: net as number });
  }
  if (add('income_tax', 'Income tax', tax, 'cost', 5, change(tax, p('income_tax')))) {
    links.push({ from: 'pretax_income', to: 'income_tax', value: tax as number });
  }

  // The remainder, so the stage's outputs sum to its input. Signed: a company whose minority
  // interests are a net GAIN has a negative residual, which is coloured as one. Amazon FY2025 is
  // 0.55bn of non-controlling interests and equity-method results — small, real, and a diagram
  // that dropped it would not add up.
  const residual = net === null || tax === null ? null : (pretax as number) - net - tax;
  if (residual !== null && Math.abs(residual) > 0 &&
      add('other', residual < 0 ? 'Other income, net' : 'Other', Math.abs(residual),
          residual < 0 ? 'profit' : 'cost', 5, null, true)) {
    links.push({ from: 'pretax_income', to: 'other', value: Math.abs(residual) });
  }

  return { nodes, links };
}

/**
 * Revenue streams flowing INTO the trunk — the left half, where a filer discloses segments.
 *
 * THE STREAMS ARE CHECKED AGAINST THE COMPANY'S OWN REVENUE, AND OVER- AND UNDER-COVERAGE ARE
 * DIFFERENT FACTS. A Sankey's whole claim is that what flows in equals what flows out, so a split
 * that does not match the trunk cannot simply be drawn beside it.
 *
 * - **Over the trunk is a DEFECT** — a member counted twice, or an axis carrying two overlapping
 *   splits. Measured 2026-09-02 before the serving view was fixed, Apple's streams came to 143% of
 *   its revenue and Shell's to 450%. Nothing is drawn: a diagram that visibly does not add up is
 *   worse than one section fewer.
 * - **Under the trunk is the FILER'S CHOICE** and perfectly legitimate — Novo Nordisk discloses
 *   geographies covering 37% of revenue. The remainder becomes an explicit "Not disclosed" stream,
 *   so the ribbons still sum to the trunk and the reader can see how much was left unsplit.
 *
 * The tolerance is 1%: rounding in a filing is cents on billions (Amazon reconciles to 0.00% and
 * AT&T to 0.30%), while every real defect measured here was off by tens of percent or more.
 *
 * `trunk` is the revenue this company reported. Passing 0 or null draws nothing — without a trunk
 * there is no claim to check the streams against, and an unchecked split is exactly what this
 * guard exists to prevent. Measured: deleting the explicit null check changes NOTHING today,
 * because `null * 1.01` is 0 and the over-coverage test then rejects every split on its own. It
 * stays because that is an implicit coercion holding up a correctness rule — the same falsy-NULL
 * shape that once made the currency gate decline to fire on the one security it was built for —
 * and a reader should not have to find it to know a null trunk is handled.
 */
export interface Streams {
  nodes: FlowNode[];
  links: FlowLink[];
  /**
   * What the segments are drawn against: reported `revenue`; the split's own filed total
   * (`disclosed`, stated before intersegment eliminations); or that total `net` of the negative
   * lines the filing subtracts to reach it.
   */
  basis: 'revenue' | 'disclosed' | 'net';
  /** The sum of the positive lines. */
  disclosed: number;
  /** For `net`: the negative lines, as filed, and the total they bring the split to. */
  deductions: { label: string; value: number }[];
  net: number;
  /** The filed total the split reconciled to, which a caption quotes rather than our own sum. */
  filedTotal: number | null;
}

/**
 * Whether a split's period is the flow's period: two ends within 20 days are one period (a 52/53-
 * week year ends days from its month end).
 *
 * THE STREAMS AND THE TRUNK MUST BE ONE YEAR. The breakdown serves a company's newest split and the
 * flow its newest statements, and the two lag each other: Enel's FY2024 segments were drawn into
 * its FY2025 revenue (seen rendering 2026-12-06), and the difference became an €11.50B node that
 * describes nothing. A split from another year is not drawn into the flow at all.
 */
export function samePeriod(a: string | null | undefined, b: string | null | undefined): boolean {
  if (!a || !b) return false;
  const days = Math.abs(Date.parse(a) - Date.parse(b)) / 86_400_000;
  return Number.isFinite(days) && days <= 20;
}

/**
 * Which held period to draw, and the one before it for Y/Y: the split's own year when the flow
 * holds its statements, else the newest (the user's decision, 2026-12-06). 777 pages' newest split
 * is older than their newest statements and 116 newer; drawing the split's year keeps the segment
 * column on most of them, and `matched` says whether the split may be drawn at all.
 */
export function pickPeriod(
  held: readonly string[],
  wanted: string | null | undefined,
): { period: string | undefined; prior: string | undefined; matched: boolean } {
  const desc = [...held].sort().reverse();
  const i = wanted ? desc.findIndex((p) => samePeriod(p, wanted)) : -1;
  const at = i >= 0 ? i : 0;
  return { period: desc[at], prior: desc[at + 1], matched: i >= 0 };
}

export function streamsInto(
  /** Every line of the split, negative ones included (an adjustment line can be what adds up). */
  lines: { label: string; revenue: number | null }[],
  trunk: number | null,
  /**
   * The figure the filing itself accepted this split against, from
   * `security_segment_current.reconciled_to`. Optional: without it the old rule applies.
   */
  filedTotal?: number | null,
): Streams {
  const none: Streams = {
    nodes: [], links: [], basis: 'revenue', disclosed: 0, deductions: [], net: 0, filedTotal: null,
  };
  if (trunk === null || !Number.isFinite(trunk) || trunk <= 0) return none;

  const usable = lines.filter(
    (l): l is { label: string; revenue: number } =>
      l.revenue !== null && Number.isFinite(l.revenue) && l.revenue > 0,
  );
  if (usable.length === 0) return none;

  const disclosed = usable.reduce((a, l) => a + l.revenue, 0);
  const negatives = lines.filter(
    (l): l is { label: string; revenue: number } =>
      l.revenue !== null && Number.isFinite(l.revenue) && l.revenue < 0,
  );
  const deducted = negatives.reduce((a, l) => a - l.revenue, 0);
  const filed =
    filedTotal !== null && filedTotal !== undefined && Number.isFinite(filedTotal) &&
    filedTotal > 0 ? filedTotal : null;
  const near = (v: number) => filed !== null && Math.abs(v - filed) <= filed * 0.01;

  // A SPLIT THAT ADDS UP ONLY WITH ITS NEGATIVE LINES IS DRAWN WITH THEM (the user's decision,
  // 2026-12-04). Visa states its segments before client incentives (−$18.3bn), Toyota and Petrobras
  // before intersegment eliminations: 290 served revenue splits reconcile to their filed total
  // only once the negative line is counted (measured 2026-12-06), and a Sankey cannot draw a
  // negative stream into the trunk. So the positive lines flow into their gross sum, which splits
  // into each negative line, AS FILED, and the revenue it leaves. Where that net differs from
  // reported revenue the difference is its own derived node, so every node still balances: 197 of
  // the 290 meet revenue within 1%, 28 sit above it and 35 below. `share-basis.ts` takes the same
  // net total as the breakdown's denominator, so the two sections agree.
  if (negatives.length > 0 && !near(disclosed) && near(disclosed - deducted)) {
    return { ...netOfDeductions(usable, negatives, trunk, disclosed, deducted), filedTotal: filed };
  }

  // OVER THE TRUNK: DRAW IT AGAINST ITS OWN TOTAL, BUT ONLY IF THAT TOTAL IS A FILED FIGURE.
  //
  // A split exceeding consolidated revenue is usually not a defect. Samsung's business segments
  // sum to KRW 363.72T against a reported 333.61T because the filer discloses segments BEFORE
  // intersegment eliminations — both numbers are real and they are measuring different things.
  // Drawing nothing there loses a correct disclosure; drawing it against consolidated revenue is
  // arithmetically impossible, and d3-sankey does not fail on an unbalanced node — it silently
  // relabels it to max(inflow, outflow), which is how this chart once captioned pretax income as
  // "Operating income $97.31B".
  //
  // So the trunk becomes the split's OWN total, which is self-consistent by construction, and the
  // caller marks the gap. The gate is that the sum must match what the FILING accepted it against:
  // that is what distinguishes a real gross-basis disclosure from a double count, where the sum is
  // an artifact and drawing it proportionally would present fiction. Measured 2026-09-05: of 18
  // served splits disagreeing with their target, 9 carry a target belonging to a different metric
  // entirely — so `reconciled_to` is trusted only when the members actually add up to it.
  let basis: 'revenue' | 'disclosed' = 'revenue';
  let effective = trunk;
  if (disclosed > trunk * 1.01) {
    const reconciles =
      filedTotal !== null && filedTotal !== undefined && Number.isFinite(filedTotal) &&
      filedTotal > 0 && Math.abs(disclosed - filedTotal) <= filedTotal * 0.01;
    if (!reconciles) return { ...none, disclosed };
    basis = 'disclosed';
    effective = disclosed;
  }
  const trunkValue = effective;

  const nodes: FlowNode[] = [];
  const links: FlowLink[] = [];

  // A GROSS SPLIT DOES NOT FLOW STRAIGHT INTO REVENUE — THE DIFFERENCE IS A REAL LINE.
  //
  // When the split is drawn on its own total, its members sum to MORE than the revenue node the
  // P&L waterfall reports. Linking them straight to it leaves that node receiving 363.72T while
  // labelled 333.61T — Samsung, measured — and d3-sankey does not object: it relabels an
  // unbalanced node to max(inflow, outflow), so the geometry and the caption then disagree. This
  // chart has already shipped that once, captioning pretax income as "Operating income $97.31B".
  //
  // The gap is not arbitrary. 363.72 - 333.61 = 30.11 is the intersegment elimination the filer
  // removed, so it gets a node and the arithmetic closes: the members flow into their own gross
  // total, and that splits into reported revenue and the eliminations. Every node balances, and
  // the diagram explains the discrepancy by itself rather than relying on the caption.
  const GROSS = 'stream:gross';
  const gross = basis === 'disclosed';

  // DEPTH IS THE COLUMN, AND A LINK MAY NEVER SIT INSIDE ONE.
  // `sankey-layout` pins each node's column from `depth` via `nodeAlign`, so two nodes joined by a
  // link must have different depths — d3 throws otherwise, the catch returns an empty layout, and
  // the chart silently disappears. That is exactly what the first version of this did: every new
  // node was left at depth 0 alongside the segments feeding it, and Samsung's whole diagram
  // vanished while the caption beside it still rendered.
  // `buildFlow` puts revenue at 1, so the gross total takes 0 and the segments move left to -1.
  const segDepth = gross ? -1 : 0;

  for (const [i, l] of usable.entries()) {
    const key = `stream:${i}`;
    nodes.push({
      key, label: l.label, value: l.revenue, tone: 'revenue', derived: false,
      depth: segDepth, yoy: null,
    });
    links.push({ from: key, to: gross ? GROSS : 'revenue', value: l.revenue });
  }

  if (gross) {
    nodes.push({
      key: GROSS, label: 'Disclosed segments', value: disclosed,
      tone: 'revenue', derived: false, depth: 0, yoy: null,
    });
    links.push({ from: GROSS, to: 'revenue', value: trunk });
    const eliminated = disclosed - trunk;
    if (eliminated > 0) {
      nodes.push({
        key: 'stream:eliminated', label: 'Intersegment eliminations', value: eliminated,
        // DERIVED: no filer reports this as a line here — it is the difference the reconciliation
        // implies, and the chart says so rather than presenting it as a disclosed figure.
        // Depth 1 puts it beside revenue: both are outcomes of the gross total.
        tone: 'cost', derived: true, depth: 1, yoy: null,
      });
      links.push({ from: GROSS, to: 'stream:eliminated', value: eliminated });
    }
  }

  // Under the trunk: name the gap rather than letting the ribbons quietly fall short of it.
  // Against the EFFECTIVE trunk, so a split drawn on its own total never invents a remainder —
  // by construction it fills that trunk exactly.
  const undisclosed = trunkValue - disclosed;
  if (undisclosed > trunkValue * 0.01) {
    nodes.push({
      key: 'stream:undisclosed', label: 'Not disclosed', value: undisclosed,
      tone: 'revenue', derived: true, depth: 0, yoy: null,
    });
    links.push({ from: 'stream:undisclosed', to: 'revenue', value: undisclosed });
  }

  return { nodes, links, basis, disclosed, deductions: [], net: disclosed, filedTotal: filed };
}

/**
 * The positive lines into their gross sum, which splits into each negative line and revenue.
 *
 * Columns: the segments at -1, the gross sum at 0, revenue and the deductions at 1 (both are
 * outcomes of the gross sum), as the gross-basis case lays them out. The deductions are FILED
 * lines, so they are not marked derived; only the residual between the net and reported revenue is.
 */
function netOfDeductions(
  usable: { label: string; revenue: number }[],
  negatives: { label: string; revenue: number }[],
  trunk: number,
  disclosed: number,
  deducted: number,
): Streams {
  const GROSS = 'stream:gross';
  const nodes: FlowNode[] = [];
  const links: FlowLink[] = [];
  for (const [i, l] of usable.entries()) {
    const key = `stream:${i}`;
    nodes.push({
      key, label: l.label, value: l.revenue, tone: 'revenue', derived: false, depth: -1, yoy: null,
    });
    links.push({ from: key, to: GROSS, value: l.revenue });
  }
  nodes.push({
    key: GROSS, label: 'Disclosed segments', value: disclosed,
    tone: 'revenue', derived: false, depth: 0, yoy: null,
  });
  for (const [i, l] of negatives.entries()) {
    const key = `stream:deduction:${i}`;
    nodes.push({
      key, label: l.label, value: -l.revenue, tone: 'cost', derived: false, depth: 1, yoy: null,
    });
    links.push({ from: GROSS, to: key, value: -l.revenue });
  }
  const net = disclosed - deducted;
  // EVERY NODE BALANCES, so the gap between the net and reported revenue is drawn, never absorbed
  // into a ribbon: above revenue it leaves the gross sum as a further difference, below it enters
  // revenue as the part no line discloses. A float's last bits are not a gap.
  const gap = net - trunk;
  const toRevenue = gap < 0 ? net : trunk;
  if (toRevenue > 0) links.push({ from: GROSS, to: 'revenue', value: toRevenue });
  if (gap > trunk * 1e-9) {
    nodes.push({
      key: 'stream:other', label: 'Other differences', value: gap,
      tone: 'cost', derived: true, depth: 1, yoy: null,
    });
    links.push({ from: GROSS, to: 'stream:other', value: gap });
  } else if (gap < -trunk * 1e-9) {
    nodes.push({
      key: 'stream:undisclosed', label: 'Not disclosed', value: -gap,
      tone: 'revenue', derived: true, depth: 0, yoy: null,
    });
    links.push({ from: 'stream:undisclosed', to: 'revenue', value: -gap });
  }
  return {
    nodes, links, basis: 'net', disclosed,
    deductions: negatives.map((l) => ({ label: l.label, value: -l.revenue })), net,
    filedTotal: null,
  };
}
