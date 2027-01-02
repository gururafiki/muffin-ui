/**
 * Sankey geometry — d3-sankey, with the semantic column forced and no React.
 *
 * PURE ON PURPOSE, like `income-flow.ts`: the layout is where the one non-obvious failure lives, so
 * it has to be drivable by `tsx`. See `scripts/income-flow-check.ts`.
 *
 * TWO THINGS d3-sankey DOES THAT THIS HAS TO UNDO:
 *
 * 1. **It orders columns by graph structure**, and this chart's order is semantic — revenue always
 *    left of gross profit, whether or not a filer discloses segments. `nodeAlign` is the supported
 *    hook for that: it returns the layer index for a node, so returning our own column pins it.
 *
 * 2. **It overwrites `node.depth`.** d3 computes `depth`/`height` from the links BEFORE calling
 *    `align`, so a field named `depth` is already clobbered by the time alignment reads it. The
 *    semantic column is therefore copied to `column` first — a name d3 does not touch. Measured:
 *    for the shapes `buildFlow` produces, d3's computed depth happens to equal the semantic column,
 *    so this copy is DEFENSIVE rather than currently load-bearing, and a mutation reading `depth`
 *    instead is a genuine no-op. It stays because the coincidence is a property of today's P&L
 *    graph, not of the code — a stage added out of order would break it silently.
 *
 * AND THE COLUMNS MUST BE MADE CONTIGUOUS, WHICH IS NOT COSMETIC — IT IS A CRASH.
 * `computeNodeBreadths` builds `columns` as an array indexed by layer and then reads `c.length` on
 * every entry, so a layer nobody occupies is a hole and it throws
 * `Cannot read properties of undefined (reading 'length')`. A company with no segments starts at
 * column 1 with column 0 empty — and that is 8,949 of the 9,015 securities this chart can draw, so
 * the sparse case is the COMMON one, not the edge. Normalising the used columns to 0..k-1 keeps the
 * order (the thing that is semantic) and drops the holes (the thing that is an artefact).
 */
import { sankey, sankeyLinkHorizontal } from 'd3-sankey';

import type { FlowLink, FlowNode } from '../income-flow';

export interface PlacedNode extends FlowNode {
  x0: number;
  x1: number;
  y0: number;
  y1: number;
  /**
   * The column the node was ACTUALLY DRAWN IN — the rank of its x position, read back off the
   * layout rather than echoed from the input. Reading back the value we passed in produced a guard
   * that could not fail: dropping `nodeAlign` altogether moved cost of sales three columns right
   * and the assertion still passed, because it was inspecting our own request.
   */
  column: number;
}

export interface PlacedLink {
  from: string;
  to: string;
  value: number;
  /** The ribbon, as an SVG path. */
  path: string;
  width: number;
}

export interface LayoutOptions {
  width: number;
  height: number;
  nodeWidth?: number;
  nodePadding?: number;
}

export interface Layout {
  nodes: PlacedNode[];
  links: PlacedLink[];
  columns: number;
}

const EMPTY: Layout = { nodes: [], links: [], columns: 0 };

/** Place a flow. Returns an empty layout for anything undrawable rather than throwing. */
export function layoutFlow(
  flowNodes: FlowNode[],
  flowLinks: FlowLink[],
  { width, height, nodeWidth = 12, nodePadding = 12 }: LayoutOptions,
): Layout {
  if (flowNodes.length === 0 || width <= 0 || height <= 0) return EMPTY;

  // Only links whose BOTH ends were drawn. A stage the flow declined to draw (a loss-making
  // operating income, say) leaves its link behind, and d3 throws `missing: <id>` on a dangling one.
  const known = new Set(flowNodes.map((n) => n.key));
  const links = flowLinks.filter((l) => known.has(l.from) && known.has(l.to) && l.value > 0);

  const used = [...new Set(flowNodes.map((n) => n.depth))].sort((a, b) => a - b);
  const columnOf = (depth: number) => used.indexOf(depth);

  // Nothing to draw. Measured: d3 does NOT throw on a single column — this is about the picture,
  // not about safety. A Sankey is its ribbons, so a column of boxes with nothing flowing between
  // them is a chart that says less than the table above it.
  if (used.length < 2 || links.length === 0) return EMPTY;

  // d3 MUTATES what it is given, so it gets copies — the caller's flow is React state.
  const input = {
    nodes: flowNodes.map((n) => ({ ...n, column: columnOf(n.depth) })),
    links: links.map((l) => ({ source: l.from, target: l.to, value: l.value })),
  };

  let graph;
  try {
    graph = sankey<any, any>()
      .nodeId((d: any) => d.key)
      .nodeAlign((d: any) => d.column)
      .nodeWidth(nodeWidth)
      .nodePadding(nodePadding)
      .extent([
        [0, 0],
        [width, height],
      ])(input as any);
  } catch {
    // A layout that cannot be computed must not take the stock page down with it.
    return EMPTY;
  }

  const linkPath = sankeyLinkHorizontal();
  const xs = [...new Set((graph.nodes as any[]).map((n) => Math.round(n.x0)))].sort((a, b) => a - b);
  // d3 OVERWRITES `node.value` with max(inflow, outflow), so a node whose links do not balance is
  // silently relabelled with the larger side. That put "Operating income $97.31B" on Amazon's
  // chart — its PRETAX figure — because stage 3 pushed pretax out of an operating-income node.
  // The graph is balanced now, and the reported value is the filed one either way: a caller must
  // never learn a number from the layout engine.
  const filed = new Map(flowNodes.map((n) => [n.key, n.value]));
  return {
    columns: used.length,
    nodes: (graph.nodes as any[]).map((n) => ({
      key: n.key, label: n.label, value: filed.get(n.key) ?? n.value, tone: n.tone, derived: n.derived,
      depth: n.depth, yoy: n.yoy, column: xs.indexOf(Math.round(n.x0)),
      x0: n.x0, x1: n.x1, y0: n.y0, y1: n.y1,
    })),
    links: (graph.links as any[])
      .map((l) => ({
        from: l.source.key as string,
        to: l.target.key as string,
        value: l.value as number,
        path: String(linkPath(l as any) ?? ''),
        width: l.width as number,
      }))
      .filter((l) => l.path.length > 0 && Number.isFinite(l.width) && l.width > 0),
  };
}

const LABEL_GAP = 7;
/** An average character's width over its font size, a little generous: a box too small overlaps. */
const CHAR = 0.54;
/** From one column to the next: a block, the widest inner label, "Operating income", and its gap. */
const COLUMN = 112;
/** A card this wide has always held the whole chart, and is not made to scroll for the last label. */
const WIDE = 640;
/** Room for the last column's labels, beside it. */
const RIGHT = 112;
/** And for the first's, which are company-written names of any length. */
const LEFT = { least: 60, most: 132 };

/**
 * The width a flow is legible at, and the room its first column's labels get.
 *
 * SIX COLUMNS DO NOT FIT A PHONE. Drawn 23px apart, blocks cut through the names between them and
 * ribbons thicker than their own length folded over. So the chart is drawn at this width and scrolls
 * where the screen is narrower, as the statement table above it does.
 */
export function flowSize(
  nodes: readonly FlowNode[],
  available: number,
): { width: number; left: number; right: number } {
  const depths = [...new Set(nodes.map((n) => n.depth))].sort((a, b) => a - b);
  const longest = Math.max(
    0,
    ...nodes.filter((n) => n.depth === depths[0]).map((n) => n.label.length),
  );
  const left = Math.min(
    LEFT.most,
    Math.max(LEFT.least, Math.ceil(longest * 10.5 * CHAR) + LABEL_GAP),
  );
  const legible = left + RIGHT + Math.max(0, depths.length - 1) * COLUMN;
  const width = available >= WIDE ? available : Math.max(available, legible);
  return { width, left, right: RIGHT };
}

/** A name cut to the room beside the first column, with an ellipsis. The breakdown below has it whole. */
export function fitName(name: string, room: number): string {
  const most = Math.floor((room - LABEL_GAP) / (10.5 * CHAR));
  return name.length <= most ? name : `${name.slice(0, Math.max(1, most - 1)).trimEnd()}…`;
}

export interface PlacedLabel {
  /** Name over figure, or both on one line for a block with room for one. */
  tier: 'stacked' | 'inline';
  anchor: 'start' | 'end';
  x: number;
  /** The label's middle. */
  y: number;
  /** The space it takes, from which the next label keeps away. */
  box: { x0: number; x1: number; y0: number; y1: number };
}

/**
 * Where each block's label goes, so that no two print over each other. A block whose label has no room
 * is absent; tapping it names it below the chart.
 *
 * TWO TIERS, BECAUSE A SANKEY'S HEIGHTS ARE PROPORTIONAL TO REVENUE AND MOST P&L LINES ARE NOT. Income
 * tax is ~5% of revenue, so its block is ~12px on a 260px chart — under a single 22px gate it drew a
 * labelled diagram with the tax block silently blank. Stacked name + value where there is room, one
 * compact line where there is not, nothing at all below ~9px.
 *
 * EVERY INNER LABEL STOOD AT ITS BLOCK'S MIDDLE, so gross profit, operating income and pre-tax
 * income, whose blocks are much alike, printed over one another wherever the columns were close. The
 * two ends have gutters of their own and go first. An inner label then moves up or down within its
 * block until it is clear, the largest block choosing first.
 */
export function placeLabels(
  nodes: readonly PlacedNode[],
  text: (node: PlacedNode) => { name: string; value: string },
): Map<string, PlacedLabel> {
  const placed = new Map<string, PlacedLabel>();
  if (nodes.length === 0) return placed;
  const last = Math.max(...nodes.map((n) => n.column));
  const atAnEnd = (n: PlacedNode) => n.column === 0 || n.column === last;
  const order = [...nodes].sort(
    (a, b) => Number(atAnEnd(b)) - Number(atAnEnd(a)) || b.value - a.value,
  );
  for (const n of order) {
    const height = n.y1 - n.y0;
    if (height < 9) continue;
    const tier = height >= 22 ? 'stacked' : 'inline';
    const { name, value } = text(n);
    const width =
      tier === 'stacked'
        ? Math.max(name.length * 10.5, value.length * 9.5) * CHAR
        : (name.length + 1 + value.length) * 9.5 * CHAR;
    const [above, below] = tier === 'stacked' ? [10, 13] : [5, 6];
    const anchor = n.column === 0 ? 'end' : 'start';
    const x = n.column === 0 ? n.x0 - LABEL_GAP : n.x1 + LABEL_GAP;
    const middle = (n.y0 + n.y1) / 2;
    const steps = [0];
    for (let d = 6; d < height / 2; d += 6) steps.push(-d, d);
    for (const step of steps) {
      const y = middle + step;
      // Only a moved label has to stay inside: a short block's own label may stand out a little.
      if (step !== 0 && (y - above < n.y0 || y + below > n.y1)) continue;
      const box = {
        x0: anchor === 'end' ? x - width : x,
        x1: anchor === 'end' ? x : x + width,
        y0: y - above,
        y1: y + below,
      };
      const clear = [...placed.values()].every(
        ({ box: b }) => box.x1 <= b.x0 || box.x0 >= b.x1 || box.y1 <= b.y0 || box.y0 >= b.y1,
      );
      if (clear) {
        placed.set(n.key, { tier, anchor, x, y, box });
        break;
      }
    }
  }
  return placed;
}
