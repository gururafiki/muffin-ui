/**
 * "Tables from the segment note": the newest report's tables whose figures are not on the page,
 * as the filing printed them (the user, 2026-12-07).
 *
 * Collapsed, as "More from the filing" is; renders nothing when there is nothing. Each table scrolls
 * sideways rather than wrapping, so a column stays a column. The preparation is
 * `segment-note-tables.ts`.
 */
import { ScrollView, View } from 'react-native';

import { Card, Collapsible, Text } from '@/components/ui';

import { useSegmentNoteTables } from './api/use-segment-note-tables';

export function SegmentNoteTablesSection({ securityId }: { securityId: string | null | undefined }) {
  const { tables, filingDate, loading } = useSegmentNoteTables(securityId);
  if (loading || tables.length === 0) return null;

  return (
    <Card tone="muted" className="mt-3">
      <Collapsible
        title="Tables from the segment note"
        meta={`${tables.length} table${tables.length === 1 ? '' : 's'}`}
      >
        <View className="gap-4">
          <Text variant="muted" className="text-[11px]">
            Every table the filing{filingDate ? ` of ${filingDate}` : ''} prints in its segment
            note, shown as printed. A table marked read is the source of figures above; its other
            rows and columns appear only here. Figures are in the filing&apos;s own units and
            currency.
          </Text>
          {tables.map((table) => (
            <View key={table.key} className="gap-1">
              {table.heading ? (
                <Text variant="body" className="text-[12px]" numberOfLines={3}>
                  {table.heading}
                </Text>
              ) : null}
              <Text variant="muted" className="text-[11px]">
                {table.reason}
              </Text>
              <ScrollView horizontal showsHorizontalScrollIndicator>
                <View>
                  {table.rows.map((row, r) => (
                    <View key={r} className="flex-row border-b border-black/5 dark:border-white/10">
                      {row.map((cell, c) => (
                        <Text
                          key={c}
                          variant="body"
                          className={`w-28 px-1 py-0.5 text-[11px] ${c === 0 ? 'w-40' : 'text-right'}`}
                          numberOfLines={3}
                        >
                          {cell}
                        </Text>
                      ))}
                    </View>
                  ))}
                </View>
              </ScrollView>
              {table.hidden > 0 ? (
                <Text variant="muted" className="text-[11px]">
                  {table.hidden} more row{table.hidden === 1 ? '' : 's'} in the filing
                </Text>
              ) : null}
            </View>
          ))}
        </View>
      </Collapsible>
    </Card>
  );
}
