import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { Fragment, useCallback, useMemo, useState, type ReactNode } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';

import { PressableScale } from '@/components/PressableScale';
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
import { HuaweiWear } from '@/wear';

import { HwCard, HwHeader, HwModal, HwPrimaryButton, HwScreen, HwTripleRing } from './components';
import { HuaweiTodayShareModal } from './HuaweiTodayShareModal';
import { useTodayCards, type TodayCardId } from './todayCardsStore';
import { formatHoursMins, HW, HW_RADIUS, HW_SPACE } from './tokens';

const HERO_TICK_MS = 5_000;
const HALF_CARDS = new Set<TodayCardId>(['heart', 'sleep', 'spo2', 'weight', 'stress', 'hrv']);

/**
 * Huawei Health-style `Today` screen (`src/app/index.tsx`).
 * Displays weekday + full date, customizable cards, manual weight input, and Today share card/sticker.
 */
export function HuaweiTodayScreen() {
  const db = useSQLiteContext();
  const router = useRouter();
  const { fonts } = useTheme();
  const locale = useLocale();
  const { linkState, device, battery, totals, watches, dataVersion, dataChanged, sync } = useWatch();
  const { data } = useTodayData(dataVersion);
  const nightHrv = useNightHrvAvailability(dataVersion);
  const { goal: stepGoal } = useStepGoal();
  const live = useLiveHeartRate(isLinkUp(linkState));
  const nowMs = useNow(HERO_TICK_MS);
  const resting = useRestingToday(data?.dayStart ?? null, Math.floor(nowMs / 1000));
  const { prefs: todayCards } = useTodayCards();

  const [latestWorkout, setLatestWorkout] = useState<WorkoutRow | null>(null);
  const [latestWeight, setLatestWeight] = useState<WeighIn | null>(null);
  const [latestSpo2, setLatestSpo2] = useState<number | null>(null);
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
    ]).then(([workouts, weight, spo2Rows]) => {
      setLatestWorkout(workouts[0] ?? null);
      setLatestWeight(weight);
      setLatestSpo2(spo2Rows[spo2Rows.length - 1]?.value ?? null);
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
    return { dayTotals, sleep, sleepScore, heart, spo2Sample };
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
  const spo2Value = view?.spo2Sample ?? latestSpo2;
  const canSync = linkState === 'connected' && device !== null;
  const syncing = linkState === 'syncing';
  const watchTitle = device ? shownName(activeWatchName(device, watches)) : 'No device connected';

  const renderCard = (id: TodayCardId, half: boolean): ReactNode => {
    switch (id) {
      case 'reports':
        return (
          <HwCard onPress={() => router.push('/reports')} style={styles.reportBanner}>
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
          <HwCard onPress={() => router.push('/heart')} style={half ? styles.gridCard : undefined}>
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
          <HwCard onPress={() => router.push('/sleep')} style={half ? styles.gridCard : undefined}>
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
          <HwCard onPress={() => router.push('/spo2')} style={half ? styles.gridCard : undefined}>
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
          <HwCard onPress={openWeightModal} style={half ? styles.gridCard : undefined}>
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
                ? router.push({ pathname: '/workouts/[id]', params: { id: String(latestWorkout.id) } })
                : router.push('/workouts/records')
            }>
            <View style={styles.cardHeadRow}>
              <View style={styles.cardTitleGroup}>
                <Ionicons name="fitness" size={18} color={HW.primary} />
                <Text style={[styles.cardTitle, { fontFamily: fonts.bold }]}>Exercise records</Text>
              </View>
              <PressableScale onPress={() => router.push('/workouts/records')} style={styles.allLink}>
                <Text style={[styles.allLinkText, { fontFamily: fonts.medium }]}>All</Text>
                <Ionicons name="chevron-forward" size={15} color={HW.primary} />
              </PressableScale>
            </View>
            {latestWorkout ? (
              <View style={styles.workoutSnippet}>
                <View style={styles.workoutLeft}>
                  <Text style={[styles.workoutTitle, { fontFamily: fonts.bold }]}>
                    {sportLabel(latestWorkout.sportName)}
                  </Text>
                  <Text style={[styles.subStat, { fontFamily: fonts.regular }]}>
                    {formatDateTime(latestWorkout.start)}
                  </Text>
                </View>
                <View style={styles.workoutRight}>
                  <Text style={[styles.workoutDist, { fontFamily: fonts.numeral }]}>
                    {latestWorkout.distance > 0
                      ? formatDistance(latestWorkout.distance)
                      : formatElapsed(latestWorkout.duration)}
                  </Text>
                  <Text style={[styles.subStat, { fontFamily: fonts.regular }]}>
                    {formatElapsed(latestWorkout.duration)}
                    {latestWorkout.calories > 0 ? ` · ${latestWorkout.calories} kcal` : ''}
                  </Text>
                </View>
              </View>
            ) : (
              <Text style={[styles.subStat, { fontFamily: fonts.regular }]}>
                No workouts recorded yet. Start from your watch or the Exercise tab.
              </Text>
            )}
          </HwCard>
        );
      case 'stress':
        return (
          <HwCard onPress={() => router.push('/stress')} style={half ? styles.gridCard : undefined}>
            <View style={styles.cardHeadRow}>
              <View style={styles.cardTitleGroup}>
                <Ionicons name="happy-outline" size={16} color={HW.accentYellow} />
                <Text style={[styles.cardLabel, { fontFamily: fonts.bold }]}>Stress</Text>
              </View>
              <Ionicons name="chevron-forward" size={15} color={HW.textMuted} />
            </View>
            <Text style={[styles.subStat, { fontFamily: fonts.regular }]}>View levels</Text>
          </HwCard>
        );
      case 'hrv':
        return (
          <HwCard onPress={() => router.push(nightHrv ? '/hrv' : '/readiness')} style={half ? styles.gridCard : undefined}>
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

  // Group consecutive half-width cards into a responsive 2-column grid while preserving exact user order.
  const visibleOrdered = useMemo(() => {
    const hiddenSet = new Set(todayCards.hidden);
    return todayCards.order.filter((id) => !hiddenSet.has(id));
  }, [todayCards]);

  const cardBlocks = useMemo(() => {
    const blocks: { kind: 'full' | 'grid'; ids: TodayCardId[] }[] = [];
    for (const id of visibleOrdered) {
      if (HALF_CARDS.has(id)) {
        const last = blocks[blocks.length - 1];
        if (last && last.kind === 'grid') last.ids.push(id);
        else blocks.push({ kind: 'grid', ids: [id] });
      } else {
        blocks.push({ kind: 'full', ids: [id] });
      }
    }
    return blocks;
  }, [visibleOrdered]);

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
                onPress={() => router.push('/settings/app-settings')}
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
        onPress={() => (canSync ? void sync() : router.push('/watch'))}
        style={styles.deviceStrip}>
        <Ionicons name="watch-outline" size={16} color={isLinkUp(linkState) ? HW.tertiary : HW.textMuted} />
        <Text numberOfLines={1} style={[styles.deviceStripText, { fontFamily: fonts.medium }]}>
          {watchTitle} {syncing ? '· Syncing…' : canSync ? '· Tap to sync' : '· Tap to connect'}
        </Text>
        <Ionicons name={canSync ? 'sync' : 'chevron-forward'} size={15} color={HW.textMuted} />
      </PressableScale>

      {/* Hero Activity Rings Card (Steps / Move / Exercise) */}
      <HwCard style={styles.heroCard}>
        <View style={styles.heroTop}>
          <View style={styles.heroStepsCol}>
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
          </View>

          <HwTripleRing
            size={108}
            rings={[
              { progress: steps / Math.max(1, stepGoal), color: HW.primary },
              { progress: activeKcal / calGoal, color: HW.accentPink },
              { progress: exMin / exGoal, color: HW.tertiary },
            ]}
          />
        </View>

        <View style={styles.ringLegend}>
          <PressableScale style={styles.legendCell} onPress={() => router.push('/steps')}>
            <View style={styles.legendHead}>
              <View style={[styles.legendDot, { backgroundColor: HW.primary }]} />
              <Text style={[styles.legendLabel, { fontFamily: fonts.regular }]}>Steps</Text>
            </View>
            <Text style={[styles.legendVal, { fontFamily: fonts.bold }]}>{formatCount(steps)}</Text>
          </PressableScale>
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
              <View style={[styles.legendDot, { backgroundColor: HW.tertiary }]} />
              <Text style={[styles.legendLabel, { fontFamily: fonts.regular }]}>Exercise</Text>
            </View>
            <Text style={[styles.legendVal, { fontFamily: fonts.bold }]}>
              {exMin} <Text style={styles.unitSmall}>min</Text>
            </Text>
          </View>
        </View>
      </HwCard>

      {/* Customizable ordered cards */}
      {cardBlocks.map((block, idx) =>
        block.kind === 'grid' ? (
          <View key={`grid-${idx}`} style={styles.grid}>
            {block.ids.map((id) => (
              <Fragment key={id}>{renderCard(id, true)}</Fragment>
            ))}
          </View>
        ) : (
          <Fragment key={block.ids[0]}>{renderCard(block.ids[0], false)}</Fragment>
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
          heartBpm: heartReading?.bpm ?? null,
          sleepSec: view?.sleep?.dayAsleepSeconds ?? null,
          spo2: spo2Value,
          weightKg: latestWeight?.weightKg ?? null,
        }}
      />
    </HwScreen>
  );
}

const styles = StyleSheet.create({
  titleWrap: { gap: 0 },
  dateSub: { color: HW.textMuted, fontSize: 13, lineHeight: 18, marginTop: -4, marginBottom: 4 },
  headerRight: { flexDirection: 'row', alignItems: 'center', gap: HW_SPACE.sm },
  watchBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: HW.surfaceCard,
    borderRadius: HW_RADIUS.pill,
    paddingHorizontal: 11,
    paddingVertical: 6,
  },
  dot: { width: 7, height: 7, borderRadius: 4 },
  watchBadgeText: { color: HW.text, fontSize: 12, lineHeight: 16 },
  iconBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: HW.surfaceCard,
    alignItems: 'center',
    justifyContent: 'center',
  },
  deviceStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: HW_SPACE.sm,
    backgroundColor: HW.surfaceLow,
    borderRadius: HW_RADIUS.pill,
    paddingHorizontal: 14,
    paddingVertical: 9,
  },
  deviceStripText: { flex: 1, color: HW.textMuted, fontSize: 12, lineHeight: 16 },
  heroCard: { padding: HW_SPACE.xl, gap: HW_SPACE.lg },
  heroTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  heroStepsCol: { flex: 1, gap: 4 },
  stepsLabelRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  stepsNumRow: { flexDirection: 'row', alignItems: 'baseline', gap: 4 },
  heroStepsVal: { color: HW.text, fontSize: 38, lineHeight: 42, fontVariant: ['tabular-nums'] },
  heroStepsGoal: { color: HW.textMuted, fontSize: 14, lineHeight: 18 },
  ringLegend: {
    flexDirection: 'row',
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: HW.outlineVariant,
    paddingTop: HW_SPACE.md,
    gap: HW_SPACE.sm,
  },
  legendCell: { flex: 1, gap: 3 },
  legendHead: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  legendDot: { width: 7, height: 7, borderRadius: 4 },
  legendLabel: { color: HW.textMuted, fontSize: 11, lineHeight: 14 },
  legendVal: { color: HW.text, fontSize: 15, lineHeight: 20, fontVariant: ['tabular-nums'] },
  unitSmall: { color: HW.textMuted, fontSize: 12, lineHeight: 16 },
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
  cardHeadRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  cardTitleGroup: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  cardLabel: { color: HW.text, fontSize: 14, lineHeight: 18 },
  cardTitle: { color: HW.text, fontSize: 15, lineHeight: 20 },
  bigMetricRow: { flexDirection: 'row', alignItems: 'baseline', gap: 4, marginTop: 2 },
  bigNum: { color: HW.text, fontSize: 26, lineHeight: 30, fontVariant: ['tabular-nums'] },
  subStat: { color: HW.textMuted, fontSize: 12, lineHeight: 16 },
  allLink: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  allLinkText: { color: HW.primary, fontSize: 13, lineHeight: 18 },
  workoutSnippet: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 4,
    gap: HW_SPACE.md,
  },
  workoutLeft: { flex: 1, gap: 2 },
  workoutTitle: { color: HW.text, fontSize: 15, lineHeight: 20 },
  workoutRight: { alignItems: 'flex-end', gap: 2 },
  workoutDist: { color: HW.primary, fontSize: 17, lineHeight: 22, fontVariant: ['tabular-nums'] },
  weightInput: {
    backgroundColor: HW.surfaceCard,
    color: HW.text,
    borderRadius: HW_RADIUS.md,
    borderWidth: 1,
    borderColor: HW.outlineVariant,
    paddingHorizontal: HW_SPACE.lg,
    paddingVertical: 14,
    fontSize: 24,
    textAlign: 'center',
  },
  errorText: { color: HW.error, fontSize: 13, lineHeight: 18 },
});
