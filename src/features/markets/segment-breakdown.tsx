/**
 * Business lines — the same split by revenue and by profit, side by side.
 *
 * THE PAIRED DONUTS ARE THE POINT. "Amazon is 18% AWS by revenue and roughly 60% by operating
 * income" is the sentence this section exists to make visible in one glance, and neither donut says
 * it alone. They share a selection, so tapping a line highlights it in both.
 *
 * TWO THINGS THAT ARE RENDERED RATHER THAN HIDDEN, because hiding them would make the chart claim
 * more than the filing does:
 *
 * - **A filer names only material places.** Geography splits run 2–15 entries (median 4) and Amazon
 *   discloses no Canada at all. The note says so; a donut alone implies the world is covered.
 * - **`NonUsMember` is the residual after the named countries**, not all-foreign. Labelled
 *   "Other (rest of world)" for that reason.
 *
 * A NESTED LINE'S SHARE IS OF ITS PARENT. Alphabet tags YouTube inside Google Services, so those
 * children sum to Google Services and never to Alphabet — the expandable says "of <parent>" on
 * every row, because a percentage with an unstated denominator is just a wrong number.
 */
import { useState } from 'react';
import { holdingParts } from './segment-holdings';
import { shareBasis } from './share-basis';
import { periodLabel } from './segment-period';
import { companyFigure, figureOf, MEASURE_LABEL, segmentMeasure } from './segment-measure';
import { Pressable, View } from 'react-native';

import { Card, Collapsible, Segmented, Text } from '@/components/ui';
import { chartColors, palette } from '@/theme/colors';

import { Donut } from './charts/donut';
import { formatMoney } from './money';
import type { SegmentKind, SegmentLine } from './api/use-segments';

const KIND_LABEL: Record<SegmentKind, string> = {
  product: 'Products',
  business: 'Segments',
  geography: 'Geography',
};

const pct = (v: number, total: number) => (total > 0 ? `${((v / total) * 100).toFixed(1)}%` : '—');

export function SegmentBreakdown({
  kinds,
  kind,
  onKindChange,
  lines,
  currency,
  periodEnding,
  revenue,
  title = 'Business lines',
  quarter = false,
}: {
  kinds: SegmentKind[];
  kind: SegmentKind;
  onKindChange: (k: SegmentKind) => void;
  lines: SegmentLine[];
  currency: string | null;
  periodEnding: string | null;
  /** The company's own revenue, to check the split against. Null where it is not held. */
  revenue: number | null;
  /** The section's heading: an insurer's premiums are drawn by this component under their own. */
  title?: string;
  /** One quarter's figures, for a company with no full year of them (`segment-period.ts`). */
  quarter?: boolean;
}) {
  const [selected, setSelected] = useState<string | null>(null);

  if (lines.length === 0) return null;

  // A BANK'S SPLIT IS ITS TOTAL INCOME (`segment-measure.ts`): drawn, labelled and shared in that
  // measure, and never checked against reported revenue, which is a different figure.
  const measure = segmentMeasure(lines);
  const measureLabel = MEASURE_LABEL[measure];
  const fig = (l: SegmentLine) => figureOf(l, measure);
  const companyRevenue = companyFigure(measure, revenue);
  const withRevenue = lines.filter((l) => (fig(l) ?? 0) > 0);
  // A LOSS-MAKING DIVISION HAS NO ANGLE. Segment profit genuinely goes negative, and a donut cannot
  // draw that — so the profit donut is drawn from the profitable lines and the count is stated,
  // rather than silently dropping a division the reader can see in the list below.
  const withProfit = lines.filter((l) => l.operatingIncome !== null && l.operatingIncome > 0);
  const lossMaking = lines.filter((l) => l.operatingIncome !== null && l.operatingIncome < 0);

  const disclosed = withRevenue.reduce((a, l) => a + (fig(l) as number), 0);
  // Every line, negative ones included: an adjustment line can be what makes the split add up to
  // the figure the filing states (`share-basis.ts`).
  const net = lines.reduce((a, l) => a + (fig(l) ?? 0), 0);
  const negative = lines.filter((l) => (fig(l) ?? 0) < 0);
  const profitTotal = withProfit.reduce((a, l) => a + (l.operatingIncome as number), 0);

  // THE SAME RULE THE SANKEY USES, BECAUSE THE TWO DESCRIBE THE SAME SPLIT. Measured live on the
  // deployed data: Alphabet's four segments sum to 512.62bn against a revenue of 402.84bn, so the
  // chart correctly drew no streams — while this list happily reported "66.9%" of a total the
  // company never earned. A share is only a share OF something, and when the parts exceed the
  // whole the denominator is fiction.
  //
  // Over the revenue: show the figures, withhold every percentage, say why. Under it: the filer
  // disclosed only part of itself (Novo Nordisk covers 37% by geography), which is legitimate, so
  // shares are taken against REVENUE and the gap is named.
  //
  // UNLESS THE SPLIT ADDS UP TO A FILED TOTAL, in which case the denominator is not fiction — it
  // is a figure the company published, and shares against it are exactly what a reader wants.
  // Samsung's segments sum to KRW 363.72T against a reported 333.61T because the filer discloses
  // them before intersegment eliminations. Same test and same basis as the Sankey above: the two
  // describe one split and must never disagree about whether it can be shown as shares.
  // THE RULE LIVES IN `share-basis.ts`, because it is pure and this module cannot be driven
  // offline. It used to be inline here and the code did not match its own comment: taking REVENUE
  // whenever the split reconciled — which reconciling is exactly what makes `overCovered` false —
  // so Chevron rendered 77.2% + 47.9% + 0.3% = 125.4% under a caption correctly saying the shares
  // were of the $231.37B the filing totals those lines to.
  const filedTotal = withRevenue.find((l) => l.filedTotal !== null)?.filedTotal ?? null;
  // THE SIGNED SUM FOR EVERY MEASURE. A revenue split that adds up only with its negative line
  // (Visa, Toyota, Petrobras; 290 served) is drawn by the Sankey gross, then the deduction, then
  // revenue (`streamsInto`), so its shares here are of the same net total. Before 2026-12-06 they
  // were withheld as an over-coverage, and only a bank's total income took the signed sum.
  const { total: basisTotal, basis, signed } = shareBasis({
    revenue: companyRevenue, disclosed, filedTotal, net,
  });
  const reconciles = basis === 'filed' && filedTotal !== null;
  const overCovered = basis === 'none';
  const revTotal = basisTotal ?? disclosed;
  const undisclosed = revTotal - disclosed;
  const showUndisclosed = !overCovered && undisclosed > revTotal * 0.01;

  const colorOf = (key: string) => {
    const i = withRevenue.findIndex((l) => l.memberCode === key);
    return chartColors.sector[(i < 0 ? 0 : i) % chartColors.sector.length];
  };

  const sel = lines.find((l) => l.memberCode === selected) ?? null;

  return (
    <>
      <View className="mt-5 flex-row items-baseline justify-between">
        <Text variant="label">{title}</Text>
        {periodEnding ? <Text variant="muted">{periodLabel(periodEnding, quarter)}</Text> : null}
      </View>

      <Card tone="muted" className="mt-2 gap-3">
        {kinds.length > 1 ? (
          <Segmented
            options={kinds.map((k) => ({ id: k, label: KIND_LABEL[k] }))}
            value={kind}
            onChange={(k) => {
              onKindChange(k);
              setSelected(null);
            }}
          />
        ) : null}

        {overCovered ? null : (
        <View className="flex-row flex-wrap items-center justify-center gap-4">
          <View className="items-center gap-1">
            <Donut
              slices={[
                ...withRevenue.map((l) => ({
                  key: l.memberCode,
                  label: l.label,
                  value: fig(l) as number,
                  color: colorOf(l.memberCode),
                })),
                ...(showUndisclosed
                  ? [{ key: '__undisclosed', label: 'Not disclosed', value: undisclosed,
                       color: palette.frosting[200] }]
                  : []),
              ]}
              size={168}
              selectedKey={selected}
              onSelect={setSelected}
              animationKey={kind}
              centerPrimary={sel && fig(sel) ? pct(fig(sel) as number, revTotal) : measureLabel}
              centerSecondary={sel ? `of ${measureLabel.toLowerCase()}` : `${withRevenue.length} lines`}
            />
            <Text variant="muted">{measureLabel}</Text>
          </View>

          {withProfit.length > 0 ? (
            <View className="items-center gap-1">
              <Donut
                slices={withProfit.map((l) => ({
                  key: l.memberCode,
                  label: l.label,
                  value: l.operatingIncome as number,
                  color: colorOf(l.memberCode),
                }))}
                size={168}
                selectedKey={selected}
                onSelect={setSelected}
                animationKey={`${kind}:profit`}
                centerPrimary={
                  sel && sel.operatingIncome && sel.operatingIncome > 0
                    ? pct(sel.operatingIncome, profitTotal)
                    : 'Profit'
                }
                centerSecondary={sel ? 'of operating income' : `${withProfit.length} lines`}
              />
              <Text variant="muted">Operating income</Text>
            </View>
          ) : null}
        </View>
        )}

        {/*
          WHAT THE SELECTED LINE OWNS — on selection, not always.
          THE DONUTS ARE FLOWS AND THESE ARE STOCKS, so they cannot share a ring: a donut of assets
          beside a donut of revenue invites reading one as a share of the other. They are also the
          answer to a question a reader only asks about ONE line ("what does AWS actually own?"),
          which is why they appear on selection rather than crowding every row — the per-line row
          already carries revenue, share and margin.

          EACH FIELD IS RENDERED ONLY IF THE FILING CARRIES IT. A filer discloses segment assets, or
          long-lived assets by geography, or goodwill, or none of them, and showing a dash for the
          rest implies the split is incomplete rather than that the disclosure is.
        */}
        {sel && holdingParts(sel).length > 0 ? (
          <View className="gap-0.5">
            <Text variant="muted" className="text-[11px]">
              {sel.label} — as filed at {sel.periodEnding ?? 'the period end'}
            </Text>
            <Text variant="body" className="text-[13px]">
              {holdingParts(sel)
                .map((h) => `${h.label} ${formatMoney(h.value, sel.currency ?? currency)}`)
                .join('  ·  ')}
            </Text>
          </View>
        ) : null}

        {quarter ? (
          <Text variant="muted" className="text-[11px]">
            One quarter&rsquo;s figures: we hold no full year of business lines for this company yet.
          </Text>
        ) : null}

        {overCovered ? (
          <Text variant="muted" className="text-[11px]">
            These lines add up to more than the company&rsquo;s reported revenue, so they are shown
            as filed figures without a share of the total. Usually the filer disclosed the same
            business more than one way.
          </Text>
        ) : null}

        {/* A split that adds up only with its negative lines: say what the shares are of. */}
        {signed && measure === 'revenue' && basisTotal !== null ? (
          <Text variant="muted" className="text-[11px]">
            Shares are of the {formatMoney(basisTotal, currency)} these lines total once
            {' '}{negative.map((l) => l.label).join(', ')}{' '}
            {negative.length === 1 ? 'is' : 'are'} subtracted, so the lines above add to more than
            100%.
          </Text>
        ) : null}

        {/* Drawn against a filed total that is not reported revenue — say which, and by how much. */}
        {!signed && !overCovered && reconciles && companyRevenue !== null && companyRevenue > 0
          && revTotal > companyRevenue * 1.01 ? (
          <Text variant="muted" className="text-[11px]">
            Shares are of the {formatMoney(revTotal, currency)} the filing totals these lines to,
            {' '}{Math.round(((revTotal - companyRevenue) / companyRevenue) * 100)}% above reported
            revenue of {formatMoney(companyRevenue, currency)}.{' '}
            {revTotal > companyRevenue * 1.6
              ? 'They count sales between its own segments, or a business it does not consolidate.'
              : 'Usually they are stated before sales between segments, or sales taxes, come off.'}
          </Text>
        ) : null}

        {negative.length > 0 ? (
          <Text variant="muted" className="text-[11px]">
            {negative.length === 1
              ? `${negative[0].label} is negative, so it is listed below and not in the ring.`
              : `${negative.length} lines are negative, so they are listed below and not in the ring.`}
          </Text>
        ) : null}

        {measure === 'total_income' ? (
          <Text variant="muted" className="text-[11px]">
            A bank&rsquo;s business lines: total income (gross operating profit), not revenue. Where
            its filing prints no such total, it is the sum of the income lines it does print. Shares
            are of the bank&rsquo;s own total.
          </Text>
        ) : null}

        {measure === 'premiums' ? (
          <Text variant="muted" className="text-[11px]">
            Premiums earned: what the insurer charged for the cover it gave in the year. This is not
            its revenue, which also holds what its investments earned.
          </Text>
        ) : null}

        {lossMaking.length > 0 ? (
          <Text variant="muted" className="text-[11px]">
            {lossMaking.length === 1
              ? `${lossMaking[0].label} made a loss and is not in the profit ring.`
              : `${lossMaking.length} lines made a loss and are not in the profit ring.`}
          </Text>
        ) : null}

        <View className="gap-1.5">
          {lines.map((l) => {
            const on = selected === null || selected === l.memberCode;
            const row = (
              <View className="flex-row items-center justify-between gap-2">
                <View className="shrink flex-row items-center gap-2">
                  <View
                    style={{ backgroundColor: colorOf(l.memberCode), opacity: on ? 1 : 0.35 }}
                    className="h-2.5 w-2.5 rounded-full"
                  />
                  <Text variant="body" className="shrink">
                    {l.label}
                  </Text>
                </View>
                <Text variant="muted" className="shrink-0">
                  {fig(l) !== null ? formatMoney(fig(l) as number, l.currency ?? currency) : '—'}
                  {fig(l) !== null && revTotal > 0 && !overCovered
                    ? ` · ${pct(fig(l) as number, revTotal)}`
                    : ''}
                  {l.marginPct !== null ? ` · ${l.marginPct.toFixed(1)}% margin` : ''}
                </Text>
              </View>
            );

            if (l.children.length === 0) {
              return (
                <Pressable
                  key={l.memberCode}
                  onPress={() => setSelected(selected === l.memberCode ? null : l.memberCode)}
                  style={{ opacity: on ? 1 : 0.5 }}>
                  {row}
                </Pressable>
              );
            }

            return (
              // `Collapsible` renders `title` itself, so `headerRight` carries ONLY the figures —
              // passing the row here too printed every nested line's name twice.
              <Collapsible
                key={l.memberCode}
                title={l.label}
                headerRight={
                  <Text variant="muted" className="shrink-0">
                    {fig(l) !== null ? formatMoney(fig(l) as number, l.currency ?? currency) : '—'}
                    {fig(l) !== null && revTotal > 0 && !overCovered
                      ? ` · ${pct(fig(l) as number, revTotal)}`
                      : ''}
                    {l.marginPct !== null ? ` · ${l.marginPct.toFixed(1)}% margin` : ''}
                  </Text>
                }
                depth={0}>
                <View className="gap-1 pl-4">
                  {l.children.map((c) => (
                    <View key={c.memberCode} className="flex-row items-center justify-between gap-2">
                      <Text variant="body" className="shrink">
                        {c.label}
                      </Text>
                      <Text variant="muted" className="shrink-0">
                        {c.revenue !== null ? formatMoney(c.revenue, c.currency ?? currency) : '—'}
                        {c.shareOfParentPct !== null
                          ? ` · ${c.shareOfParentPct.toFixed(1)}% of ${l.label}`
                          : ''}
                      </Text>
                    </View>
                  ))}
                </View>
              </Collapsible>
            );
          })}
        </View>

        {showUndisclosed ? (
          <Text variant="muted" className="text-[11px]">
            {formatMoney(undisclosed, currency)} of {measureLabel.toLowerCase()} is not broken out —
            filers disclose only the lines they consider material.
          </Text>
        ) : null}

        {kind === 'geography' ? (
          <Text variant="muted" className="text-[11px]">
            Filers name only material countries, so this is not a full map of where the company
            operates. A &ldquo;rest of world&rdquo; line is the remainder after the named ones.
          </Text>
        ) : null}
      </Card>
    </>
  );
}
