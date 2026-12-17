import { Ionicons } from '@expo/vector-icons';
import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Details } from '@/components/Details';
import { HiddenTabHeader } from '@/components/HiddenTabHeader';
import { PressableScale } from '@/components/PressableScale';
import { Card, Screen } from '@/components/Screen';
import { Notice, Skeleton } from '@/components/States';
import { listMetricSince } from '@/db/queries';

type HealthMetricRow = Awaited<ReturnType<typeof listMetricSince>>[number];
import { PeriodSummaryCard, TimeRangeSwitcher, type TimeRange } from '@/features/huawei-ui/TimeRangeSwitcher';
import { HW, HW_RADIUS } from '@/features/huawei-ui/tokens';
import { DayNav, MetricDayChart, StatsRow } from '@/features/today/MetricDayParts';
import { STRESS_BANDS, stressBandSeconds, stressDaySeries, type MetricDay, type StressBand } from '@/features/today/metricDay';
import { loadMetricDay, STRESS_METRIC_TYPE } from '@/features/today/metricDayQuery';
import { startOfLocalDay } from '@/features/today/stats';
import { addDays } from '@/features/trends/series';
import { useAnalysisPalette } from '@/features/workouts/analysis/palette';
import { shares } from '@/features/workouts/analysis/ui/chartMath';
import { CHART_HEIGHT } from '@/features/workouts/analysis/ui/ChartsCard';
import { AnalysisContext, useAnalysisContext, type AnalysisContextValue } from '@/features/workouts/analysis/ui/context';
import { Bar, Txt } from '@/features/workouts/analysis/ui/primitives';
import { createScrubStore } from '@/features/workouts/analysis/ui/scrub';
import { useAnalysisT } from '@/features/workouts/analysis/ui/text';
import { errorMessage, formatDuration } from '@/format';
import { useNow } from '@/hooks/useNow';
import { fmtDate, useLocale, useTranslation } from '@/i18n';
import { useWatch } from '@/state/WatchProvider';
import { spacing, useTheme } from '@/theme';

const TODAY_TICK_MS = 60_000;
const BAND_TO: Record<StressBand, number> = { relaxed: 29, normal: 59, medium: 79, high: 100 };

const COLOR_PLEASANT = '#FB923C';
const COLOR_NEUTRAL = '#2DD4BF';
const COLOR_UNPLEASANT = '#A855F7';

type Mode = 'emotion' | 'stress';

interface Loaded {
  dayStart: number;
  day: MetricDay | null;
  error: string | null;
}

type Tone = 'pleasant' | 'neutral' | 'unpleasant';

function toneOfRow(row: HealthMetricRow): Tone {
  const v = row.value;
  if (v === 1) return 'pleasant';
  if (v === 2) return 'neutral';
  if (v === 3) return 'unpleasant';
  if (v > 0 && v < 30) return 'pleasant';
  if (v >= 60) return 'unpleasant';
  return 'neutral';
}

function stressScoreOfRow(row: HealthMetricRow): number | null {
  // Values > 3 are direct 0..100 stress scores; values 1..3 are Band 10 emotion status codes (Pleasant/Neutral/Unpleasant).
  if (row.value > 3 && row.value <= 100) return row.value;
  return null;
}

interface EmotionBucket {
  label: string;
  pleasant: number;
  neutral: number;
  unpleasant: number;
}

function buildEmotionBuckets(rows: readonly HealthMetricRow[], range: TimeRange, dayStart: number): EmotionBucket[] {
  const buckets: EmotionBucket[] = [];
  if (range === 'day') {
    const labels = ['00:00', '03:00', '06:00', '09:00', '12:00', '15:00', '18:00', '21:00'];
    for (let i = 0; i < 8; i++) buckets.push({ label: i % 2 === 0 ? labels[i]! : '', pleasant: 0, neutral: 0, unpleasant: 0 });
    for (const r of rows) {
      if (r.ts < dayStart || r.ts >= dayStart + 86400) continue;
      const idx = Math.min(7, Math.max(0, Math.floor((r.ts - dayStart) / (3 * 3600))));
      buckets[idx]![toneOfRow(r)]++;
    }
    return buckets;
  }
  if (range === 'week') {
    const names = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
    const start = addDays(dayStart, -6);
    for (let i = 0; i < 7; i++) {
      const d = new Date((start + i * 86400) * 1000);
      const dow = (d.getDay() + 6) % 7;
      buckets.push({ label: names[dow]!, pleasant: 0, neutral: 0, unpleasant: 0 });
    }
    for (const r of rows) {
      const idx = Math.floor((r.ts - start) / 86400);
      if (idx >= 0 && idx < 7) buckets[idx]![toneOfRow(r)]++;
    }
    return buckets;
  }
  if (range === 'month') {
    const start = addDays(dayStart, -29);
    for (let i = 0; i < 10; i++) {
      const d = new Date((start + i * 3 * 86400) * 1000);
      buckets.push({ label: i % 3 === 0 ? `${d.getMonth() + 1}/${d.getDate()}` : '', pleasant: 0, neutral: 0, unpleasant: 0 });
    }
    for (const r of rows) {
      const idx = Math.floor((r.ts - start) / (3 * 86400));
      if (idx >= 0 && idx < 10) buckets[idx]![toneOfRow(r)]++;
    }
    return buckets;
  }
  // year: 12 months
  const yr = new Date(dayStart * 1000).getFullYear();
  for (let m = 0; m < 12; m++) buckets.push({ label: String(m + 1), pleasant: 0, neutral: 0, unpleasant: 0 });
  for (const r of rows) {
    const d = new Date(r.ts * 1000);
    if (d.getFullYear() === yr) buckets[d.getMonth()]![toneOfRow(r)]++;
  }
  return buckets;
}

function Bands({ day }: { day: MetricDay }) {
  const { palette } = useAnalysisContext();
  const { t } = useTranslation('today');
  const seconds = useMemo(() => stressBandSeconds(day), [day]);
  const fractions = shares(seconds);
  const colors: Record<StressBand, string> = { relaxed: palette.zones[1], normal: palette.zones[0], medium: palette.zones[3], high: palette.zones[4] };
  return (
    <View style={styles.bands}>
      <AppText variant="heading">{t('stressDay.bandsTitle')}</AppText>
      {STRESS_BANDS.map(({ band, from }, i) => {
        const name = t(`stressDay.band.${band}`);
        const range = t('stressDay.bandRange', { from, to: BAND_TO[band] });
        return (
          <View key={band} style={styles.band} accessible accessibilityLabel={`${name}, ${range}, ${formatDuration(seconds[i] ?? 0)}`}>
            <View style={styles.bandHead}>
              <View style={[styles.swatch, { backgroundColor: colors[band] }]} />
              <Txt size={13} bold style={styles.bandName}>
                {name}
              </Txt>
              <Txt size={12} muted>
                {range}
              </Txt>
              <Txt size={13} bold style={styles.bandTime}>
                {formatDuration(seconds[i] ?? 0)}
              </Txt>
            </View>
            <Bar fraction={fractions[i] ?? 0} color={colors[band]} />
          </View>
        );
      })}
      <Details>{t('stressDay.bandsNote')}</Details>
    </View>
  );
}

/**
 * Stitch-aligned `Emotional wellbeing` screen (`node_17474453222749351944`):
 * - `Day | Week | Month | Year` switcher
 * - `Emotion | Stress` segmented toggle
 * - Stacked percentage bar chart (`Pleasant` / `Neutral` / `Unpleasant`), `Data analysis`, & `Insights` stress comparison.
 */
export function StressDayScreen() {
  const { t } = useTranslation('today');
  const at = useAnalysisT();
  const palette = useAnalysisPalette();
  const { fonts } = useTheme();
  const locale = useLocale();
  const db = useSQLiteContext();
  const { dataVersion } = useWatch();
  const nowSec = Math.floor(useNow(TODAY_TICK_MS) / 1000);
  const todayStart = startOfLocalDay(nowSec);

  const [range, setRange] = useState<TimeRange>('day');
  const [mode, setMode] = useState<Mode>('emotion');
  const [dayStart, setDayStart] = useState(todayStart);
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [allRows, setAllRows] = useState<HealthMetricRow[]>([]);
  const [scrubbing, setScrubbing] = useState(false);
  const [store] = useState(createScrubStore);
  const context = useMemo<AnalysisContextValue>(() => ({ palette, t: at, store, setScrubActive: setScrubbing }), [palette, at, store]);

  useEffect(() => {
    let cancelled = false;
    store.set(null);
    const twoYearsAgo = addDays(todayStart, -730);
    Promise.all([
      loadMetricDay(db, STRESS_METRIC_TYPE, dayStart, addDays(dayStart, 1)),
      listMetricSince(db, STRESS_METRIC_TYPE, twoYearsAgo),
    ]).then(
      ([day, rows]) => {
        if (!cancelled) {
          setLoaded({ dayStart, day, error: null });
          setAllRows(rows);
        }
      },
      (e: unknown) => {
        if (!cancelled) setLoaded({ dayStart, day: null, error: errorMessage(e) });
      },
    );
    return () => {
      cancelled = true;
    };
  }, [db, dayStart, todayStart, dataVersion, store]);

  const isToday = dayStart >= todayStart;
  const current = loaded?.dayStart === dayStart ? loaded : null;
  const day = current?.day ?? null;
  const series = useMemo(() => (day ? stressDaySeries(day) : null), [day]);
  const stats = day?.stats ?? null;

  const emotionBuckets = useMemo(() => buildEmotionBuckets(allRows, range, dayStart), [allRows, range, dayStart]);

  const emotionTotals = useMemo(() => {
    let pleasant = 0;
    let neutral = 0;
    let unpleasant = 0;
    for (const b of emotionBuckets) {
      pleasant += b.pleasant;
      neutral += b.neutral;
      unpleasant += b.unpleasant;
    }
    const total = pleasant + neutral + unpleasant;
    const dominant =
      total === 0
        ? 'No data'
        : pleasant >= neutral && pleasant >= unpleasant
          ? 'Pleasant'
          : unpleasant > neutral && unpleasant > pleasant
            ? 'Unpleasant'
            : 'Neutral';
    return { pleasant, neutral, unpleasant, total, dominant };
  }, [emotionBuckets]);

  // Insights: compare this year vs last year average stress score
  const yearInsights = useMemo(() => {
    const thisYear = new Date(todayStart * 1000).getFullYear();
    let sumThis = 0;
    let cntThis = 0;
    let sumLast = 0;
    let cntLast = 0;
    for (const r of allRows) {
      const score = stressScoreOfRow(r);
      if (score === null) continue;
      const yr = new Date(r.ts * 1000).getFullYear();
      if (yr === thisYear) {
        sumThis += score;
        cntThis++;
      } else if (yr === thisYear - 1) {
        sumLast += score;
        cntLast++;
      }
    }
    return {
      thisAvg: cntThis > 0 ? Math.round(sumThis / cntThis) : null,
      lastAvg: cntLast > 0 ? Math.round(sumLast / cntLast) : null,
    };
  }, [allRows, todayStart]);

  // Multi-day stress bars for Week / Month / Year when mode === 'stress'
  const stressPeriod = useMemo(() => {
    const bars: { label: string; value: number }[] = [];
    const vals: number[] = [];
    const names = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
    if (range === 'week') {
      const start = addDays(dayStart, -6);
      for (let i = 0; i < 7; i++) {
        const from = start + i * 86400;
        const to = from + 86400;
        const bucket = allRows
          .filter((r) => r.ts >= from && r.ts < to)
          .map(stressScoreOfRow)
          .filter((v): v is number => v !== null);
        const avg = bucket.length > 0 ? Math.round(bucket.reduce((a, b) => a + b, 0) / bucket.length) : 0;
        if (avg > 0) vals.push(avg);
        const dow = (new Date(from * 1000).getDay() + 6) % 7;
        bars.push({ label: names[dow]!, value: avg });
      }
    } else if (range === 'month') {
      const start = addDays(dayStart, -29);
      for (let i = 0; i < 10; i++) {
        const from = start + i * 3 * 86400;
        const to = from + 3 * 86400;
        const bucket = allRows
          .filter((r) => r.ts >= from && r.ts < to)
          .map(stressScoreOfRow)
          .filter((v): v is number => v !== null);
        const avg = bucket.length > 0 ? Math.round(bucket.reduce((a, b) => a + b, 0) / bucket.length) : 0;
        if (avg > 0) vals.push(avg);
        const d = new Date(from * 1000);
        bars.push({ label: i % 3 === 0 ? `${d.getMonth() + 1}/${d.getDate()}` : '', value: avg });
      }
    } else {
      const yr = new Date(dayStart * 1000).getFullYear();
      for (let m = 0; m < 12; m++) {
        const bucket = allRows
          .filter((r) => {
            const d = new Date(r.ts * 1000);
            return d.getFullYear() === yr && d.getMonth() === m;
          })
          .map(stressScoreOfRow)
          .filter((v): v is number => v !== null);
        const avg = bucket.length > 0 ? Math.round(bucket.reduce((a, b) => a + b, 0) / bucket.length) : 0;
        if (avg > 0) vals.push(avg);
        bars.push({ label: String(m + 1), value: avg });
      }
    }
    const avg = vals.length > 0 ? Math.round(vals.reduce((a, b) => a + b, 0) / vals.length) : null;
    const max = vals.length > 0 ? Math.max(...vals) : null;
    const min = vals.length > 0 ? Math.min(...vals) : null;
    return { bars, avg, max, min };
  }, [allRows, range, dayStart]);

  return (
    <AnalysisContext.Provider value={context}>
      <Screen scrollEnabled={!scrubbing}>
        <HiddenTabHeader title="Emotional wellbeing" />

        {/* Day | Week | Month | Year switcher */}
        <TimeRangeSwitcher value={range} onChange={setRange} />

        {range === 'day' ? (
          <DayNav dayStart={dayStart} todayStart={todayStart} onStep={(n) => setDayStart((d) => addDays(d, n))} />
        ) : null}

        {current?.error ? <Notice tone="danger">{t('stressDay.loadError', { error: current.error })}</Notice> : null}

        {/* Main Stitch Card (Emotion stacked bars OR Stress chart) + Emotion | Stress toggle */}
        <View style={styles.hwCard}>
          {mode === 'emotion' ? (
            <>
              <View style={styles.emoHead}>
                <Text style={[styles.emoTitle, { fontFamily: fonts.bold }]}>{emotionTotals.dominant}</Text>
                <Text style={[styles.emoSub, { fontFamily: fonts.regular }]}>
                  Dominant emotion this {range}
                </Text>
              </View>

              {/* Stacked Percentage Bar Chart */}
              <View style={styles.stackChart}>
                {emotionBuckets.map((b, idx) => {
                  const tot = b.pleasant + b.neutral + b.unpleasant;
                  const pPct = tot > 0 ? (b.pleasant / tot) * 100 : 0;
                  const nPct = tot > 0 ? (b.neutral / tot) * 100 : 0;
                  const uPct = tot > 0 ? (b.unpleasant / tot) * 100 : 0;
                  return (
                    <View key={idx} style={styles.stackCol}>
                      <View style={styles.stackTrack}>
                        {tot > 0 ? (
                          <>
                            {pPct > 0 ? <View style={{ height: `${pPct}%`, width: '100%', backgroundColor: COLOR_PLEASANT }} /> : null}
                            {nPct > 0 ? <View style={{ height: `${nPct}%`, width: '100%', backgroundColor: COLOR_NEUTRAL }} /> : null}
                            {uPct > 0 ? <View style={{ height: `${uPct}%`, width: '100%', backgroundColor: COLOR_UNPLEASANT }} /> : null}
                          </>
                        ) : null}
                      </View>
                      <Text numberOfLines={1} style={[styles.axisLbl, { fontFamily: fonts.regular }]}>
                        {b.label}
                      </Text>
                    </View>
                  );
                })}
              </View>

              {/* Legend */}
              <View style={styles.legendRow}>
                <View style={styles.legendItem}>
                  <View style={[styles.legDot, { backgroundColor: COLOR_PLEASANT }]} />
                  <Text style={[styles.legText, { fontFamily: fonts.regular }]}>Pleasant</Text>
                </View>
                <View style={styles.legendItem}>
                  <View style={[styles.legDot, { backgroundColor: COLOR_NEUTRAL }]} />
                  <Text style={[styles.legText, { fontFamily: fonts.regular }]}>Neutral</Text>
                </View>
                <View style={styles.legendItem}>
                  <View style={[styles.legDot, { backgroundColor: COLOR_UNPLEASANT }]} />
                  <Text style={[styles.legText, { fontFamily: fonts.regular }]}>Unpleasant</Text>
                </View>
              </View>
            </>
          ) : null}

          {/* Emotion | Stress toggle pill */}
          <View style={styles.modeTrack}>
            <PressableScale
              onPress={() => setMode('emotion')}
              style={[styles.modePill, mode === 'emotion' && styles.modePillActive]}>
              <Text
                style={[
                  styles.modeText,
                  { color: mode === 'emotion' ? '#FFFFFF' : HW.textMuted, fontFamily: mode === 'emotion' ? fonts.bold : fonts.medium },
                ]}>
                Emotion
              </Text>
            </PressableScale>
            <PressableScale
              onPress={() => setMode('stress')}
              style={[styles.modePill, mode === 'stress' && styles.modePillActive]}>
              <Text
                style={[
                  styles.modeText,
                  { color: mode === 'stress' ? '#FFFFFF' : HW.textMuted, fontFamily: mode === 'stress' ? fonts.bold : fonts.medium },
                ]}>
                Stress
              </Text>
            </PressableScale>
          </View>
        </View>

        {/* Emotion mode: Data Analysis + Insights */}
        {mode === 'emotion' ? (
          <>
            <View style={styles.hwCard}>
              <Text style={[styles.sectionHead, { fontFamily: fonts.bold }]}>Data analysis</Text>
              <View style={styles.analysisRow}>
                <Text style={[styles.analysisNum, { fontFamily: fonts.numeral }]}>{emotionTotals.total}</Text>
                <Text style={[styles.analysisSub, { fontFamily: fonts.regular }]}>
                  emotions detected this {range}
                </Text>
              </View>
              <Text style={[styles.emoSub, { fontFamily: fonts.regular }]}>
                Pleasant: {emotionTotals.pleasant} · Neutral: {emotionTotals.neutral} · Unpleasant: {emotionTotals.unpleasant}
              </Text>
            </View>

            <View style={styles.hwCard}>
              <View style={styles.insightHead}>
                <Ionicons name="person-circle-outline" size={20} color={COLOR_NEUTRAL} />
                <Text style={[styles.sectionHead, { fontFamily: fonts.bold }]}>Insights · Stress</Text>
              </View>
              <Text style={[styles.insightDesc, { fontFamily: fonts.medium }]}>
                {yearInsights.thisAvg !== null
                  ? yearInsights.lastAvg !== null
                    ? `Your daily stress average is ${yearInsights.thisAvg} this year vs ${yearInsights.lastAvg} last year.`
                    : `Your daily average stress score is ${yearInsights.thisAvg} this year.`
                  : 'Wear your watch continuously to unlock yearly stress trend comparisons.'}
              </Text>
              <View style={styles.barBlock}>
                <Text style={[styles.barNum, { fontFamily: fonts.numeral }]}>{yearInsights.thisAvg ?? '--'}</Text>
                <View style={styles.insightBarBg}>
                  <View
                    style={[
                      styles.insightBarFill,
                      {
                        width: `${Math.min(100, Math.max(12, yearInsights.thisAvg ?? 15))}%`,
                        backgroundColor: COLOR_NEUTRAL,
                      },
                    ]}
                  />
                  <Text numberOfLines={1} style={[styles.insightBarTxt, { fontFamily: fonts.bold }]}>
                    This year
                  </Text>
                </View>
              </View>
              <View style={styles.barBlock}>
                <Text style={[styles.barNum, { fontFamily: fonts.numeral }]}>{yearInsights.lastAvg ?? '--'}</Text>
                <View style={styles.insightBarBg}>
                  <View
                    style={[
                      styles.insightBarFill,
                      {
                        width: `${Math.min(100, Math.max(12, yearInsights.lastAvg ?? 12))}%`,
                        backgroundColor: '#3F3F46',
                      },
                    ]}
                  />
                  <Text numberOfLines={1} style={[styles.insightBarTxt, { fontFamily: fonts.medium }]}>
                    Last year
                  </Text>
                </View>
              </View>
              <Text style={[styles.emoSub, { fontFamily: fonts.regular }]}>Reference value: &lt; 60</Text>
            </View>
          </>
        ) : range !== 'day' ? (
          <PeriodSummaryCard
            title={`Stress · ${range.charAt(0).toUpperCase() + range.slice(1)}`}
            subtitle="Average stress score"
            unit=""
            color={COLOR_NEUTRAL}
            stats={[
              { label: 'Average', value: stressPeriod.avg !== null ? String(stressPeriod.avg) : '--' },
              { label: 'Highest', value: stressPeriod.max !== null ? String(stressPeriod.max) : '--' },
              { label: 'Lowest', value: stressPeriod.min !== null ? String(stressPeriod.min) : '--' },
            ]}
            bars={stressPeriod.bars}
          />
        ) : current === null ? (
          <Skeleton width="100%" height={CHART_HEIGHT + 120} radius="card" />
        ) : day && series ? (
          <>
            <Card>
              <StatsRow
                cells={[
                  { key: 'avg', label: t('metricDay.avg'), value: stats ? String(stats.avg) : '--' },
                  { key: 'max', label: t('metricDay.max'), value: stats ? String(stats.max) : '--' },
                  { key: 'latest', label: t('metricDay.latest'), value: stats ? String(stats.latest) : '--' },
                ]}
              />
            </Card>
            {stats ? (
              <>
                <Card>
                  <MetricDayChart
                    key={`${dayStart}:${locale}`}
                    day={day}
                    series={series}
                    metric="stress"
                    unit={t('stressDay.unit')}
                    name={t('stressDay.title')}
                    label={t('stressDay.chartLabel', { day: fmtDate(dayStart, 'long') })}
                  />
                </Card>
                <Card>
                  <Bands day={day} />
                </Card>
              </>
            ) : (
              <Card>
                <AppText variant="caption" muted>
                  {t(isToday ? 'stressDay.emptyToday' : 'stressDay.emptyPast')}
                </AppText>
              </Card>
            )}
          </>
        ) : null}
      </Screen>
    </AnalysisContext.Provider>
  );
}

const styles = StyleSheet.create({
  hwCard: {
    backgroundColor: HW.surfaceCard,
    borderRadius: HW_RADIUS.card,
    padding: 16,
    gap: 14,
  },
  emoHead: { gap: 2 },
  emoTitle: { color: HW.text, fontSize: 28, lineHeight: 34 },
  emoSub: { color: HW.textMuted, fontSize: 12, lineHeight: 16 },
  stackChart: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    height: 150,
    gap: 6,
    paddingTop: 8,
  },
  stackCol: { flex: 1, height: '100%', alignItems: 'center', gap: 6 },
  stackTrack: {
    flex: 1,
    width: 10,
    borderRadius: 5,
    overflow: 'hidden',
    backgroundColor: 'rgba(255,255,255,0.05)',
    justifyContent: 'flex-end',
  },
  axisLbl: { color: HW.textMuted, fontSize: 10 },
  legendRow: { flexDirection: 'row', justifyContent: 'space-around', paddingTop: 2 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  legDot: { width: 8, height: 8, borderRadius: 4 },
  legText: { color: HW.textMuted, fontSize: 12 },
  modeTrack: {
    flexDirection: 'row',
    backgroundColor: HW.surfaceHigh,
    borderRadius: 999,
    padding: 4,
    gap: 4,
  },
  modePill: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: 999,
    alignItems: 'center',
  },
  modePillActive: { backgroundColor: '#63636B' },
  modeText: { fontSize: 13 },
  sectionHead: { color: HW.text, fontSize: 16 },
  analysisRow: { flexDirection: 'row', alignItems: 'baseline', gap: 8 },
  analysisNum: { color: HW.text, fontSize: 28, fontVariant: ['tabular-nums'] },
  analysisSub: { color: HW.textMuted, fontSize: 13 },
  insightHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  insightDesc: { color: HW.text, fontSize: 14, lineHeight: 20 },
  barBlock: { gap: 4 },
  barNum: { color: HW.text, fontSize: 18, fontVariant: ['tabular-nums'] },
  insightBarBg: {
    minHeight: 26,
    borderRadius: 13,
    backgroundColor: 'rgba(255,255,255,0.06)',
    overflow: 'hidden',
    justifyContent: 'center',
    position: 'relative',
  },
  insightBarFill: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
    borderRadius: 13,
  },
  insightBarTxt: { color: '#FFFFFF', fontSize: 12, paddingHorizontal: 12, paddingVertical: 4 },
  bands: { gap: spacing.sm },
  band: { gap: 6 },
  bandHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  swatch: { width: 10, height: 10, borderRadius: 3 },
  bandName: { flexShrink: 1 },
  bandTime: { marginLeft: 'auto' },
});
