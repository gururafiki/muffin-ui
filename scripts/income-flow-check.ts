// The income-statement flow's arithmetic — offline, no credentials, no browser.
//
// WHY THIS EXISTS. A Sankey's whole claim is that the parts sum to the whole: every ribbon leaving
// a node must add up to the ribbon entering it. That is the one property the picture cannot fake
// and the one a reader will trust without checking. It is also invisible to a typecheck, and to a
// screenshot — a diagram whose stages are 3% out looks exactly like one that balances.
//
// The figures below are Amazon's real FY2025 annual metrics, read from production on 2026-09-01.
import { buildFlow, pickPeriod, samePeriod, streamsInto, type MetricsAt } from '../src/features/markets/income-flow';
import { fitName, flowSize, layoutFlow, placeLabels } from '../src/features/markets/charts/sankey-layout';

let failures = 0;
function check(label: string, ok: boolean, detail = ''): void {
  console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${label}${detail ? ` — ${detail}` : ''}`);
  if (!ok) failures += 1;
}

const bn = (n: number) => n * 1e9;

// Amazon FY2025, as stored. `cost_of_revenue` and `rd_expense` are genuinely absent for this filer,
// which is why the derived nodes exist at all.
const AMZN_2025: MetricsAt = new Map<string, number>([
  ['revenue', 716_924_000_000],
  ['gross_profit', 153_600_000_000],
  ['operating_income', 80_000_000_000],
  ['pretax_income', 97_300_000_000],
  ['income_tax', 19_100_000_000],
  ['net_income', 77_700_000_000],
]);
const AMZN_2024: MetricsAt = new Map<string, number>([
  ['revenue', 638_000_000_000],
  ['gross_profit', 132_000_000_000],
  ['operating_income', 68_600_000_000],
  ['pretax_income', 68_600_000_000],
  ['income_tax', 9_300_000_000],
  ['net_income', 59_200_000_000],
]);

const flow = buildFlow(AMZN_2025, AMZN_2024);
const node = (k: string) => flow.nodes.find((n) => n.key === k);
const out = (from: string) =>
  flow.links.filter((l) => l.from === from).reduce((a, l) => a + l.value, 0);

console.log('\nthe waterfall balances at every stage');
{
  // EVERY STAGE, not just the first. A diagram can balance at the trunk and be wrong further right,
  // which is exactly where the derived nodes are.
  const rev = node('revenue')!.value;
  check('revenue splits with nothing lost', Math.abs(out('revenue') - rev) < 1,
    `${(out('revenue') / 1e9).toFixed(1)}bn out of ${(rev / 1e9).toFixed(1)}bn`);

  const gross = node('gross_profit')!.value;
  check('gross profit splits with nothing lost', Math.abs(out('gross_profit') - gross) < 1,
    `${(out('gross_profit') / 1e9).toFixed(1)}bn out of ${(gross / 1e9).toFixed(1)}bn`);

  // THE TAX SPLIT COMES OUT OF PRETAX, AND PRETAX IS ITS OWN NODE. This assertion used to read
  // `out('operating_income') === pretax` — the unbalanced graph, written down as a requirement. It
  // passed while the deployed chart showed Amazon's operating income as $97.31B.
  const pretax = AMZN_2025.get('pretax_income')!;
  check('the tax stage splits its pretax input', Math.abs(out('pretax_income') - pretax) < 1,
    `${(out('pretax_income') / 1e9).toFixed(1)}bn out of ${(pretax / 1e9).toFixed(1)}bn pretax`);
  check('...and operating income emits only what it received',
    Math.abs(out('operating_income') - node('operating_income')!.value) < 1,
    `${(out('operating_income') / 1e9).toFixed(1)}bn out of 80.0bn`);
}

console.log('\nthe derived nodes are computed, and marked');
{
  check('cost of sales is revenue minus gross profit',
    node('cost_of_sales')?.value === 716_924_000_000 - 153_600_000_000,
    `${((node('cost_of_sales')?.value ?? 0) / 1e9).toFixed(1)}bn`);
  check('operating costs is gross profit minus operating income',
    node('operating_costs')?.value === 153_600_000_000 - 80_000_000_000,
    `${((node('operating_costs')?.value ?? 0) / 1e9).toFixed(1)}bn`);
  check('both are flagged derived, so the chart can footnote them',
    node('cost_of_sales')?.derived === true && node('operating_costs')?.derived === true);
  check('a REPORTED node is not flagged derived',
    node('revenue')?.derived === false && node('net_income')?.derived === false);
}

console.log('\nthe residual is kept, not swallowed');
{
  // 97.3 − 19.1 − 77.7 = 0.5bn. Real: non-controlling interests and equity-method results.
  const other = node('other');
  check('a non-zero remainder becomes its own node', other !== undefined,
    other ? `${(other.value / 1e9).toFixed(2)}bn` : 'MISSING — the stage would not sum');
  check('and it is marked derived', other?.derived === true);

  // A company where the identity holds exactly must NOT gain an empty node.
  const exact = buildFlow(new Map([
    ['revenue', 100], ['gross_profit', 60], ['operating_income', 40],
    ['pretax_income', 40], ['income_tax', 10], ['net_income', 30],
  ]));
  check('an exact identity produces NO residual node',
    exact.nodes.every((n) => n.key !== 'other'));
}

console.log('\na stage is skipped, never guessed');
{
  const noGross = buildFlow(new Map([['revenue', 100], ['net_income', 20]]));
  check('no gross profit means no stage-1 split',
    noGross.nodes.every((n) => n.key !== 'cost_of_sales' && n.key !== 'gross_profit'),
    'a missing input must not become a zero');
  check('but the trunk still stands', noGross.nodes.some((n) => n.key === 'revenue'));

  check('no revenue means no diagram at all',
    buildFlow(new Map([['net_income', 20]])).nodes.length === 0,
    'disconnected boxes are worse than nothing');

  // A LOSS-MAKING COMPANY. Operating income is negative, so its stage cannot be drawn as a ribbon
  // — a Sankey's width is a magnitude. It must be omitted rather than drawn inverted or as zero.
  const loss = buildFlow(new Map([
    ['revenue', 100], ['gross_profit', 20], ['operating_income', -15], ['net_income', -20],
  ]));
  check('a negative operating income is omitted, not drawn',
    loss.nodes.every((n) => n.key !== 'operating_income'));
  check('and its stage-3 children go with it',
    loss.nodes.every((n) => n.key !== 'net_income' && n.key !== 'income_tax'),
    'nothing may flow from a node that was never drawn');
}

console.log('\nyear-on-year');
{
  check('revenue Y/Y is computed against the prior period',
    Math.abs((node('revenue')?.yoy ?? 0) - (716_924 - 638_000) / 638_000) < 1e-9,
    `${(((node('revenue')?.yoy ?? 0) * 100)).toFixed(1)}%`);
  check('a derived node gets a derived Y/Y',
    Math.abs((node('cost_of_sales')?.yoy ?? 0) -
      ((716_924 - 153_600) - (638_000 - 132_000)) / (638_000 - 132_000)) < 1e-9);
  check('with no prior period, Y/Y is null rather than zero',
    buildFlow(AMZN_2025).nodes.every((n) => n.yoy === null),
    'zero would read as "flat", which is a different claim from "unknown"');
}

console.log('\nevery node balances — what flows in equals what flows out');
{
  // THE ASSERTION THAT WAS MISSING, AND THE BUG IT WOULD HAVE CAUGHT. The tax stage used to be
  // anchored on pretax income while its links left the OPERATING-INCOME node, so 17.3bn of
  // Amazon's non-operating income entered the diagram from nowhere. d3-sankey resolves an
  // unbalanced node by relabelling it with the larger side, and the deployed chart read
  // "Operating income $97.31B" — Amazon's PRETAX figure, on the operating-income block.
  //
  // The old check asserted the stage summed to `pretax`, which is the number the bug used. It
  // passed. Assert against the NODE instead: for every node with both an inflow and an outflow,
  // the two sides must agree, and no node may emit more than it received.
  const inflow = (k: string) => flow.links.filter((l) => l.to === k).reduce((a, l) => a + l.value, 0);
  const outflow = (k: string) => flow.links.filter((l) => l.from === k).reduce((a, l) => a + l.value, 0);
  const cent = 1e7; // a hundredth of a billion — filings round, this chart must not drift further

  for (const n of flow.nodes) {
    const i = inflow(n.key), o = outflow(n.key);
    if (i > 0 && o > 0) {
      check(`${n.label} passes through what it receives`, Math.abs(i - o) < cent,
        `in ${(i / 1e9).toFixed(2)}bn, out ${(o / 1e9).toFixed(2)}bn`);
    }
    if (i > 0) {
      check(`${n.label} is the figure the filing reports`, Math.abs(i - n.value) < cent,
        `node ${(n.value / 1e9).toFixed(2)}bn vs ${(i / 1e9).toFixed(2)}bn flowing in`);
    }
  }

  // The specific regression, named so it is recognisable.
  const op = node('operating_income');
  check('operating income is operating income, not pretax',
    op !== undefined && Math.abs(op.value - 80_000_000_000) < cent,
    `${((op?.value ?? 0) / 1e9).toFixed(2)}bn (97.31bn was the bug)`);
  check('the gap to pretax is a node of its own, not a ribbon from nowhere',
    Math.abs((node('non_operating')?.value ?? 0) - 17_300_000_000) < cent,
    `${((node('non_operating')?.value ?? 0) / 1e9).toFixed(2)}bn of non-operating income`);
  check('an interest COST flows out of operating income instead',
    (() => {
      const f = buildFlow(new Map([...AMZN_2025, ['pretax_income', 70_000_000_000],
        ['net_income', 55_000_000_000], ['income_tax', 15_000_000_000]]));
      const n = f.nodes.find((x) => x.key === 'non_operating');
      return n?.tone === 'cost' && Math.abs(n.value - 10_000_000_000) < cent &&
        f.links.some((l) => l.from === 'operating_income' && l.to === 'non_operating');
    })());
}

console.log('\nno label prints over another');
{
  // Apple's FY2026, whose gross, operating and pre-tax profits are blocks much alike side by side: at
  // a phone's width their three labels were printed on top of one another.
  const apple = buildFlow(new Map([
    ['revenue', 478_830_000_000], ['gross_profit', 233_600_000_000], ['operating_income', 158_060_000_000],
    ['pretax_income', 159_240_000_000], ['income_tax', 27_060_000_000], ['net_income', 132_180_000_000],
  ]));
  const money = (v: number) => `$${(v / 1e9).toFixed(2)}B`;
  for (const [name, flowOf] of [['Apple', apple], ['Amazon', flow]] as const) {
    for (const available of [326, 480, 702, 900]) {
      const size = flowSize(flowOf.nodes, available);
      const width = size.width - size.left - size.right;
      const laid = layoutFlow(flowOf.nodes, flowOf.links, { width, height: 260, nodeWidth: 11 });
      check(`${name} on ${available}px fills the card or scrolls`, size.width >= available, `${size.width}px drawn`);
      const labels = placeLabels(laid.nodes, (n) => ({ name: n.label, value: money(n.value) }));
      const boxes = [...labels.entries()];
      const over = boxes.flatMap(([a, p], i) =>
        boxes.slice(i + 1).filter(([, q]) =>
          p.box.x0 < q.box.x1 && q.box.x0 < p.box.x1 && p.box.y0 < q.box.y1 && q.box.y0 < p.box.y1,
        ).map(([b]) => `${a}/${b}`));
      check(`${name} on ${available}px`, over.length === 0, over.join(' ') || `${labels.size} of ${laid.nodes.length} labelled`);
      const missing = ['net_income', 'operating_income', 'gross_profit'].filter((k) => !labels.has(k));
      check(`${name} on ${available}px still names its profits`, missing.length === 0, missing.join(' '));
      // The next column's blocks stand clear of a name between them.
      const crossed = laid.nodes.flatMap((n) => {
        const at = labels.get(n.key);
        return at === undefined || n.column === 0 ? [] : laid.nodes
          .filter((m) => m.column === n.column + 1 && at.box.x1 > m.x0 + 5 && at.box.y0 < m.y1 && at.box.y1 > m.y0)
          .map((m) => `${n.key} by ${m.key}`);
      });
      check(`${name} on ${available}px has no name cut by a block`, crossed.length === 0, crossed.join(' '));
      const outside = laid.nodes.filter((n) => {
        const at = labels.get(n.key);
        return at !== undefined && (at.y < n.y0 || at.y > n.y1);
      });
      check(`${name} on ${available}px keeps every label beside its own block`, outside.length === 0,
        outside.map((n) => n.key).join(' '));
    }
  }
}

console.log('\na company-written name is cut to the room beside its block');
{
  check('a long one gets an ellipsis', fitName('Wearables, Home and Accessories', 132).endsWith('…'),
    fitName('Wearables, Home and Accessories', 132));
  check('a short one is whole', fitName('Smartphones', 132) === 'Smartphones');
}

console.log('\nthe revenue streams join the trunk');
{
  // Amazon's FY2025 product split, which reconciles to the same 716,924,000,000.
  const AMZN_REVENUE = 716_924_000_000;
  const streams = streamsInto([
    { label: 'Online stores', revenue: bn(269.287) },
    { label: 'Third-party seller services', revenue: bn(172.162) },
    { label: 'AWS', revenue: bn(128.725) },
    { label: 'Advertising', revenue: bn(68.635) },
    { label: 'Subscription services', revenue: bn(49.619) },
    { label: 'Physical stores', revenue: bn(22.561) },
    { label: 'Other', revenue: bn(5.935) },
  ], AMZN_REVENUE);
  const into = streams.links.reduce((a, l) => a + l.value, 0);
  check('every stream flows into the revenue trunk',
    streams.links.every((l) => l.to === 'revenue'));
  check('and they sum to the filed total',
    Math.abs(into - 716_924_000_000) < 1e6,
    `${(into / 1e9).toFixed(3)}bn vs 716.924bn filed`);
  check('a line with no revenue is dropped rather than drawn at zero',
    streamsInto([{ label: 'x', revenue: null }, { label: 'y', revenue: 0 }], AMZN_REVENUE).nodes.length === 0);

  // ── the streams must agree with the trunk ────────────────────────────────────────────────────
  // Measured on the deployed views before they were fixed: Apple's product split summed to 143% of
  // its own revenue and Shell's to 450%, because the serving view unioned every period. The view is
  // fixed, and 32 splits still carry a wrong reconciliation target from the parser (GE Vernova's
  // three real segments sum to 30.1bn against a recorded target of 487m), so the chart checks for
  // itself rather than trusting the pipeline.
  const twice = [
    { label: 'A', revenue: bn(400) }, { label: 'B', revenue: bn(300) },
    { label: 'A again', revenue: bn(400) }, { label: 'B again', revenue: bn(300) },
  ];
  check('a split exceeding the company\'s own revenue is not drawn at all',
    streamsInto(twice, bn(700)).nodes.length === 0,
    `${(twice.reduce((a, l) => a + (l.revenue ?? 0), 0) / 1e9).toFixed(0)}bn against a 700bn trunk`);
  check('...not even when a filed total is supplied that it does NOT add up to',
    streamsInto(twice, bn(700), bn(700)).nodes.length === 0,
    'the sum is 1,400bn — a target it misses is not a licence to draw it');

  // ── A SPLIT MAY EXCEED REVENUE AND STILL BE REAL ────────────────────────────────────────────
  //
  // Samsung's business segments sum to KRW 363.72T against a reported 333.61T, because the filer
  // discloses them BEFORE intersegment eliminations. Both numbers are the company's own. Refusing
  // to draw that loses a correct disclosure; drawing it against reported revenue is arithmetically
  // impossible, and d3-sankey silently relabels an unbalanced node rather than failing — which is
  // how this chart once captioned pretax income as "Operating income $97.31B".
  //
  // THE FIXTURE MAKES THE TWO CANDIDATE RULES DISAGREE. Both splits below exceed the trunk by the
  // same 9%; only one adds up to what the filing accepted it against. A rule that keyed on "does
  // it exceed revenue" alone would treat them identically, and a rule that trusted `reconciled_to`
  // without checking the arithmetic would draw both — including the double count, proportionally.
  const gross = [
    { label: 'DX', revenue: bn(187.97) }, { label: 'DS', revenue: bn(130.13) },
    { label: 'SDC', revenue: bn(29.84) }, { label: 'Harman', revenue: bn(15.78) },
  ];
  const grossSum = gross.reduce((a, l) => a + l.revenue, 0);
  const drawn = streamsInto(gross, bn(333.61), grossSum);
  check('a split that adds up to its own filed total is drawn against THAT total',
    drawn.basis === 'disclosed' && drawn.nodes.filter((n) => /^stream:\d+$/.test(n.key)).length === 4,
    `${drawn.basis}, ${drawn.nodes.length} nodes`);
  check('...with no invented remainder, because it fills its own trunk exactly',
    drawn.nodes.every((n) => n.key !== 'stream:undisclosed'));
  check('...and the members flow into their own gross total, not into reported revenue',
    Math.abs(drawn.links.filter((l) => l.to === 'stream:gross')
      .reduce((a, l) => a + l.value, 0) - grossSum) < 1
    && Math.abs(drawn.disclosed - grossSum) < 1);
  // The SAME numbers with a filed total that does not match: an artifact, and it must not be drawn.
  check('an equally over-revenue split that reconciles to NOTHING is still refused',
    streamsInto(gross, bn(333.61), bn(500)).nodes.length === 0,
    'same members, same 9% excess — only the arithmetic differs');
  check('a missing filed total is refusal, not a free pass',
    streamsInto(gross, bn(333.61)).nodes.length === 0 &&
    streamsInto(gross, bn(333.61), null).nodes.length === 0);
  check('a split UNDER revenue is unaffected by the filed total',
    streamsInto([{ label: 'Europe', revenue: bn(37) }], bn(100), bn(37)).basis === 'revenue');

  // ── EVERY NODE BALANCES, WHICH IS THE GENERAL FORM OF THE LESSON ────────────────────────────
  //
  // The assertions above check `streamsInto` in isolation, and that is exactly how the first
  // version of this feature shipped broken: the streams were correct, and they were linked
  // straight into the `revenue` node, which the P&L waterfall values at the REPORTED figure. Four
  // ribbons totalling 363.72T entered a block labelled 333.61T — a 30.11T imbalance — and it was
  // found by LOOKING at the rendered page, not here.
  //
  // d3-sankey does not object to that: it relabels an unbalanced node to max(inflow, outflow), so
  // the geometry silently disagrees with the caption. This chart has shipped that failure once
  // before, captioning pretax income as "Operating income $97.31B".
  //
  // So the check is no longer about streams: for EVERY node that both receives and emits, inflow
  // must equal outflow. That is the property, it holds for the whole diagram, and it does not need
  // to know which feature introduced the node.
  {
    const flow = buildFlow(AMZN_2025, AMZN_2024);
    // THE TRUNK MUST BE THE FLOW'S OWN REVENUE, not another company's. The first version of this
    // fed Samsung's trillions into Amazon's waterfall and the check fired on the mismatch — which
    // is the check working, and a reminder that a balance assertion is only meaningful when both
    // halves describe one company.
    const rev = flow.nodes.find((n) => n.key === 'revenue')?.value ?? 0;
    const segs = [
      { label: 'A', revenue: rev * 0.60 }, { label: 'B', revenue: rev * 0.30 },
      { label: 'C', revenue: rev * 0.19 },
    ];
    const segSum = segs.reduce((a, l) => a + l.revenue, 0);   // 109% of revenue
    const joined = streamsInto(segs, rev, segSum);
    const nodes = [...joined.nodes, ...flow.nodes];
    const links = [...joined.links, ...flow.links];
    const inflow = new Map<string, number>();
    const outflow = new Map<string, number>();
    for (const l of links) {
      inflow.set(l.to, (inflow.get(l.to) ?? 0) + l.value);
      outflow.set(l.from, (outflow.get(l.from) ?? 0) + l.value);
    }
    const unbalanced: string[] = [];
    for (const n of nodes) {
      const i = inflow.get(n.key);
      const o = outflow.get(n.key);
      if (i === undefined || o === undefined) continue;   // a source or a leaf balances trivially
      if (Math.abs(i - o) > Math.max(1, i * 0.001)) {
        unbalanced.push(`${n.key} in=${(i / 1e12).toFixed(2)}T out=${(o / 1e12).toFixed(2)}T`);
      }
    }
    check('every node that receives AND emits is balanced, segments included',
      unbalanced.length === 0, unbalanced.join('; ') || `${nodes.length} nodes checked`);

    // And the gap is named rather than absorbed: the difference between the gross split and
    // reported revenue is the elimination, and it exists as its own node.
    const elim = joined.nodes.find((n) => n.key === 'stream:eliminated');
    check('the gross-to-reported gap is an explicit node, not a silent relabel',
      elim !== undefined && Math.abs(elim.value - (segSum - rev)) < 1,
      elim ? `${(elim.value / 1e9).toFixed(1)}bn` : 'absent');
    check('...and it is marked derived, because no filer reported it as a line here',
      elim?.derived === true);
  }
  check('...and 1% of rounding is tolerated, not rejected',
    streamsInto([{ label: 'A', revenue: bn(703) }], bn(700)).nodes.length === 1);

  // Under-coverage is the filer's choice, not a defect — Novo Nordisk discloses geographies
  // covering 37% of revenue. The gap is NAMED so the ribbons still sum to the trunk.
  const partial = streamsInto([{ label: 'Europe', revenue: bn(37) }], bn(100));
  check('a partial split gains an explicit undisclosed remainder',
    partial.nodes.length === 2 && partial.nodes[1].key === 'stream:undisclosed');
  check('...whose value closes the gap exactly',
    Math.abs((partial.nodes[1]?.value ?? 0) - bn(63)) < 1);
  check('...and is marked derived, since no filer reported it',
    partial.nodes[1]?.derived === true);
  check('...so the streams sum to the trunk',
    Math.abs(partial.links.reduce((a, l) => a + l.value, 0) - bn(100)) < 1);
  check('a gap under 1% is not given a node of its own',
    streamsInto([{ label: 'A', revenue: bn(99.5) }], bn(100)).nodes.length === 1);
  check('no trunk means no streams — an unchecked split is what this guard prevents',
    streamsInto([{ label: 'A', revenue: bn(10) }], null).nodes.length === 0 &&
    streamsInto([{ label: 'A', revenue: bn(10) }], 0).nodes.length === 0);
}

console.log('\na split that adds up only with its negative lines (the user, 2026-12-04)');
{
  // Every node that both receives and emits must balance, and the layout must place them.
  const balanced = (nodes: { key: string }[], links: { from: string; to: string; value: number }[]) => {
    const inflow = new Map<string, number>();
    const outflow = new Map<string, number>();
    for (const l of links) {
      inflow.set(l.to, (inflow.get(l.to) ?? 0) + l.value);
      outflow.set(l.from, (outflow.get(l.from) ?? 0) + l.value);
    }
    return nodes
      .filter((n) => inflow.has(n.key) && outflow.has(n.key))
      .filter((n) => Math.abs((inflow.get(n.key) ?? 0) - (outflow.get(n.key) ?? 0)) > 1)
      .map((n) => `${n.key} in=${inflow.get(n.key)} out=${outflow.get(n.key)}`);
  };
  const flowAt = (rev: number) => buildFlow(new Map<string, number>([
    ['revenue', rev], ['gross_profit', rev * 0.8], ['operating_income', rev * 0.6],
    ['pretax_income', rev * 0.6], ['income_tax', rev * 0.1], ['net_income', rev * 0.5],
  ]));

  // VISA FY2026 as served: $64.22B of revenue lines, client incentives −$18.317B, net $45.903B,
  // which is reported revenue.
  const visa = [
    { label: 'Data processing', revenue: bn(23.374) }, { label: 'Service', revenue: bn(19.918) },
    { label: 'International transaction', revenue: bn(15.251) }, { label: 'Other', revenue: bn(5.677) },
    { label: 'Client incentives', revenue: bn(-18.317) },
  ];
  const vflow = flowAt(bn(45.903));
  const v = streamsInto(visa, bn(45.903), bn(45.903));
  check('Visa is drawn net of its client incentives', v.basis === 'net', `basis=${v.basis}`);
  const incentive = v.nodes.find((n) => n.label === 'Client incentives');
  check('...the deduction is its own node, at the filed value, and not marked derived',
    incentive !== undefined && Math.abs(incentive.value - bn(18.317)) < 1 && !incentive.derived);
  check('...nothing derived is added where the net meets revenue',
    !v.nodes.some((n) => n.derived), v.nodes.filter((n) => n.derived).map((n) => n.label).join());
  const vUnbalanced = balanced([...v.nodes, ...vflow.nodes], [...v.links, ...vflow.links]);
  check('...and every node balances', vUnbalanced.length === 0, vUnbalanced.join('; '));
  const vLaid = layoutFlow([...v.nodes, ...vflow.nodes], [...v.links, ...vflow.links], { width: 800, height: 300 });
  check('...and it lays out rather than vanishing', vLaid.nodes.length === v.nodes.length + vflow.nodes.length,
    `${vLaid.nodes.length} nodes`);
  const vValue = new Map([...v.nodes, ...vflow.nodes].map((n) => [n.key, n.value]));
  check('...reporting every node at its filed figure, never d3\'s max(inflow, outflow)',
    vLaid.nodes.every((n) => Math.abs(n.value - (vValue.get(n.key) ?? -1)) < 1));
  check('without its negative line it is still refused, as before',
    streamsInto(visa.filter((l) => l.revenue > 0), bn(45.903), bn(45.903)).nodes.length === 0);

  // ENEL 2024: lines €103.54B, eliminations −€24.59B, net €78.95B against reported €70.65B. The
  // gap above revenue is a derived node, so the gross sum still balances.
  const enel = [
    { label: 'Generation', revenue: bn(60) }, { label: 'Networks', revenue: bn(43.54) },
    { label: 'Eliminations', revenue: bn(-24.59) },
  ];
  const eflow = flowAt(bn(70.65));
  const e = streamsInto(enel, bn(70.65), bn(78.95));
  const other = e.nodes.find((n) => n.key === 'stream:other');
  check('a net above revenue names the difference as a derived node',
    e.basis === 'net' && other !== undefined && other.derived &&
    Math.abs(other.value - bn(78.95 - 70.65)) < 1e3,
    other ? `${(other.value / 1e9).toFixed(2)}bn` : 'absent');
  const eUnbalanced = balanced([...e.nodes, ...eflow.nodes], [...e.links, ...eflow.links]);
  check('...and every node balances', eUnbalanced.length === 0, eUnbalanced.join('; '));

  // FUYAO 2025: lines ¥53.10B, eliminations −¥8.01B, net ¥45.09B against reported ¥45.79B. The
  // part of revenue no line covers enters revenue as "Not disclosed".
  const fuyao = [
    { label: 'Automotive glass', revenue: bn(45) }, { label: 'Float glass', revenue: bn(8.1) },
    { label: 'Eliminations', revenue: bn(-8.01) },
  ];
  const fflow = flowAt(bn(45.79));
  const f = streamsInto(fuyao, bn(45.79), bn(45.09));
  const gap = f.nodes.find((n) => n.key === 'stream:undisclosed');
  check('a net below revenue names the remainder as not disclosed',
    f.basis === 'net' && gap !== undefined && Math.abs(gap.value - bn(0.7)) < 1e3,
    gap ? `${(gap.value / 1e9).toFixed(2)}bn` : 'absent');
  const fUnbalanced = balanced([...f.nodes, ...fflow.nodes], [...f.links, ...fflow.links]);
  check('...and every node balances', fUnbalanced.length === 0, fUnbalanced.join('; '));

  // A NEGATIVE LINE NEXT TO POSITIVE LINES THAT ALREADY RECONCILE IS NOT A DEDUCTION OF THIS SPLIT:
  // Samsung-shaped, the positive lines are the filed total and the old gross rule applies. The
  // small line keeps the net within 1% too, so the two rules disagree only on which comes first.
  const g = streamsInto(
    [{ label: 'A', revenue: bn(60) }, { label: 'B', revenue: bn(49) }, { label: 'C', revenue: bn(-0.5) }],
    bn(100), bn(109));
  check('positive lines that reconcile keep the gross rule', g.basis === 'disclosed', `basis=${g.basis}`);
}

console.log('\nthe streams are the flow\'s year');
{
  // Enel's FY2024 segments were drawn into its FY2025 revenue (seen 2026-12-06): a split from
  // another year describes a different statement, so it is not drawn into this one.
  check('one year is one period', samePeriod('2025-12-31', '2025-12-31'));
  check('a 52/53-week year end a few days off is the same period', samePeriod('2025-09-27', '2025-09-30'));
  check('last year\'s split is not this year\'s', !samePeriod('2024-12-31', '2025-12-31'));
  check('an unknown period is never a match', !samePeriod(null, '2025-12-31') && !samePeriod('2025-12-31', undefined));

  // The user's decision, 2026-12-06: draw the split's own year where its statements are held.
  const held = ['2023-12-31', '2025-12-31', '2024-12-31'];
  const older = pickPeriod(held, '2024-12-31');
  check('an older split draws its own year, with the year before it for Y/Y',
    older.period === '2024-12-31' && older.prior === '2023-12-31' && older.matched,
    JSON.stringify(older));
  const newer = pickPeriod(held, '2026-12-31');
  check('a split newer than every statement draws the newest year, unmatched',
    newer.period === '2025-12-31' && !newer.matched, JSON.stringify(newer));
  const none = pickPeriod(held, null);
  check('no split draws the newest year', none.period === '2025-12-31' && none.prior === '2024-12-31' && !none.matched);
}

console.log('\nthe geometry is drawable');
{
  // THE SPARSE-COLUMN CASE IS THE COMMON ONE. A company with no disclosed segments has no column 0,
  // and d3-sankey indexes its `columns` array by layer — a hole makes `computeNodeBreadths` read
  // `.length` of undefined and THROW. 8,949 of the 9,015 securities this chart can draw take that
  // path, so this is the majority, not an edge case.
  const waterfallOnly = buildFlow(AMZN_2025);
  check('a waterfall with no segments starts at column 0',
    Math.min(...waterfallOnly.nodes.map((n) => n.depth)) === 1);
  const laid = layoutFlow(waterfallOnly.nodes, waterfallOnly.links, { width: 600, height: 320 });
  check('...and lays out without throwing', laid.nodes.length > 0, `${laid.nodes.length} nodes`);
  check('...filling the full width from x=0',
    Math.min(...laid.nodes.map((n) => n.x0)) === 0 &&
    Math.abs(Math.max(...laid.nodes.map((n) => n.x1)) - 600) < 0.5);

  // The semantic order survives layout: a node's column never contradicts the P&L's order.
  const col = new Map(laid.nodes.map((n) => [n.key, n.column]));
  check('revenue is left of gross profit, which is left of net income',
    (col.get('revenue') ?? 9) < (col.get('gross_profit') ?? -1) &&
    (col.get('gross_profit') ?? 9) < (col.get('net_income') ?? -1));
  // WHAT `nodeAlign` BUYS. d3's default (justify) pushes a node with no outgoing links to the LAST
  // column, so cost of sales — a dead end — would be drawn beside net income as though it were an
  // outcome of the business rather than the first thing subtracted from revenue.
  check('a dead-end cost sits with its siblings, not pushed to the last column',
    col.get('cost_of_sales') === col.get('gross_profit'),
    `cost_of_sales col ${col.get('cost_of_sales')}, gross_profit col ${col.get('gross_profit')}`);
  // d3 OVERWRITES `node.value` with max(inflow, outflow). The graph balances, so the two agree
  // today — this asserts the layout reports the FILED figure rather than whatever the engine
  // computed, because that substitution is invisible until a stage stops balancing.
  const flowValue = new Map(waterfallOnly.nodes.map((n) => [n.key, n.value]));
  check('the layout reports the filed figure, never the engine\'s',
    laid.nodes.every((n) => Math.abs(n.value - (flowValue.get(n.key) ?? -1)) < 1),
    laid.nodes.map((n) => `${n.key}=${(n.value / 1e9).toFixed(1)}`).slice(0, 3).join(' '));
  check('every ribbon has a path and a positive width',
    laid.links.length > 0 && laid.links.every((l) => l.path.startsWith('M') && l.width > 0));

  // With segments the streams occupy a real column 0 and nothing shifts.
  const streams = streamsInto([
    { label: 'AWS', revenue: bn(128.725) },
    { label: 'Online stores', revenue: bn(269.287) },
    { label: 'Other', revenue: bn(318.912) },
  ], 716_924_000_000);
  const withStreams = layoutFlow(
    [...streams.nodes, ...waterfallOnly.nodes], [...streams.links, ...waterfallOnly.links],
    { width: 600, height: 320 });
  // A GROSS-BASIS SPLIT MUST STILL LAY OUT — the balance fix nearly cost the whole chart.
  // `sankey-layout` pins a node's column from `depth`, so two nodes joined by a link must differ.
  // The first version left the gross total and the eliminations at depth 0 beside the segments
  // feeding them; d3 threw, the catch returned an empty layout, and Samsung's diagram vanished
  // while the caption beside it still rendered. Checking `streamsInto` alone could never see that
  // — the node set was correct, and only the LAYOUT rejected it.
  {
    const rev = flow.nodes.find((n) => n.key === 'revenue')?.value ?? 0;
    const segs = [{ label: 'A', revenue: rev * 0.6 }, { label: 'B', revenue: rev * 0.49 }];
    const sum = segs.reduce((a, l) => a + l.revenue, 0);
    const g = streamsInto(segs, rev, sum);
    const laid = layoutFlow([...g.nodes, ...flow.nodes], [...g.links, ...flow.links], { width: 800, height: 300 });
    check('a gross-basis split lays out rather than vanishing',
      g.basis === 'disclosed' && laid.nodes.length > flow.nodes.length,
      `${laid.nodes.length} nodes, ${laid.columns} columns`);
    check('...and every node it adds sits in its own column, never beside what feeds it',
      g.links.every((l) => {
        const from = g.nodes.find((n) => n.key === l.from);
        const to = [...g.nodes, ...flow.nodes].find((n) => n.key === l.to);
        return !from || !to || from.depth !== to.depth;
      }));
  }

  check('adding segments adds exactly one column',
    withStreams.columns === laid.columns + 1, `${withStreams.columns} vs ${laid.columns}`);
  check('and the streams sit in it, left of revenue',
    withStreams.nodes.filter((n) => n.key.startsWith('stream:')).every((n) => n.column === 0));

  // A link whose endpoint was never drawn makes d3 throw `missing: <id>`.
  check('a link to a node that was not drawn is dropped, not thrown on',
    layoutFlow(waterfallOnly.nodes,
      [...waterfallOnly.links, { from: 'revenue', to: 'nonexistent', value: bn(1) }],
      { width: 600, height: 320 }).nodes.length > 0);
  check('a flow with no ribbons lays out as nothing',
    layoutFlow(waterfallOnly.nodes, [], { width: 600, height: 320 }).nodes.length === 0);
  check('an empty flow lays out as nothing rather than throwing',
    layoutFlow([], [], { width: 600, height: 320 }).nodes.length === 0);
  check('a zero-width container lays out as nothing',
    layoutFlow(waterfallOnly.nodes, waterfallOnly.links, { width: 0, height: 320 }).nodes.length === 0);
}

console.log(failures === 0 ? '\nALL INCOME-FLOW CHECKS PASSED' : `\n${failures} CHECK(S) FAILED`);
process.exit(failures === 0 ? 0 : 1);
