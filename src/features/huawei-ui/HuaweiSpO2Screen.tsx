import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { listMetricSince, listStepSamplesSince } from '@/db/queries';
import { startOfLocalDay } from '@/features/today/stats';
import { formatClock, formatDateTime } from '@/format';
import { fmtDate } from '@/i18n';
import { useWatch } from '@/state/WatchProvider';
import { useTheme } from '@/theme';

import { HwBarStrip, HwCard, HwHeader, HwListRow, HwPill, HwPrimaryButton, HwScreen, HwSectionTitle } from './components';
import { HW, HW_SPACE } from './tokens';

type Range = 'D' | 'W' | 'M';

interface Spo2Point {
  ts: number;
  value: number;
}

/** Stitch-aligned SpO₂ screen reading real `step_samples.spo2` & `health_metrics` (`spo2`) rows. */
export function HuaweiSpO2Screen() {
  const db = useSQLiteContext();
  const router = useRouter();
  const { fonts } = useTheme();
  const { linkState, device, dataVersion, sync } = useWatch();
  const [range, setRange] = useState<Range>('D');
  const [points, setPoints] = useState<Spo2Point[]>([]);

  useFocusEffect(
    useCallback(() => {
      let alive = true;
      const nowSec = Math.floor(Date.now() / 1000);
      const dayStart = startOfLocalDay(nowSec);
      const since = range === 'D' ? dayStart : range === 'W' ? dayStart - 6 * 86400 : dayStart - 29 * 86400;
      Promise.all([listStepSamplesSince(db, since), listMetricSince(db, 'spo2', since)])
        .then(([samples, metrics]) => {
          if (!alive) return;
          const map = new Map<number, number>();
          for (const s of samples) {
            if (s.spo2 !== null && s.spo2 >= 50 && s.spo2 <= 100) map.set(s.timestamp, Math.round(s.spo2));
          }
          for (const m of metrics) {
            if (m.value >= 50 && m.value <= 100) map.set(m.ts, Math.round(m.value));
          }
          const sorted = [...map.entries()]
            .sort((a, b) => a[0] - b[0])
            .map(([ts, value]) => ({ ts, value }));
          setPoints(sorted);
        })
        .catch(() => {});
      return () => {
        alive = false;
      };
    }, [db, range, dataVersion]),
  );

  const stats = useMemo(() => {
    if (points.length === 0) return null;
    let sum = 0;
    let min = 100;
    let max = 0;
    for (const p of points) {
      sum += p.value;
      min = Math.min(min, p.value);
      max = Math.max(max, p.value);
    }
    const latest = points[points.length - 1];
    return { avg: Math.round(sum / points.length), min, max, latest };
  }, [points]);

  const bars = useMemo(() => {
    if (points.length === 0) return [];
    const slice = points.slice(-14);
    return slice.map((p, idx) => ({
      label: idx === 0 || idx === slice.length - 1 ? (range === 'D' ? formatClock(p.ts) : fmtDate(p.ts, 'short')) : '',
      value: p.value,
      highlight: p.value >= 95,
    }));
  }, [points, range]);

  const canSync = linkState === 'connected' && device !== null;

  return (
    <HwScreen
      refreshing={linkState === 'syncing'}
      onRefresh={() => void sync()}
      refreshEnabled={canSync}>
      <HwHeader title="SpO₂" back />

      <View style={styles.rangeRow}>
        <HwPill label="Day" active={range === 'D'} onPress={() => setRange('D')} />
        <HwPill label="Week" active={range === 'W'} onPress={() => setRange('W')} />
        <HwPill label="Month" active={range === 'M'} onPress={() => setRange('M')} />
      </View>

      <HwCard style={styles.hero}>
        <View style={styles.heroHead}>
          <View>
            <Text style={[styles.muted, { fontFamily: fonts.regular }]}>Avg SpO₂</Text>
            <View style={styles.valRow}>
              <Text style={[styles.bigNum, { fontFamily: fonts.numeral }]}>{stats ? String(stats.avg) : '--'}</Text>
              <Text style={[styles.unit, { fontFamily: fonts.medium }]}>%</Text>
            </View>
          </View>
          <View style={styles.rightStats}>
            <Text style={[styles.muted, { fontFamily: fonts.regular }]}>
              Range: {stats ? `${stats.min}% ~ ${stats.max}%` : '--'}
            </Text>
            <Text style={[styles.muted, { fontFamily: fonts.regular }]}>
              Latest: {stats ? `${stats.latest.value}% (${formatClock(stats.latest.ts)})` : '--'}
            </Text>
          </View>
        </View>

        {bars.length > 0 ? (
          <HwBarStrip bars={bars} color={HW.accentSky} height={92} />
        ) : (
          <Text style={[styles.empty, { fontFamily: fonts.regular }]}>
            No automatic SpO₂ readings stored for this period. Make sure Automatic SpO₂ is enabled in Health Monitoring.
          </Text>
        )}

        <View style={styles.legendRow}>
          <View style={styles.legendItem}>
            <View style={[styles.dot, { backgroundColor: HW.accentSky }]} />
            <Text style={[styles.legendText, { fontFamily: fonts.regular }]}>≥ 90% Normal</Text>
          </View>
          <View style={styles.legendItem}>
            <View style={[styles.dot, { backgroundColor: HW.accentYellow }]} />
            <Text style={[styles.legendText, { fontFamily: fonts.regular }]}>70–89% Low</Text>
          </View>
        </View>
      </HwCard>

      <HwSectionTitle title="Recent readings" />
      <HwCard>
        {points.length === 0 ? (
          <HwListRow
            first
            icon="water-outline"
            iconColor={HW.accentSky}
            title="No SpO₂ readings yet"
            subtitle="Sync your watch or enable Automatic SpO₂"
          />
        ) : (
          [...points]
            .reverse()
            .slice(0, 12)
            .map((p, idx) => (
              <HwListRow
                key={p.ts}
                first={idx === 0}
                icon="water"
                iconColor={p.value >= 90 ? HW.accentSky : HW.accentYellow}
                title={`${p.value}%`}
                subtitle={formatDateTime(p.ts)}
                value={p.value >= 90 ? 'Normal' : 'Low'}
                valueColor={p.value >= 90 ? HW.accentGreen : HW.accentYellow}
              />
            ))
        )}
      </HwCard>

      <HwPrimaryButton
        label="Health Monitoring Settings"
        icon="settings-outline"
        secondary
        onPress={() => router.push('/settings/health-monitoring')}
      />
    </HwScreen>
  );
}

const styles = StyleSheet.create({
  rangeRow: { flexDirection: 'row', gap: HW_SPACE.sm },
  hero: { gap: HW_SPACE.md },
  heroHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end' },
  valRow: { flexDirection: 'row', alignItems: 'baseline', gap: 4 },
  bigNum: { color: HW.text, fontSize: 38, lineHeight: 42, fontVariant: ['tabular-nums'] },
  unit: { color: HW.textMuted, fontSize: 16, lineHeight: 20 },
  rightStats: { alignItems: 'flex-end', gap: 2 },
  muted: { color: HW.textMuted, fontSize: 12, lineHeight: 16 },
  empty: { color: HW.textMuted, fontSize: 13, lineHeight: 18, paddingVertical: HW_SPACE.md },
  legendRow: { flexDirection: 'row', gap: HW_SPACE.lg },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  legendText: { color: HW.textMuted, fontSize: 11, lineHeight: 14 },
});
