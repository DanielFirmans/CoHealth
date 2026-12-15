import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { listDayTotals, listWorkouts, type WorkoutRow } from '@/db/queries';
import { startOfLocalDay } from '@/features/today/stats';
import { useStepGoal } from '@/features/today/useStepGoal';
import { formatCount, formatDistance } from '@/format';
import { fmtDate } from '@/i18n';
import { useWatch } from '@/state/WatchProvider';
import { useTheme } from '@/theme';

import { HwBarStrip, HwCard, HwHeader, HwPill, HwScreen } from './components';
import { buildPeriodSummary } from './reportsModel';
import { HW, HW_SPACE } from './tokens';

type ReportTab = 'week' | 'month';

function buildDayWindow(endDayStart: number, count: number): number[] {
  const out: number[] = [];
  for (let i = count - 1; i >= 0; i--) {
    const d = new Date(endDayStart * 1000);
    d.setDate(d.getDate() - i);
    d.setHours(0, 0, 0, 0);
    out.push(Math.floor(d.getTime() / 1000));
  }
  return out;
}

/** Stitch-aligned Weekly & Monthly Report screen driven by real SQLite steps and workouts. */
export function HuaweiReportsScreen() {
  const db = useSQLiteContext();
  const { fonts } = useTheme();
  const { dataVersion } = useWatch();
  const { goal: stepGoal } = useStepGoal();
  const [tab, setTab] = useState<ReportTab>('week');
  const [totals, setTotals] = useState<Map<number, { steps: number; calories: number }>>(new Map());
  const [workouts, setWorkouts] = useState<WorkoutRow[]>([]);

  const todayStart = useMemo(() => startOfLocalDay(Math.floor(Date.now() / 1000)), []);
  const weekDays = useMemo(() => buildDayWindow(todayStart, 7), [todayStart]);
  const monthDays = useMemo(() => buildDayWindow(todayStart, 30), [todayStart]);
  const activeDays = tab === 'week' ? weekDays : monthDays;

  useFocusEffect(
    useCallback(() => {
      let alive = true;
      const bounds = [...monthDays, monthDays[monthDays.length - 1] + 86400];
      Promise.all([listDayTotals(db, bounds), listWorkouts(db)])
        .then(([dayMap, wRows]) => {
          if (!alive) return;
          setTotals(dayMap);
          setWorkouts(wRows);
        })
        .catch(() => {});
      return () => {
        alive = false;
      };
    }, [db, dataVersion, monthDays]),
  );

  const summary = useMemo(() => {
    const labels =
      tab === 'week'
        ? weekDays.map((d) => fmtDate(d, 'dayShort'))
        : monthDays.map((d, i) => (i % 6 === 0 || i === monthDays.length - 1 ? String(new Date(d * 1000).getDate()) : ''));
    return buildPeriodSummary({
      days: activeDays,
      dailyTotals: totals,
      workouts,
      stepGoal,
      dayLabels: labels,
    });
  }, [tab, weekDays, monthDays, activeDays, totals, workouts, stepGoal]);

  const spanTitle = `${fmtDate(activeDays[0], 'short')} – ${fmtDate(activeDays[activeDays.length - 1], 'short')}`;

  return (
    <HwScreen>
      <HwHeader title="Weekly / Monthly Report" back />

      <View style={styles.tabs}>
        <HwPill label="Weekly report" active={tab === 'week'} onPress={() => setTab('week')} />
        <HwPill label="Monthly report" active={tab === 'month'} onPress={() => setTab('month')} />
      </View>

      <Text style={[styles.dateSpan, { fontFamily: fonts.medium }]}>{spanTitle}</Text>

      {/* Steps Card */}
      <HwCard style={styles.card}>
        <View style={styles.cardHead}>
          <View style={styles.titleRow}>
            <Ionicons name="footsteps" size={18} color={HW.primary} />
            <Text style={[styles.cardTitle, { fontFamily: fonts.bold }]}>
              {tab === 'week' ? 'Steps this week' : 'Steps this month'}
            </Text>
          </View>
          <Text style={[styles.goalText, { fontFamily: fonts.regular }]}>Goal: {formatCount(stepGoal)}</Text>
        </View>
        <View style={styles.statGrid}>
          <View style={styles.statCell}>
            <Text style={[styles.bigNum, { fontFamily: fonts.numeral }]}>{formatCount(summary.dailyAvgSteps)}</Text>
            <Text style={[styles.subText, { fontFamily: fonts.regular }]}>Daily avg steps</Text>
          </View>
          <View style={styles.statCell}>
            <Text style={[styles.bigNum, { fontFamily: fonts.numeral }]}>{summary.goalDaysReached}</Text>
            <Text style={[styles.subText, { fontFamily: fonts.regular }]}>Goal days reached</Text>
          </View>
        </View>
        <HwBarStrip
          color={HW.primary}
          bars={summary.dailyBars.map((b) => ({
            label: b.label,
            value: b.steps,
            highlight: b.steps >= stepGoal,
          }))}
        />
      </HwCard>

      {/* Exercise Card */}
      <HwCard style={styles.card}>
        <View style={styles.titleRow}>
          <Ionicons name="flame" size={18} color={HW.tertiary} />
          <Text style={[styles.cardTitle, { fontFamily: fonts.bold }]}>Exercise & Calories</Text>
        </View>
        <View style={styles.statGrid}>
          <View style={styles.statCell}>
            <Text style={[styles.bigNum, { fontFamily: fonts.numeral }]}>{summary.exerciseMinutes}</Text>
            <Text style={[styles.subText, { fontFamily: fonts.regular }]}>Exercise min ({summary.workoutCount} sessions)</Text>
          </View>
          <View style={styles.statCell}>
            <Text style={[styles.bigNum, { fontFamily: fonts.numeral }]}>{formatCount(summary.totalCalories)}</Text>
            <Text style={[styles.subText, { fontFamily: fonts.regular }]}>Total kcal</Text>
          </View>
        </View>
        {summary.totalDistanceM > 0 ? (
          <Text style={[styles.subText, { fontFamily: fonts.medium }]}>
            Workout distance: {formatDistance(summary.totalDistanceM)}
          </Text>
        ) : null}
        <HwBarStrip
          color={HW.tertiary}
          height={64}
          bars={summary.dailyBars.map((b) => ({
            label: b.label,
            value: b.exerciseMin,
            highlight: b.exerciseMin > 0,
          }))}
        />
      </HwCard>
    </HwScreen>
  );
}

const styles = StyleSheet.create({
  tabs: { flexDirection: 'row', gap: HW_SPACE.sm },
  dateSpan: { color: HW.textMuted, fontSize: 13, lineHeight: 18, paddingHorizontal: 4 },
  card: { gap: HW_SPACE.md },
  cardHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: HW_SPACE.sm },
  cardTitle: { color: HW.text, fontSize: 16, lineHeight: 22 },
  goalText: { color: HW.textMuted, fontSize: 12, lineHeight: 16 },
  statGrid: { flexDirection: 'row', gap: HW_SPACE.md },
  statCell: { flex: 1, gap: 2 },
  bigNum: { color: HW.text, fontSize: 28, lineHeight: 34, fontVariant: ['tabular-nums'] },
  subText: { color: HW.textMuted, fontSize: 12, lineHeight: 16 },
});
