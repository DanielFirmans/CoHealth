import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useMemo, useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';

import { listDayTotals, listWorkouts, type WorkoutRow } from '@/db/queries';
import { startOfLocalDay } from '@/features/today/stats';
import { useStepGoal } from '@/features/today/useStepGoal';
import { formatCount, formatDistance } from '@/format';
import { fmtDate } from '@/i18n';
import { useWatch } from '@/state/WatchProvider';
import { useTheme } from '@/theme';

import { HwBarStrip, HwCard, HwHeader, HwPill, HwScreen } from './components';
import { buildPeriodSummary } from './reportsModel';
import { HW, HW_RADIUS, HW_SPACE } from './tokens';

type ReportTab = 'week' | 'month' | 'custom';

function toIsoDate(sec: number): string {
  const d = new Date(sec * 1000);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function parseIsoDayStart(raw: string): number | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(raw.trim());
  if (!match) return null;
  const y = Number(match[1]);
  const m = Number(match[2]);
  const day = Number(match[3]);
  const d = new Date(y, m - 1, day, 0, 0, 0, 0);
  if (d.getFullYear() !== y || d.getMonth() !== m - 1 || d.getDate() !== day) return null;
  return Math.floor(d.getTime() / 1000);
}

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

function buildDayRange(startSec: number, endSec: number): number[] {
  const from = Math.min(startSec, endSec);
  const to = Math.max(startSec, endSec);
  const out: number[] = [];
  const d = new Date(from * 1000);
  d.setHours(0, 0, 0, 0);
  while (Math.floor(d.getTime() / 1000) <= to && out.length < 366) {
    out.push(Math.floor(d.getTime() / 1000));
    d.setDate(d.getDate() + 1);
  }
  return out.length > 0 ? out : [from];
}

/** Weekly, Monthly & Custom Date-Range Report screen driven by real SQLite steps and workouts. */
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

  const [fromText, setFromText] = useState(() => toIsoDate(buildDayWindow(todayStart, 14)[0]!));
  const [toText, setToText] = useState(() => toIsoDate(todayStart));

  const customDays = useMemo(() => {
    const s = parseIsoDayStart(fromText);
    const e = parseIsoDayStart(toText);
    if (s === null || e === null) return weekDays;
    return buildDayRange(s, e);
  }, [fromText, toText, weekDays]);

  const customValid = parseIsoDayStart(fromText) !== null && parseIsoDayStart(toText) !== null;
  const activeDays = tab === 'week' ? weekDays : tab === 'month' ? monthDays : customDays;

  const applyPreset = (days: number) => {
    const win = buildDayWindow(todayStart, days);
    setFromText(toIsoDate(win[0]!));
    setToText(toIsoDate(win[win.length - 1]!));
  };

  useFocusEffect(
    useCallback(() => {
      let alive = true;
      const bounds = [...activeDays, activeDays[activeDays.length - 1]! + 86400];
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
    }, [db, dataVersion, activeDays]),
  );

  const summary = useMemo(() => {
    const step = activeDays.length <= 7 ? 1 : Math.max(1, Math.ceil(activeDays.length / 6));
    const labels = activeDays.map((d, i) =>
      activeDays.length <= 7
        ? fmtDate(d, 'dayShort')
        : i % step === 0 || i === activeDays.length - 1
          ? String(new Date(d * 1000).getDate())
          : '',
    );
    return buildPeriodSummary({
      days: activeDays,
      dailyTotals: totals,
      workouts,
      stepGoal,
      dayLabels: labels,
    });
  }, [activeDays, totals, workouts, stepGoal]);

  const spanTitle = `${fmtDate(activeDays[0]!, 'short')} – ${fmtDate(activeDays[activeDays.length - 1]!, 'short')} (${activeDays.length}d)`;
  const visibleBars = summary.dailyBars.length > 31 ? summary.dailyBars.slice(-31) : summary.dailyBars;

  return (
    <HwScreen>
      <HwHeader title="Activity Reports" back />

      <View style={styles.tabs}>
        <HwPill label="Weekly" active={tab === 'week'} onPress={() => setTab('week')} />
        <HwPill label="Monthly" active={tab === 'month'} onPress={() => setTab('month')} />
        <HwPill label="Custom" active={tab === 'custom'} onPress={() => setTab('custom')} />
      </View>

      {tab === 'custom' ? (
        <HwCard style={styles.card}>
          <View style={styles.dateInputs}>
            <View style={styles.dateCol}>
              <Text style={[styles.subText, { fontFamily: fonts.medium }]}>Start (YYYY-MM-DD)</Text>
              <TextInput
                value={fromText}
                onChangeText={setFromText}
                placeholder="2026-01-01"
                placeholderTextColor={HW.textMuted}
                keyboardType="numbers-and-punctuation"
                style={[styles.dateInput, { fontFamily: fonts.numeral }]}
              />
            </View>
            <View style={styles.dateCol}>
              <Text style={[styles.subText, { fontFamily: fonts.medium }]}>End (YYYY-MM-DD)</Text>
              <TextInput
                value={toText}
                onChangeText={setToText}
                placeholder="2026-01-14"
                placeholderTextColor={HW.textMuted}
                keyboardType="numbers-and-punctuation"
                style={[styles.dateInput, { fontFamily: fonts.numeral }]}
              />
            </View>
          </View>
          {!customValid ? (
            <Text style={styles.invalidText}>Use YYYY-MM-DD format (e.g. 2026-04-01).</Text>
          ) : null}
          <View style={styles.tabs}>
            {[7, 14, 30, 90].map((d) => (
              <HwPill key={d} label={`${d}d`} active={activeDays.length === d} onPress={() => applyPreset(d)} />
            ))}
          </View>
        </HwCard>
      ) : null}

      <Text style={[styles.dateSpan, { fontFamily: fonts.medium }]}>{spanTitle}</Text>

      {/* Steps Card */}
      <HwCard style={styles.card}>
        <View style={styles.cardHead}>
          <View style={styles.titleRow}>
            <Ionicons name="footsteps" size={18} color={HW.primary} />
            <Text style={[styles.cardTitle, { fontFamily: fonts.bold }]}>
              {tab === 'week' ? 'Steps this week' : tab === 'month' ? 'Steps this month' : 'Steps in range'}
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
          bars={visibleBars.map((b) => ({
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
          bars={visibleBars.map((b) => ({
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
  tabs: { flexDirection: 'row', flexWrap: 'wrap', gap: HW_SPACE.sm },
  dateSpan: { color: HW.textMuted, fontSize: 13, lineHeight: 18, paddingHorizontal: 4 },
  dateInputs: { flexDirection: 'row', gap: HW_SPACE.md },
  dateCol: { flex: 1, gap: 4 },
  dateInput: {
    backgroundColor: HW.surfaceLow,
    color: HW.text,
    borderRadius: HW_RADIUS.md,
    borderWidth: 1,
    borderColor: HW.outlineVariant,
    paddingHorizontal: HW_SPACE.md,
    paddingVertical: 10,
    fontSize: 14,
    textAlign: 'center',
  },
  invalidText: { color: HW.error, fontSize: 12, lineHeight: 16 },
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
