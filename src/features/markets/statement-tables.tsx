/**
 * The three financial statements, as tables.
 *
 * The stock page showed the income statement only — four periods, four hand-picked line items,
 * pulled out of jsonb by name. Balance sheet and cash flow were in the database and unreachable.
 *
 * WHY THIS READS THE METRIC LAYER. The two statement providers share almost no field names — SEC
 * and yfinance agree on 4 of 40 income lines, and pre-tax income is `total_pretax_income` on one
 * and `total_pre_tax_income` on the other, one character apart. Picking keys here would mean a
 * second copy of the `metric_source_field` catalogue living in the client, free to drift. The
 * server has resolved that once; this renders the result.
 *
 * MONEY CARRIES ITS CURRENCY, said once in the table's first row as its ISO code: Alibaba's CNY
 * 1,023,670,000,000 once rendered as "$1.02T" against a true ~$141bn, and `$` is ambiguous even
 * when it is right (USD/CAD/AUD/HKD/SGD all print as `$`). Where nobody knows it, the row says so.
 */
import { useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';

import { Badge, Card, Segmented, Text } from '@/components/ui';

import { useStatementTable, type StatementCategory } from './api/use-statement-table';
import type { PeriodType } from './api/use-security-metrics';
import { formatStatementFigure } from './statement-figure';
import { periodLabels } from './statement-lines';

const TABS: { id: StatementCategory; label: string }[] = [
  { id: 'income_statement', label: 'Income' },
  { id: 'balance_sheet', label: 'Balance' },
  { id: 'cash_flow', label: 'Cash flow' },
];

export function StatementTables({ symbol }: { symbol: string | undefined }) {
  const [category, setCategory] = useState<StatementCategory>('income_statement');
  const [period, setPeriod] = useState<PeriodType>('annual');
  const { periods, lines, currency, loading, empty } = useStatementTable(symbol, category, period);

  // NOTHING AT ALL RENDERS NOTHING — but only while this is the FIRST view. Once a reader has
  // switched tabs, hiding the section because that particular statement is missing would make the
  // tabs they were just using disappear under them.
  const [touched, setTouched] = useState(false);
  if (loading && !touched) return null;
  if (empty && !touched) return null;

  return (
    <>
      <View className="mt-5 flex-row items-center justify-between">
        <Text variant="label">Financial statements</Text>
        <Segmented
          options={[
            { id: 'annual', label: 'Annual' },
            { id: 'quarter', label: 'Quarterly' },
          ]}
          value={period}
          onChange={(v) => {
            setTouched(true);
            setPeriod(v as PeriodType);
          }}
        />
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} className="mt-2">
        <View className="flex-row gap-1.5">
          {TABS.map((t) => (
            <Pressable
              key={t.id}
              onPress={() => {
                setTouched(true);
                setCategory(t.id);
              }}
              accessibilityRole="button"
              accessibilityLabel={t.label}
            >
              <Badge label={t.label} tone={t.id === category ? 'info' : 'neutral'} />
            </Pressable>
          ))}
        </View>
      </ScrollView>

      <Card tone="muted" className="mt-2 gap-2">
        {lines.length === 0 ? (
          <Text variant="muted">
            {loading ? 'Loading…' : 'This company reports no lines for that statement.'}
          </Text>
        ) : (
          <>
            <Text variant="muted">
              {currency ? `Figures in ${currency}` : 'Figures unlabelled — currency unknown'}
              {periods.length > 4 ? ` · ${periods.length} periods, scroll for older ones` : ''}
            </Text>
            {/* THE NAMES STAY AND THE PERIODS SCROLL, newest first, so the first view is what a
                reader wants most. The two halves are separate columns, so every row has one fixed
                height: a name that wraps would push its half out of step with its figures. */}
            <View className="flex-row">
              <View className="w-[116px] pr-2 md:w-[260px]">
                <View className="h-6" />
                {lines.map((line) => (
                  <View key={line.code} className="h-8 justify-center">
                    <Text variant="muted" numberOfLines={2} className="text-[13px] leading-4">
                      {line.name}
                    </Text>
                  </View>
                ))}
              </View>
              <ScrollView
                horizontal
                className="flex-1"
                contentContainerStyle={{ flexGrow: 1, justifyContent: 'flex-end' }}
                accessibilityLabel="Figures by period, newest first"
              >
                <View>
                  <View className="h-6 flex-row items-center">
                    {periodLabels(periods, period).map((label, i) => (
                      <Text key={periods[i]} variant="muted" className="w-[62px] text-right text-[12px]">
                        {label}
                      </Text>
                    ))}
                  </View>
                  {lines.map((line) => (
                    <View key={line.code} className="h-8 flex-row items-center">
                      {line.values.map((v, i) => (
                        <Text
                          key={periods[i] ?? i}
                          variant="body"
                          numberOfLines={1}
                          className="w-[62px] pl-1 text-right text-[13px] tabular-nums"
                        >
                          {/* An absent figure is a DASH, never a zero: "0" is a number this company
                              reported and this is the absence of one. The currency is said once,
                              above: on a phone "$115.84B" wrapped, and its neighbours ran into each
                              other. */}
                          {v === null ? '—' : formatStatementFigure(line, v, null)}
                        </Text>
                      ))}
                    </View>
                  ))}
                </View>
              </ScrollView>
            </View>
          </>
        )}
      </Card>
    </>
  );
}
