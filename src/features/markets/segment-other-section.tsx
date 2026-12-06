/**
 * "More from the filing": every figure the filing states that the split above does not show.
 *
 * Collapsed, because it is reference rather than the story; renders nothing when there is nothing,
 * as every section on the stock page does. The grouping and the labels are `segment-other.ts`.
 */
import { View } from 'react-native';

import { Card, Collapsible, Text } from '@/components/ui';

import { useSegmentOther } from './api/use-segment-other';
import { formatMoney } from './money';

export function SegmentOtherSection({ securityId }: { securityId: string | null | undefined }) {
  const { years, count, loading } = useSegmentOther(securityId);
  if (loading || count === 0) return null;

  return (
    <Card tone="muted" className="mt-3">
      <Collapsible title="More from the filing" meta={`${count} figure${count === 1 ? '' : 's'}`}>
        <View className="gap-3">
          <Text variant="muted" className="text-[11px]">
            Figures the filing states that are not part of the split above: other dimensions of the
            same lines, eliminations, customers, entities, and splits that do not add up. Each is a
            figure on its own; never add them to the split or to each other.
          </Text>
          {years.map((year) => (
            <View key={year.periodEnding} className="gap-2">
              <Text variant="label">FY {year.periodEnding.slice(0, 4)}</Text>
              {year.groups.map((group) => (
                <View key={group.title} className="gap-1">
                  <Text variant="muted" className="text-[11px]">
                    {group.title}
                  </Text>
                  {group.rows.map((row) => (
                    <View key={row.key} className="flex-row items-start justify-between gap-2">
                      <View className="shrink gap-0.5">
                        <Text variant="body" className="text-[13px]">
                          {row.label}
                        </Text>
                        {row.detail ? (
                          <Text variant="muted" className="text-[11px]">
                            {row.detail}
                          </Text>
                        ) : null}
                      </View>
                      <View className="shrink-0 items-end">
                        <Text variant="body" className="text-[13px]">
                          {formatMoney(row.value, row.currency)}
                        </Text>
                        <Text variant="muted" className="text-[11px]">
                          {row.metric}
                        </Text>
                      </View>
                    </View>
                  ))}
                </View>
              ))}
            </View>
          ))}
        </View>
      </Collapsible>
    </Card>
  );
}
