import { StyleSheet, Text, View } from 'react-native';

import { PressableScale } from '@/components/PressableScale';
import { useTheme } from '@/theme';

import { HW, HW_RADIUS, useHwColors } from './tokens';

export type TimeRange = 'day' | 'week' | 'month' | 'year';

export const TIME_RANGES: readonly { id: TimeRange; label: string }[] = [
  { id: 'day', label: 'Day' },
  { id: 'week', label: 'Week' },
  { id: 'month', label: 'Month' },
  { id: 'year', label: 'Year' },
];

/** Huawei Health–style dark pill `Day | Week | Month | Year` segmented switcher. */
export function TimeRangeSwitcher({
  value,
  onChange,
}: {
  value: TimeRange;
  onChange: (next: TimeRange) => void;
}) {
  const { fonts } = useTheme();
  const hw = useHwColors();
  return (
    <View style={[styles.track, { backgroundColor: hw.surfaceCard }]} accessibilityRole="tablist">
      {TIME_RANGES.map((item) => {
        const active = item.id === value;
        return (
          <PressableScale
            key={item.id}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            onPress={() => onChange(item.id)}
            style={[styles.pill, active && { backgroundColor: hw.surfaceHighest }]}>
            <Text
              style={[
                styles.label,
                {
                  color: active ? hw.text : hw.textMuted,
                  fontFamily: active ? fonts.bold : fonts.medium,
                },
              ]}>
              {item.label}
            </Text>
          </PressableScale>
        );
      })}
    </View>
  );
}

export interface PeriodBarItem {
  label: string;
  value: number;
  highlight?: boolean;
}

/** Multi-day bar chart + summary card used for `Week`, `Month`, and `Year` views across health screens. */
export function PeriodSummaryCard({
  title,
  subtitle,
  unit,
  color,
  stats,
  bars,
}: {
  title: string;
  subtitle: string;
  unit: string;
  color: string;
  stats: readonly { label: string; value: string }[];
  bars: readonly PeriodBarItem[];
}) {
  const { fonts } = useTheme();
  const maxVal = Math.max(1, ...bars.map((b) => b.value));

  return (
    <View style={styles.card}>
      <View style={styles.cardHead}>
        <Text style={[styles.cardTitle, { fontFamily: fonts.bold }]}>{title}</Text>
        <Text style={[styles.cardSub, { fontFamily: fonts.regular }]}>{subtitle}</Text>
      </View>

      <View style={styles.statRow}>
        {stats.map((s) => (
          <View key={s.label} style={styles.statCol}>
            <Text style={[styles.statVal, { fontFamily: fonts.numeral }]}>
              {s.value}
              {unit ? <Text style={[styles.statUnit, { fontFamily: fonts.regular }]}> {unit}</Text> : null}
            </Text>
            <Text style={[styles.statLbl, { fontFamily: fonts.regular }]}>{s.label}</Text>
          </View>
        ))}
      </View>

      <View style={styles.barsWrap}>
        {bars.map((b, idx) => {
          const pct = Math.max(b.value > 0 ? 8 : 3, Math.round((b.value / maxVal) * 100));
          return (
            <View key={`${b.label}-${idx}`} style={styles.barCol}>
              <View style={styles.barBg}>
                <View
                  style={[
                    styles.barFill,
                    {
                      height: `${pct}%`,
                      backgroundColor: b.value > 0 ? color : 'rgba(255,255,255,0.08)',
                      opacity: b.highlight === false ? 0.55 : 1,
                    },
                  ]}
                />
              </View>
              <Text numberOfLines={1} style={[styles.barLabel, { fontFamily: fonts.regular }]}>
                {b.label}
              </Text>
            </View>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  track: {
    flexDirection: 'row',
    backgroundColor: '#1B1B1F',
    borderRadius: 999,
    padding: 4,
    gap: 2,
  },
  pill: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pillActive: {
    backgroundColor: '#63636B',
  },
  label: {
    fontSize: 13,
    lineHeight: 16,
  },
  card: {
    backgroundColor: HW.surfaceCard,
    borderRadius: HW_RADIUS.card,
    padding: 16,
    gap: 14,
  },
  cardHead: { gap: 2 },
  cardTitle: { color: HW.text, fontSize: 17 },
  cardSub: { color: HW.textMuted, fontSize: 12 },
  statRow: { flexDirection: 'row', gap: 12 },
  statCol: { flex: 1, gap: 2 },
  statVal: { color: HW.text, fontSize: 20, fontVariant: ['tabular-nums'] },
  statUnit: { color: HW.textMuted, fontSize: 12 },
  statLbl: { color: HW.textMuted, fontSize: 11 },
  barsWrap: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    height: 120,
    gap: 4,
    paddingTop: 8,
  },
  barCol: { flex: 1, alignItems: 'center', height: '100%', gap: 6 },
  barBg: {
    flex: 1,
    width: '72%',
    maxWidth: 16,
    justifyContent: 'flex-end',
    borderRadius: 999,
    overflow: 'hidden',
    backgroundColor: 'rgba(255,255,255,0.04)',
  },
  barFill: { width: '100%', borderRadius: 999 },
  barLabel: { color: HW.textMuted, fontSize: 10 },
});
