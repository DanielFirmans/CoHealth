import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { Fragment, useCallback, useMemo, useState, type ReactNode } from 'react';
import { StyleSheet, Text, TextInput, View, type ViewStyle } from 'react-native';
import Svg, { Circle, Defs, LinearGradient, Polyline, Stop } from 'react-native-svg';

import { PressableScale } from '@/components/PressableScale';
import { openCrossTab } from '@/components/returnOrigin';
import { listMetricSince, listWorkouts, type WorkoutRow } from '@/db/queries';
import { isLinkUp } from '@/features/device/linkState';
import { shownName } from '@/features/device/shownName';
import { activeWatchName } from '@/features/device/watchName';
import { ownTotalsOf } from '@/features/device/watchDayTotals';
import { insertWeighIn, latestWeighIn, type WeighIn } from '@/features/scale/store';
import { scoreFor } from '@/features/sleep/nights';
import { heartRateStats, lastSleepSession, pickHeartReading, startOfLocalDay, sumTotals } from '@/features/today/stats';
import { useLiveHeartRate } from '@/features/today/useLiveHeartRate';
import { useNightHrvAvailability } from '@/features/today/useNightHrvAvailability';
import { useRestingToday } from '@/features/today/useRestingToday';
import { useStepGoal } from '@/features/today/useStepGoal';
import { useTodayData } from '@/features/today/useTodayData';
import { sportLabel } from '@/features/workouts/sportLabel';
import { formatElapsed } from '@/features/workouts/summary';
import { formatClock, formatCount, formatDateTime, formatDistance } from '@/format';
import { useNow } from '@/hooks/useNow';
import { getLocale, INTL_TAG, useLocale } from '@/i18n';
import { useWatch } from '@/state/WatchProvider';
import { useTheme } from '@/theme';
import { HuaweiWear, type CycleOverview } from '@/wear';

import { HwCard, HwHeader, HwModal, HwPrimaryButton, HwScreen, HwTripleRing } from './components';
import { HuaweiTodayShareModal } from './HuaweiTodayShareModal';
import { getCardSize, resolveCardHeightPx, useTodayCards, type CardHeight, type TodayCardId } from './todayCardsStore';
import { formatHoursMins, HW, HW_RADIUS, HW_SPACE, useHwColors, type HwPalette } from './tokens';

const HERO_TICK_MS = 5_000;

interface RoutePt {
  lat: number;
  lon: number;
}

type EmotionTone = 'pleasant' | 'neutral' | 'unpleasant';

function classifyEmotion(val: number): EmotionTone {
  // Band 10 emotionStatus codes: 1 = Pleasant, 2 = Neutral, 3 = Unpleasant; fallback for 0..100 stress scores.
  if (val === 1) return 'pleasant';
  if (val === 2) return 'neutral';
  if (val === 3) return 'unpleasant';
  if (val > 0 && val < 30) return 'pleasant';
  if (val >= 60) return 'unpleasant';
  return 'neutral';
}

function heightTierOf(px: number): CardHeight {
  if (px < 112) return 'compact';
  if (px >= 165) return 'tall';
  return 'standard';
}

/** Mini cyan-to-green GPS route SVG with orange start dot & green end dot (Huawei Health Exercise records style). */
function MiniRoutePreview({ points }: { points: readonly RoutePt[] }) {
  if (points.length < 2) {
    return (
      <View style={miniStyles.emptyRoute}>
        <Ionicons name="trail-sign-outline" size={26} color={HW.textMuted} />
      </View>
    );
  }
  let minLat = Infinity;
  let maxLat = -Infinity;
  let minLon = Infinity;
  let maxLon = -Infinity;
  for (const p of points) {
    if (p.lat < minLat) minLat = p.lat;
    if (p.lat > maxLat) maxLat = p.lat;
    if (p.lon < minLon) minLon = p.lon;
    if (p.lon > maxLon) maxLon = p.lon;
  }
  const meanLat = (minLat + maxLat) / 2;
  const cosLat = Math.max(0.1, Math.cos((meanLat * Math.PI) / 180));
  const dLat = Math.max(1e-5, maxLat - minLat);
  const dLon = Math.max(1e-5, (maxLon - minLon) * cosLat);
  const W = 120;
  const H = 96;
  const PAD = 14;
  const scale = Math.min((W - PAD * 2) / dLon, (H - PAD * 2) / dLat);
  const offsetX = (W - dLon * scale) / 2;
  const offsetY = (H - dLat * scale) / 2;
  const project = (p: RoutePt) => ({
    x: offsetX + (p.lon - minLon) * cosLat * scale,
    y: H - (offsetY + (p.lat - minLat) * scale),
  });
  const projected = points.map(project);
  const poly = projected.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
  const first = projected[0]!;
  const last = projected[projected.length - 1]!;

  return (
    <View style={miniStyles.routeWrap}>
      <Svg width={W} height={H} viewBox={`0 0 ${W} ${H}`}>
        <Defs>
          <LinearGradient id="miniRouteGrad" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0%" stopColor="#38BDF8" />
            <Stop offset="100%" stopColor="#22C55E" />
          </LinearGradient>
        </Defs>
        <Polyline points={poly} fill="none" stroke="url(#miniRouteGrad)" strokeWidth={4} strokeLinecap="round" strokeLinejoin="round" />
        <Circle cx={first.x} cy={first.y} r={5.5} fill="#F59E0B" stroke="#FFFFFF" strokeWidth={2} />
        <Circle cx={last.x} cy={last.y} r={5.5} fill="#22C55E" stroke="#FFFFFF" strokeWidth={2} />
      </Svg>
    </View>
  );
}

/** 3-row 7-col dot calendar matrix for Cycle Calendar Today card (Huawei Health style). */
function CycleDotMatrix({ cycle }: { cycle: CycleOverview | null }) {
  const todayStr = cycle?.today ?? new Date().toISOString().slice(0, 10);
  const todayDayNum = Number(todayStr.slice(8, 10)) || new Date().getDate();
  const [y, m, d] = todayStr.split('-').map(Number);

  const periodSet = new Set<string>();
  const fertileSet = new Set<string>();
  if (cycle) {
    for (const p of cycle.periods) {
      const start = new Date(`${p.start}T00:00:00Z`).getTime();
      const end = new Date(`${(p.end ?? cycle.today)}T00:00:00Z`).getTime();
      for (let t = start; t <= end; t += 86_400_000) {
        periodSet.add(new Date(t).toISOString().slice(0, 10));
      }
    }
    for (const pred of cycle.predictions) {
      const fs = new Date(`${pred.fertileStart}T00:00:00Z`).getTime();
      const fe = new Date(`${pred.fertileEnd}T00:00:00Z`).getTime();
      for (let t = fs; t <= fe; t += 86_400_000) {
        fertileSet.add(new Date(t).toISOString().slice(0, 10));
      }
    }
  }

  // Build 21-day window (3 rows x 7 cols) starting 2 days before today.
  const rows: { iso: string; isToday: boolean; isPeriod: boolean; isFertile: boolean }[][] = [];
  for (let r = 0; r < 3; r++) {
    const row: { iso: string; isToday: boolean; isPeriod: boolean; isFertile: boolean }[] = [];
    for (let c = 0; c < 7; c++) {
      const idx = r * 7 + c - 2;
      const dt = new Date(Date.UTC(y || 2026, (m || 1) - 1, (d || 1) + idx));
      const iso = dt.toISOString().slice(0, 10);
      row.push({
        iso,
        isToday: iso === todayStr,
        isPeriod: periodSet.has(iso),
        isFertile: fertileSet.has(iso),
      });
    }
    rows.push(row);
  }

  return (
    <View style={miniStyles.cycleGrid}>
      {rows.map((row, ri) => (
        <View key={ri} style={miniStyles.cycleRow}>
          {row.map((cell) =>
            cell.isToday ? (
              <View key={cell.iso} style={miniStyles.cycleTodayDot}>
                <Text style={miniStyles.cycleTodayText}>{todayDayNum}</Text>
              </View>
            ) : (
              <View
                key={cell.iso}
                style={[
                  miniStyles.cycleDot,
                  {
                    backgroundColor: cell.isPeriod
                      ? '#F472B6'
                      : cell.isFertile
                        ? '#38BDF8'
                        : 'rgba(255,255,255,0.28)',
                  },
                ]}
              />
            ),
          )}
        </View>
      ))}
    </View>
  );
}

/** 3-color vertical tick bars visual for Emotional wellbeing Today card. */
function EmotionMiniBars({ tones }: { tones: readonly EmotionTone[] }) {
  const sample = tones.length > 0 ? tones.slice(-10) : (['neutral', 'neutral', 'pleasant', 'neutral', 'neutral'] as const);
  return (
    <View style={miniStyles.emoWrap}>
      {sample.map((tone, i) => {
        const color = tone === 'pleasant' ? '#FB923C' : tone === 'unpleasant' ? '#A855F7' : '#2DD4BF';
        const alignSelf = tone === 'pleasant' ? 'flex-start' : tone === 'unpleasant' ? 'flex-end' : 'center';
        return (
          <View key={i} style={miniStyles.emoSlot}>
            <View style={[miniStyles.emoTick, { backgroundColor: color, alignSelf }]} />
          </View>
        );
      })}
    </View>
  );
}

/**
 * Huawei Health-style `Today` screen (`src/app/index.tsx`).
 * - Hero: Big Steps + 3 Activity Rings (`Move`, `Exercise`, `Stand`) + 3 bottom columns (`Move`, `Exercise`, `Stand`)
 * - Customizable cards (`1/2` vs `Full` width, `S`/`M`/`L` height)
 * - Mini GPS route on `Exercise records`, 3-row dot matrix on `Cycle Calendar`, 3-color bars on `Emotional wellbeing`
 */
export function HuaweiTodayScreen() {
  const db = useSQLiteContext();
  const router = useRouter();
  const { fonts } = useTheme();
  const hw = useHwColors();
  const styles = useMemo(() => makeStyles(hw), [hw]);
  const locale = useLocale();
  const { linkState, device, battery, totals, watches, dataVersion, dataChanged, sync, connect } = useWatch();
  const { data } = useTodayData(dataVersion);
  const nightHrv = useNightHrvAvailability(dataVersion);
  const { goal: stepGoal } = useStepGoal();
  const live = useLiveHeartRate(isLinkUp(linkState));
  const nowMs = useNow(HERO_TICK_MS);
  const resting = useRestingToday(data?.dayStart ?? null, Math.floor(nowMs / 1000));
  const { prefs: todayCards } = useTodayCards();

  const [latestWorkout, setLatestWorkout] = useState<WorkoutRow | null>(null);
  const [latestRoute, setLatestRoute] = useState<RoutePt[]>([]);
  const [latestWeight, setLatestWeight] = useState<WeighIn | null>(null);
  const [latestSpo2, setLatestSpo2] = useState<number | null>(null);
  const [emotionTones, setEmotionTones] = useState<EmotionTone[]>([]);
  const [latestEmotionTs, setLatestEmotionTs] = useState<number | null>(null);
  const [cycle, setCycle] = useState<CycleOverview | null>(null);
  const [goals] = useState(() => HuaweiWear.getActivityGoals());
  const [shareOpen, setShareOpen] = useState(false);

  // Manual weight modal state
  const [weightModalOpen, setWeightModalOpen] = useState(false);
  const [weightInput, setWeightInput] = useState('');
  const [weightError, setWeightError] = useState<string | null>(null);
  const [savingWeight, setSavingWeight] = useState(false);

  const loadExtras = useCallback(() => {
    const dayStart = startOfLocalDay(Math.floor(Date.now() / 1000));
    return Promise.all([
      listWorkouts(db),
      latestWeighIn(db),
      listMetricSince(db, 'spo2', dayStart - 30 * 86400),
      listMetricSince(db, 'emotion', dayStart - 7 * 86400),
      HuaweiWear.getCycle().catch(() => null),
    ]).then(async ([workouts, weight, spo2Rows, emoRows, cycleData]) => {
      const latest = workouts[0] ?? null;
      setLatestWorkout(latest);
      setLatestWeight(weight);
      setLatestSpo2(spo2Rows[spo2Rows.length - 1]?.value ?? null);
      setCycle(cycleData);
      if (emoRows.length > 0) {
        setEmotionTones(emoRows.slice(-12).map((r) => classifyEmotion(r.value)));
        setLatestEmotionTs(emoRows[emoRows.length - 1]!.ts);
      } else {
        setEmotionTones([]);
        setLatestEmotionTs(null);
      }
      if (latest) {
        try {
          const rawPts = await db.getAllAsync<RoutePt>(
            'SELECT lat, lon FROM workout_points WHERE workout_id = ? AND lat IS NOT NULL AND lon IS NOT NULL ORDER BY ts',
            latest.id,
          );
          const valid = rawPts.filter(
            (p) => Number.isFinite(p.lat) && Number.isFinite(p.lon) && !(p.lat === 0 && p.lon === 0) && !(p.lat === 90 && p.lon === -80),
          );
          setLatestRoute(
            valid.length <= 240
              ? valid
              : Array.from({ length: 240 }, (_, i) => valid[Math.round((i * (valid.length - 1)) / 239)]!),
          );
        } catch {
          setLatestRoute([]);
        }
      } else {
        setLatestRoute([]);
      }
    });
  }, [db]);

  useFocusEffect(
    useCallback(() => {
      let alive = true;
      loadExtras().catch(() => {
        if (!alive) return;
      });
      return () => {
        alive = false;
      };
    }, [loadExtras, dataVersion]),
  );

  const openWeightModal = () => {
    setWeightInput(latestWeight ? latestWeight.weightKg.toFixed(1) : '');
    setWeightError(null);
    setWeightModalOpen(true);
  };

  const saveManualWeight = async () => {
    const parsed = Number(weightInput.replace(',', '.').trim());
    if (!Number.isFinite(parsed) || parsed < 20 || parsed > 300) {
      setWeightError('Enter a valid weight between 20 and 300 kg.');
      return;
    }
    setWeightError(null);
    setSavingWeight(true);
    try {
      await insertWeighIn(db, {
        scaleId: 'manual',
        takenAt: Math.floor(Date.now() / 1000),
        reading: { weightKg: Math.round(parsed * 10) / 10 },
        reported: null,
        estimate: null,
        rogoState: 'skipped',
      });
      await loadExtras();
      dataChanged();
      setWeightModalOpen(false);
    } catch (e) {
      setWeightError(e instanceof Error ? e.message : String(e));
    } finally {
      setSavingWeight(false);
    }
  };

  const view = useMemo(() => {
    if (!data) return null;
    const watchTotals = ownTotalsOf(totals, watches, data.dayStart);
    const dayTotals = watchTotals ?? sumTotals(data.samples);
    const sleep = lastSleepSession(data.sleep);
    const sleepScore = sleep ? scoreFor(sleep.start, sleep.end, data.sleepScores) : null;
    const heart = heartRateStats(data.samples);
    const spo2Sample = [...data.samples].reverse().find((s) => s.spo2 !== null && s.spo2 > 0)?.spo2 ?? null;
    // Active stand hours: count distinct local clock hours today that recorded movement/steps.
    const activeHours = new Set<number>();
    for (const s of data.samples) {
      if (s.steps > 0) {
        activeHours.add(new Date(s.timestamp * 1000).getHours());
      }
    }
    return { dayTotals, sleep, sleepScore, heart, spo2Sample, standHours: activeHours.size };
  }, [data, totals, watches]);

  const dateLine = useMemo(() => {
    try {
      return new Intl.DateTimeFormat(INTL_TAG[getLocale()], {
        weekday: 'long',
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      }).format(new Date(nowMs));
    } catch {
      return new Date(nowMs).toDateString();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [Math.floor(nowMs / 60_000), locale]);

  const heartReading = pickHeartReading(live, data?.latestHeart ?? null, nowMs);
  const steps = view?.dayTotals.steps ?? 0;
  const activeKcal = view?.dayTotals.calories ?? 0;
  const totalKcal = resting ? activeKcal + resting.kcal : activeKcal;
  const calGoal = Math.max(100, goals.calories);
  const exMin = latestWorkout && latestWorkout.start >= (data?.dayStart ?? 0) ? Math.round(latestWorkout.duration / 60) : 0;
  const exGoal = Math.max(10, goals.exerciseMinutes);
  const standHours = view?.standHours ?? 0;
  const standGoal = Math.max(1, goals.standHours || 12);
  const spo2Value = view?.spo2Sample ?? latestSpo2;

  const canSync = linkState === 'connected' && device !== null;
  const syncing = linkState === 'syncing';
  const rememberedWatch = watches[0] ?? null;
  const targetAddress = device?.address ?? rememberedWatch?.address ?? null;
  const baseWatchName = device
    ? shownName(activeWatchName(device, watches))
    : rememberedWatch
      ? shownName(rememberedWatch.alias?.trim() || rememberedWatch.name || rememberedWatch.address)
      : null;
  const watchTitle = baseWatchName
    ? isLinkUp(linkState)
      ? baseWatchName
      : `${baseWatchName} (Disconnect)`
    : 'No device paired';

  // Dominant emotion label for Today card
  const dominantEmotion = useMemo(() => {
    if (emotionTones.length === 0) return 'Neutral';
    const counts: Record<EmotionTone, number> = { pleasant: 0, neutral: 0, unpleasant: 0 };
    for (const t of emotionTones) counts[t]++;
    if (counts.pleasant >= counts.neutral && counts.pleasant >= counts.unpleasant) return 'Pleasant';
    if (counts.unpleasant > counts.neutral && counts.unpleasant > counts.pleasant) return 'Unpleasant';
    return 'Neutral';
  }, [emotionTones]);

  // Cycle status label
  const cycleSubtitle = useMemo(() => {
    if (!cycle) return 'Tap to log cycle';
    const ongoing = cycle.periods.find((p) => p.end === null || p.end >= cycle.today);
    if (ongoing) {
      const startMs = new Date(`${ongoing.start}T00:00:00Z`).getTime();
      const todayMs = new Date(`${cycle.today}T00:00:00Z`).getTime();
      const dayNum = Math.max(1, Math.round((todayMs - startMs) / 86_400_000) + 1);
      return `Period day ${dayNum}`;
    }
    const next = cycle.predictions[0];
    if (next) {
      const diff = Math.round((new Date(`${next.start}T00:00:00Z`).getTime() - new Date(`${cycle.today}T00:00:00Z`).getTime()) / 86_400_000);
      if (diff > 0) return `Next in ${diff} d`;
      if (diff === 0) return 'Period due today';
      return `${Math.abs(diff)} d late`;
    }
    return 'Log period dates';
  }, [cycle]);

  const shortDateTag = (tsSec: number) => {
    const dt = new Date(tsSec * 1000);
    return `${dt.getMonth() + 1}/${dt.getDate()}`;
  };

  const renderCard = (id: TodayCardId, half: boolean, minHeight: number): ReactNode => {
    const height: CardHeight = heightTierOf(minHeight);
    const cardStyle: ViewStyle[] = [
      ...(half ? [styles.gridCard] : []),
      { minHeight, justifyContent: 'space-between' as const },
    ];

    switch (id) {
      case 'reports':
        return (
          <HwCard
            onPress={() => openCrossTab(router, '/reports', '/')}
            style={[styles.reportBanner, ...cardStyle]}>
            <View style={styles.bannerIcon}>
              <Ionicons name="bar-chart" size={20} color={HW.primary} />
            </View>
            <View style={styles.bannerText}>
              <Text style={[styles.cardTitle, { fontFamily: fonts.bold }]}>Weekly & Monthly Reports</Text>
              <Text style={[styles.subStat, { fontFamily: fonts.regular }]}>
                Steps, exercise time & custom range
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={HW.textMuted} />
          </HwCard>
        );
      case 'heart':
        return (
          <HwCard onPress={() => router.push('/heart')} style={cardStyle}>
            <View style={styles.cardHeadRow}>
              <View style={styles.cardTitleGroup}>
                <Ionicons name="heart" size={16} color={HW.accentPink} />
                <Text style={[styles.cardLabel, { fontFamily: fonts.bold }]}>Heart</Text>
              </View>
              <Ionicons name="chevron-forward" size={15} color={HW.textMuted} />
            </View>
            <View style={styles.bigMetricRow}>
              <Text style={[styles.bigNum, { fontFamily: fonts.numeral }]}>
                {heartReading ? String(heartReading.bpm) : '--'}
              </Text>
              <Text style={[styles.unitSmall, { fontFamily: fonts.medium }]}>bpm</Text>
            </View>
            <Text numberOfLines={1} style={[styles.subStat, { fontFamily: fonts.regular }]}>
              {view?.heart
                ? `${view.heart.min}–${view.heart.max} bpm · ${formatClock(view.heart.latest.timestamp)}`
                : heartReading
                  ? formatClock(heartReading.timestamp)
                  : 'No data today'}
            </Text>
          </HwCard>
        );
      case 'sleep':
        return (
          <HwCard onPress={() => router.push('/sleep')} style={cardStyle}>
            <View style={styles.cardHeadRow}>
              <View style={styles.cardTitleGroup}>
                <Ionicons name="moon" size={16} color={HW.secondary} />
                <Text style={[styles.cardLabel, { fontFamily: fonts.bold }]}>Sleep</Text>
              </View>
              <Ionicons name="chevron-forward" size={15} color={HW.textMuted} />
            </View>
            <View style={styles.bigMetricRow}>
              <Text style={[styles.bigNum, { fontFamily: fonts.numeral }]}>
                {view?.sleep ? formatHoursMins(view.sleep.dayAsleepSeconds).label : '--'}
              </Text>
            </View>
            <Text numberOfLines={1} style={[styles.subStat, { fontFamily: fonts.regular }]}>
              {view?.sleepScore
                ? `Score ${view.sleepScore.score}`
                : view?.sleep
                  ? `${formatClock(view.sleep.start)} – ${formatClock(view.sleep.end)}`
                  : 'Tap to add or sync'}
            </Text>
          </HwCard>
        );
      case 'spo2':
        return (
          <HwCard onPress={() => router.push('/spo2')} style={cardStyle}>
            <View style={styles.cardHeadRow}>
              <View style={styles.cardTitleGroup}>
                <Ionicons name="water" size={16} color={HW.accentSky} />
                <Text style={[styles.cardLabel, { fontFamily: fonts.bold }]}>SpO₂</Text>
              </View>
              <Ionicons name="chevron-forward" size={15} color={HW.textMuted} />
            </View>
            <View style={styles.bigMetricRow}>
              <Text style={[styles.bigNum, { fontFamily: fonts.numeral }]}>
                {spo2Value !== null ? String(Math.round(spo2Value)) : '--'}
              </Text>
              <Text style={[styles.unitSmall, { fontFamily: fonts.medium }]}>%</Text>
            </View>
            <Text numberOfLines={1} style={[styles.subStat, { fontFamily: fonts.regular }]}>
              {spo2Value !== null ? 'Blood oxygen' : 'No SpO₂ recorded'}
            </Text>
          </HwCard>
        );
      case 'weight':
        return (
          <HwCard onPress={openWeightModal} style={cardStyle}>
            <View style={styles.cardHeadRow}>
              <View style={styles.cardTitleGroup}>
                <Ionicons name="scale-outline" size={16} color={HW.tertiary} />
                <Text style={[styles.cardLabel, { fontFamily: fonts.bold }]}>Weight</Text>
              </View>
              <Ionicons name="add-circle-outline" size={16} color={HW.primary} />
            </View>
            <View style={styles.bigMetricRow}>
              <Text style={[styles.bigNum, { fontFamily: fonts.numeral }]}>
                {latestWeight ? latestWeight.weightKg.toFixed(1) : '--'}
              </Text>
              <Text style={[styles.unitSmall, { fontFamily: fonts.medium }]}>kg</Text>
            </View>
            <Text numberOfLines={1} style={[styles.subStat, { fontFamily: fonts.regular }]}>
              {latestWeight ? formatDateTime(latestWeight.takenAt) : 'Tap to input weight'}
            </Text>
          </HwCard>
        );
      case 'workouts':
        return (
          <HwCard
            onPress={() =>
              latestWorkout
                ? openCrossTab(router, { pathname: '/workouts/[id]', params: { id: String(latestWorkout.id) } }, '/')
                : openCrossTab(router, '/workouts/records', '/')
            }
            style={cardStyle}>
            <View style={styles.cardHeadRow}>
              <Text numberOfLines={1} style={[styles.cardLabel, { fontFamily: fonts.bold }]}>
                Exercise records
              </Text>
              <PressableScale onPress={() => openCrossTab(router, '/workouts/records', '/')} style={styles.allLink}>
                <Ionicons name="chevron-forward" size={15} color={HW.textMuted} />
              </PressableScale>
            </View>
            {latestWorkout ? (
              <>
                <View style={styles.bigMetricRow}>
                  <Text style={[styles.bigNum, { fontFamily: fonts.numeral }]}>
                    {latestWorkout.distance > 0
                      ? (latestWorkout.distance / 1000).toFixed(2)
                      : formatElapsed(latestWorkout.duration)}
                  </Text>
                  {latestWorkout.distance > 0 ? (
                    <Text style={[styles.unitSmall, { fontFamily: fonts.medium }]}>km</Text>
                  ) : null}
                </View>
                {height !== 'compact' ? <MiniRoutePreview points={latestRoute} /> : null}
                <Text numberOfLines={1} style={[styles.subStat, { fontFamily: fonts.regular }]}>
                  {shortDateTag(latestWorkout.start)} · {sportLabel(latestWorkout.sportName)}
                </Text>
              </>
            ) : (
              <Text style={[styles.subStat, { fontFamily: fonts.regular }]}>
                No workouts recorded yet.
              </Text>
            )}
          </HwCard>
        );
      case 'emotion':
        return (
          <HwCard onPress={() => router.push('/stress')} style={cardStyle}>
            <View style={styles.cardHeadRow}>
              <View style={styles.cardTitleGroup}>
                <Ionicons name="happy-outline" size={16} color="#2DD4BF" />
                <Text numberOfLines={1} style={[styles.cardLabel, { fontFamily: fonts.bold }]}>
                  Emotional wellbeing
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={15} color={HW.textMuted} />
            </View>
            <Text style={[styles.bigNum, { fontFamily: fonts.bold, fontSize: 22 }]}>{dominantEmotion}</Text>
            {height !== 'compact' ? <EmotionMiniBars tones={emotionTones} /> : null}
            <Text numberOfLines={1} style={[styles.subStat, { fontFamily: fonts.regular }]}>
              {latestEmotionTs ? shortDateTag(latestEmotionTs) : 'Tap to view emotion & stress'}
            </Text>
          </HwCard>
        );
      case 'cycle':
        return (
          <HwCard onPress={() => openCrossTab(router, '/settings/cycle', '/')} style={cardStyle}>
            <View style={styles.cardHeadRow}>
              <View style={styles.cardTitleGroup}>
                <Ionicons name="flower-outline" size={16} color="#F472B6" />
                <Text numberOfLines={1} style={[styles.cardLabel, { fontFamily: fonts.bold }]}>
                  Cycle Calendar
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={15} color={HW.textMuted} />
            </View>
            <Text numberOfLines={1} style={[styles.cycleSub, { fontFamily: fonts.bold }]}>
              {cycleSubtitle}
            </Text>
            {height !== 'compact' ? <CycleDotMatrix cycle={cycle} /> : null}
            <Text numberOfLines={1} style={[styles.subStat, { fontFamily: fonts.regular }]}>
              {shortDateTag(Math.floor(nowMs / 1000))}
            </Text>
          </HwCard>
        );
      case 'hrv':
        return (
          <HwCard onPress={() => router.push(nightHrv ? '/hrv' : '/readiness')} style={cardStyle}>
            <View style={styles.cardHeadRow}>
              <View style={styles.cardTitleGroup}>
                <Ionicons name="pulse-outline" size={16} color={HW.tertiary} />
                <Text style={[styles.cardLabel, { fontFamily: fonts.bold }]}>
                  {nightHrv ? 'HRV & Recovery' : 'Readiness'}
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={15} color={HW.textMuted} />
            </View>
            <Text style={[styles.subStat, { fontFamily: fonts.regular }]}>Daily check</Text>
          </HwCard>
        );
    }
  };

  // Group consecutive half-width cards into a responsive 2-column grid while respecting custom per-card widths.
  const visibleOrdered = useMemo(() => {
    const hiddenSet = new Set(todayCards.hidden);
    return todayCards.order.filter((id) => !hiddenSet.has(id));
  }, [todayCards]);

  const cardBlocks = useMemo(() => {
    const blocks: { kind: 'full' | 'grid'; ids: TodayCardId[] }[] = [];
    for (const id of visibleOrdered) {
      const sz = getCardSize(todayCards, id);
      if (sz.span === 'half') {
        const last = blocks[blocks.length - 1];
        if (last && last.kind === 'grid') last.ids.push(id);
        else blocks.push({ kind: 'grid', ids: [id] });
      } else {
        blocks.push({ kind: 'full', ids: [id] });
      }
    }
    return blocks;
  }, [visibleOrdered, todayCards]);

  return (
    <HwScreen
      refreshing={syncing}
      onRefresh={() => void sync()}
      refreshEnabled={canSync}
      padBottom={24}>
      <View style={styles.titleWrap}>
        <HwHeader
          title="Today"
          right={
            <View style={styles.headerRight}>
              <PressableScale
                accessibilityRole="button"
                accessibilityLabel="Share Today stats"
                onPress={() => setShareOpen(true)}
                style={styles.iconBtn}>
                <Ionicons name="share-outline" size={19} color={HW.text} />
              </PressableScale>
              <PressableScale
                accessibilityRole="button"
                accessibilityLabel="Watch status"
                onPress={() => router.push('/watch')}
                style={styles.watchBadge}>
                <View style={[styles.dot, { backgroundColor: isLinkUp(linkState) ? HW.accentGreen : HW.textMuted }]} />
                <Text numberOfLines={1} style={[styles.watchBadgeText, { fontFamily: fonts.medium }]}>
                  {isLinkUp(linkState) ? (battery !== null ? `${battery}%` : 'Connected') : 'Devices'}
                </Text>
              </PressableScale>
              <PressableScale
                accessibilityRole="button"
                accessibilityLabel="Settings"
                onPress={() => openCrossTab(router, '/settings/app-settings', '/')}
                style={styles.iconBtn}>
                <Ionicons name="settings-outline" size={20} color={HW.text} />
              </PressableScale>
            </View>
          }
        />
        <Text style={[styles.dateSub, { fontFamily: fonts.medium }]}>{dateLine}</Text>
      </View>

      {/* Device strip */}
      <PressableScale
        accessibilityRole="button"
        onPress={() => {
          if (canSync) void sync();
          else if (targetAddress) void connect(targetAddress);
          else router.push('/watch');
        }}
        style={styles.deviceStrip}>
        <Ionicons name="watch-outline" size={16} color={isLinkUp(linkState) ? HW.tertiary : HW.textMuted} />
        <Text numberOfLines={1} style={[styles.deviceStripText, { fontFamily: fonts.medium }]}>
          {watchTitle} {syncing ? '· Syncing…' : canSync ? '· Tap to sync' : targetAddress ? '· Tap to connect' : ''}
        </Text>
        <Ionicons name={canSync ? 'sync' : 'chevron-forward'} size={15} color={HW.textMuted} />
      </PressableScale>

      {/* Hero Activity Rings Card: Big Steps (left) + 3 Rings strictly for Move / Exercise / Stand */}
      <HwCard style={styles.heroCard}>
        <View style={styles.heroTop}>
          <PressableScale style={styles.heroStepsCol} onPress={() => router.push('/steps')}>
            <View style={styles.stepsLabelRow}>
              <Ionicons name="footsteps" size={16} color={HW.primary} />
              <Text style={[styles.cardLabel, { fontFamily: fonts.medium }]}>Steps</Text>
            </View>
            <View style={styles.stepsNumRow}>
              <Text style={[styles.heroStepsVal, { fontFamily: fonts.numeral }]}>{formatCount(steps)}</Text>
              <Text style={[styles.heroStepsGoal, { fontFamily: fonts.regular }]}>
                /{formatCount(stepGoal)}
              </Text>
            </View>
            <Text style={[styles.subStat, { fontFamily: fonts.regular }]}>
              {formatDistance(view?.dayTotals.distance ?? 0)}
            </Text>
          </PressableScale>

          <HwTripleRing
            size={108}
            rings={[
              { progress: activeKcal / calGoal, color: HW.accentPink },
              { progress: exMin / exGoal, color: HW.accentYellow },
              { progress: standHours / standGoal, color: HW.accentSky },
            ]}
          />
        </View>

        <View style={styles.ringLegend}>
          <View style={styles.legendCell}>
            <View style={styles.legendHead}>
              <View style={[styles.legendDot, { backgroundColor: HW.accentPink }]} />
              <Text style={[styles.legendLabel, { fontFamily: fonts.regular }]}>Move</Text>
            </View>
            <Text style={[styles.legendVal, { fontFamily: fonts.bold }]}>
              {formatCount(totalKcal)} <Text style={styles.unitSmall}>kcal</Text>
            </Text>
          </View>
          <View style={styles.legendCell}>
            <View style={styles.legendHead}>
              <View style={[styles.legendDot, { backgroundColor: HW.accentYellow }]} />
              <Text style={[styles.legendLabel, { fontFamily: fonts.regular }]}>Exercise</Text>
            </View>
            <Text style={[styles.legendVal, { fontFamily: fonts.bold }]}>
              {exMin} <Text style={styles.unitSmall}>/{exGoal} min</Text>
            </Text>
          </View>
          <View style={styles.legendCell}>
            <View style={styles.legendHead}>
              <View style={[styles.legendDot, { backgroundColor: HW.accentSky }]} />
              <Text style={[styles.legendLabel, { fontFamily: fonts.regular }]}>Stand</Text>
            </View>
            <Text style={[styles.legendVal, { fontFamily: fonts.bold }]}>
              {standHours} <Text style={styles.unitSmall}>/{standGoal} h</Text>
            </Text>
          </View>
        </View>
      </HwCard>

      {/* Customizable ordered & sized cards */}
      {cardBlocks.map((block, idx) =>
        block.kind === 'grid' ? (
          <View key={`grid-${idx}`} style={styles.grid}>
            {block.ids.map((id) => (
              <Fragment key={id}>{renderCard(id, true, resolveCardHeightPx(getCardSize(todayCards, id)))}</Fragment>
            ))}
          </View>
        ) : (
          <Fragment key={block.ids[0]}>
            {renderCard(block.ids[0], false, resolveCardHeightPx(getCardSize(todayCards, block.ids[0])))}
          </Fragment>
        ),
      )}

      {/* Edit Cards button */}
      <HwPrimaryButton
        label="Edit cards"
        icon="options-outline"
        secondary
        onPress={() => router.push('/home-cards')}
      />

      {/* Manual Weight Input Modal */}
      <HwModal visible={weightModalOpen} title="Log weight" onClose={() => setWeightModalOpen(false)}>
        <Text style={[styles.subStat, { fontFamily: fonts.regular }]}>
          Enter your current weight in kilograms (kg).
        </Text>
        <TextInput
          value={weightInput}
          onChangeText={setWeightInput}
          placeholder="65.0"
          placeholderTextColor={HW.textMuted}
          keyboardType="decimal-pad"
          autoFocus
          style={[styles.weightInput, { fontFamily: fonts.numeral }]}
        />
        {weightError ? <Text style={styles.errorText}>{weightError}</Text> : null}
        <HwPrimaryButton
          label="Save weight"
          icon="checkmark"
          loading={savingWeight}
          onPress={() => void saveManualWeight()}
        />
      </HwModal>

      {/* Share Today Stats Modal */}
      <HuaweiTodayShareModal
        visible={shareOpen}
        onClose={() => setShareOpen(false)}
        stats={{
          dateLabel: dateLine,
          steps,
          stepGoal,
          distanceM: view?.dayTotals.distance ?? 0,
          calories: totalKcal,
          calGoal,
          exerciseMin: exMin,
          exerciseGoal: exGoal,
          standHours,
          standGoal,
          heartBpm: heartReading?.bpm ?? null,
          sleepSec: view?.sleep?.dayAsleepSeconds ?? null,
          spo2: spo2Value,
          weightKg: latestWeight?.weightKg ?? null,
        }}
      />
    </HwScreen>
  );
}

const miniStyles = StyleSheet.create({
  routeWrap: { alignItems: 'center', justifyContent: 'center', paddingVertical: 4 },
  emptyRoute: { height: 74, alignItems: 'center', justifyContent: 'center', opacity: 0.5 },
  cycleGrid: { gap: 7, paddingVertical: 8, alignItems: 'center' },
  cycleRow: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  cycleDot: { width: 9, height: 9, borderRadius: 5 },
  cycleTodayDot: {
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: '#FDE2E4',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cycleTodayText: { color: '#BE185D', fontSize: 9, fontWeight: '700' },
  emoWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    height: 76,
    paddingHorizontal: 6,
    paddingVertical: 6,
  },
  emoSlot: { flex: 1, height: '100%', alignItems: 'center', justifyContent: 'center' },
  emoTick: { width: 4, height: 22, borderRadius: 2 },
});

function makeStyles(hw: HwPalette) {
  return StyleSheet.create({
  titleWrap: { gap: 0 },
  dateSub: { color: hw.textMuted, fontSize: 13, lineHeight: 18, marginTop: -4, marginBottom: 4 },
  headerRight: { flexDirection: 'row', alignItems: 'center', gap: HW_SPACE.sm },
  watchBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: hw.surfaceCard,
    borderRadius: HW_RADIUS.pill,
    paddingHorizontal: 11,
    paddingVertical: 6,
  },
  dot: { width: 7, height: 7, borderRadius: 4 },
  watchBadgeText: { color: hw.text, fontSize: 12, lineHeight: 16 },
  iconBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: hw.surfaceCard,
    alignItems: 'center',
    justifyContent: 'center',
  },
  deviceStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: HW_SPACE.sm,
    backgroundColor: hw.surfaceLow,
    borderRadius: HW_RADIUS.pill,
    paddingHorizontal: 14,
    paddingVertical: 9,
  },
  deviceStripText: { flex: 1, color: hw.textMuted, fontSize: 12, lineHeight: 16 },
  heroCard: { padding: HW_SPACE.xl, gap: HW_SPACE.lg },
  heroTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  heroStepsCol: { flex: 1, gap: 4 },
  stepsLabelRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  stepsNumRow: { flexDirection: 'row', alignItems: 'baseline', gap: 4 },
  heroStepsVal: { color: hw.text, fontSize: 38, lineHeight: 42, fontVariant: ['tabular-nums'] },
  heroStepsGoal: { color: hw.textMuted, fontSize: 14, lineHeight: 18 },
  ringLegend: {
    flexDirection: 'row',
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: hw.outlineVariant,
    paddingTop: HW_SPACE.md,
    gap: HW_SPACE.sm,
  },
  legendCell: { flex: 1, gap: 3 },
  legendHead: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  legendDot: { width: 7, height: 7, borderRadius: 4 },
  legendLabel: { color: hw.textMuted, fontSize: 11, lineHeight: 14 },
  legendVal: { color: hw.text, fontSize: 15, lineHeight: 20, fontVariant: ['tabular-nums'] },
  unitSmall: { color: hw.textMuted, fontSize: 12, lineHeight: 16 },
  reportBanner: { flexDirection: 'row', alignItems: 'center', gap: HW_SPACE.md },
  bannerIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: 'rgba(249,105,40,0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  bannerText: { flex: 1, gap: 2 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: HW_SPACE.md },
  gridCard: { width: '47%', flexGrow: 1, minWidth: 148, gap: 6 },
  cardHeadRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 4 },
  cardTitleGroup: { flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1 },
  cardLabel: { color: hw.text, fontSize: 14, lineHeight: 18, flexShrink: 1 },
  cardTitle: { color: hw.text, fontSize: 15, lineHeight: 20 },
  bigMetricRow: { flexDirection: 'row', alignItems: 'baseline', gap: 4, marginTop: 2 },
  bigNum: { color: hw.text, fontSize: 26, lineHeight: 30, fontVariant: ['tabular-nums'] },
  cycleSub: { color: hw.text, fontSize: 15, lineHeight: 20 },
  subStat: { color: hw.textMuted, fontSize: 12, lineHeight: 16 },
  allLink: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  weightInput: {
    backgroundColor: hw.surfaceCard,
    color: hw.text,
    borderRadius: HW_RADIUS.md,
    borderWidth: 1,
    borderColor: hw.outlineVariant,
    paddingHorizontal: HW_SPACE.lg,
    paddingVertical: 14,
    fontSize: 24,
    textAlign: 'center',
  },
  errorText: { color: hw.error, fontSize: 13, lineHeight: 18 },
});
}
