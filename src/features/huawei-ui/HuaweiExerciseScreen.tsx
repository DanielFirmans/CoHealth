import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { PressableScale } from '@/components/PressableScale';
import { listWorkouts, type WorkoutRow } from '@/db/queries';
import { OPEN_IN_STACK } from '@/components/navigation';
import { hasLive } from '@/features/record/liveRoute';
import { RecordingBanner } from '@/features/record/ui/RecordingBanner';
import { sportIcon } from '@/features/workouts/sportIcon';
import { sportLabel } from '@/features/workouts/sportLabel';
import { formatElapsed } from '@/features/workouts/summary';
import { formatDateTime, formatDistance } from '@/format';
import { useRecorder } from '@/state/RecorderProvider';
import { useWatch } from '@/state/WatchProvider';
import { useTheme } from '@/theme';

import { HwCard, HwListRow, HwPill, HwScreen, HwSectionTitle } from './components';
import { formatPacePrime, HW, HW_RADIUS, HW_SPACE } from './tokens';

type ExerciseKind = 'run' | 'ride' | 'walk' | 'treadmill' | 'strength';

const EXERCISE_TABS: readonly { key: ExerciseKind; label: string; icon: keyof typeof Ionicons.glyphMap }[] = [
  { key: 'run', label: 'Outdoor run', icon: 'walk' },
  { key: 'ride', label: 'Outdoor cycle', icon: 'bicycle' },
  { key: 'walk', label: 'Outdoor walk', icon: 'footsteps' },
  { key: 'treadmill', label: 'Indoor run', icon: 'fitness' },
  { key: 'strength', label: 'Workout', icon: 'barbell' },
];

function matchesTab(sportName: string, tab: ExerciseKind): boolean {
  const s = sportName.toLowerCase();
  if (tab === 'run') return s.includes('run') && !s.includes('indoor') && !s.includes('treadmill');
  if (tab === 'treadmill') return s.includes('indoor') || s.includes('treadmill');
  if (tab === 'ride') return s.includes('cycl') || s.includes('ride') || s.includes('bike');
  if (tab === 'walk') return s.includes('walk') || s.includes('hik');
  return s.includes('strength') || s.includes('workout') || s.includes('gym');
}

/** Huawei Health-style `Exercise` tab launcher (Tab 2 when `uiMode === 'huawei'`). */
export function HuaweiExerciseScreen() {
  const db = useSQLiteContext();
  const router = useRouter();
  const { fonts } = useTheme();
  const { dataVersion } = useWatch();
  const { snapshot } = useRecorder();
  const [selected, setSelected] = useState<ExerciseKind>('run');
  const [workouts, setWorkouts] = useState<WorkoutRow[]>([]);

  useFocusEffect(
    useCallback(() => {
      let alive = true;
      listWorkouts(db)
        .then((rows) => {
          if (alive) setWorkouts(rows);
        })
        .catch(() => {});
      return () => {
        alive = false;
      };
    }, [db, dataVersion]),
  );

  const filtered = useMemo(() => workouts.filter((w) => matchesTab(w.sportName, selected)), [workouts, selected]);
  const totalKm = useMemo(
    () => (filtered.reduce((sum, w) => sum + w.distance, 0) / 1000).toFixed(2),
    [filtered],
  );
  const activeTab = EXERCISE_TABS.find((t) => t.key === selected) ?? EXERCISE_TABS[0];

  const startExercise = () => {
    if (selected === 'strength') {
      router.push('/strength', OPEN_IN_STACK);
      return;
    }
    const sportParam = selected === 'walk' ? 'walk' : selected === 'ride' ? 'ride' : 'run';
    router.push({ pathname: '/workouts/record', params: { sport: sportParam } }, OPEN_IN_STACK);
  };

  return (
    <HwScreen padBottom={24}>
      {hasLive(snapshot.phase, snapshot.sport) ? <RecordingBanner /> : null}

      {/* Top Sport Tabs */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tabRow}>
        {EXERCISE_TABS.map((tab) => {
          const active = tab.key === selected;
          return (
            <PressableScale
              key={tab.key}
              accessibilityRole="tab"
              accessibilityState={{ selected: active }}
              onPress={() => setSelected(tab.key)}
              style={styles.tabItem}>
              <Text style={[styles.tabText, { color: active ? HW.text : HW.textMuted, fontFamily: active ? fonts.bold : fonts.medium }]}>
                {tab.label}
              </Text>
              {active ? <View style={styles.tabUnderline} /> : null}
            </PressableScale>
          );
        })}
      </ScrollView>

      {/* Cumulative Distance Card */}
      <HwCard onPress={() => router.push('/workouts/records')} style={styles.distCard}>
        <View style={styles.distLeft}>
          <Text style={[styles.distVal, { fontFamily: fonts.numeral }]}>
            {selected === 'strength' ? String(filtered.length) : totalKm}
          </Text>
          <Text style={[styles.distLabel, { fontFamily: fonts.regular }]}>
            {selected === 'strength' ? 'Total strength sessions' : `Total ${activeTab.label.toLowerCase()} (km)`}
          </Text>
        </View>
        <View style={styles.distRight}>
          <Text style={[styles.recordsLink, { fontFamily: fonts.medium }]}>Records</Text>
          <Ionicons name="chevron-forward" size={18} color={HW.textMuted} />
        </View>
      </HwCard>

      {/* Outdoor Map / Launch Hero */}
      <HwCard style={styles.launchCard}>
        <View style={styles.launchHead}>
          <View style={styles.launchBadge}>
            <Ionicons name={activeTab.icon} size={18} color={HW.primary} />
            <Text style={[styles.launchBadgeText, { fontFamily: fonts.bold }]}>{activeTab.label}</Text>
          </View>
          <View style={styles.quickActions}>
            <HwPill label="Route" onPress={() => router.push('/routes')} />
            <HwPill label="Goals" onPress={() => router.push('/settings/goals')} />
          </View>
        </View>

        <View style={styles.goZone}>
          <PressableScale
            accessibilityRole="button"
            accessibilityLabel={`Start ${activeTab.label}`}
            onPress={startExercise}
            scaleTo={0.94}
            style={styles.goButton}>
            <Text style={[styles.goText, { fontFamily: fonts.headline }]}>GO</Text>
          </PressableScale>
          <Text style={[styles.goHint, { fontFamily: fonts.regular }]}>
            {selected === 'strength'
              ? 'Log sets, reps & weight'
              : 'Tap GO to start on phone, or start from your watch'}
          </Text>
        </View>

        <View style={styles.subBar}>
          <PressableScale style={styles.subAction} onPress={() => router.push('/workouts/manual')}>
            <Ionicons name="add-circle-outline" size={18} color={HW.textMuted} />
            <Text style={[styles.subActionText, { fontFamily: fonts.medium }]}>Add record</Text>
          </PressableScale>
          <PressableScale style={styles.subAction} onPress={() => router.push('/workouts/records')}>
            <Ionicons name="list-outline" size={18} color={HW.textMuted} />
            <Text style={[styles.subActionText, { fontFamily: fonts.medium }]}>All records</Text>
          </PressableScale>
          <PressableScale style={styles.subAction} onPress={() => router.push('/settings/hr-zones')}>
            <Ionicons name="heart-outline" size={18} color={HW.textMuted} />
            <Text style={[styles.subActionText, { fontFamily: fonts.medium }]}>HR Zones</Text>
          </PressableScale>
        </View>
      </HwCard>

      {/* Recent Workouts */}
      <HwSectionTitle
        title="Recent activities"
        right={
          <PressableScale onPress={() => router.push('/workouts/records')}>
            <Text style={[styles.recordsLink, { fontFamily: fonts.medium }]}>See all</Text>
          </PressableScale>
        }
      />
      <HwCard>
        {workouts.length === 0 ? (
          <HwListRow
            first
            icon="fitness-outline"
            title="No workouts yet"
            subtitle="Sync your watch or tap GO above to record"
          />
        ) : (
          workouts.slice(0, 5).map((w, idx) => (
            <HwListRow
              key={w.id}
              first={idx === 0}
              sportIcon={sportIcon(w.sportName)}
              iconColor={HW.primary}
              title={sportLabel(w.sportName)}
              subtitle={`${formatDateTime(w.start)} · ${formatElapsed(w.duration)}`}
              value={
                w.distance > 0
                  ? `${formatDistance(w.distance)} · ${formatPacePrime(w.distance, w.duration)}`
                  : `${w.calories} kcal`
              }
              valueColor={HW.text}
              onPress={() => router.push({ pathname: '/workouts/[id]', params: { id: String(w.id) } })}
            />
          ))
        )}
      </HwCard>
    </HwScreen>
  );
}

const styles = StyleSheet.create({
  tabRow: { gap: HW_SPACE.xl, paddingVertical: HW_SPACE.sm, paddingHorizontal: 4 },
  tabItem: { alignItems: 'center', gap: 6, paddingBottom: 4 },
  tabText: { fontSize: 16, lineHeight: 22 },
  tabUnderline: { width: 22, height: 3, borderRadius: 2, backgroundColor: HW.primary },
  distCard: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  distLeft: { gap: 2 },
  distVal: { color: HW.text, fontSize: 32, lineHeight: 36, fontVariant: ['tabular-nums'] },
  distLabel: { color: HW.textMuted, fontSize: 12, lineHeight: 16 },
  distRight: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  recordsLink: { color: HW.primary, fontSize: 13, lineHeight: 18 },
  launchCard: { padding: HW_SPACE.xl, gap: HW_SPACE.lg },
  launchHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: HW_SPACE.sm },
  launchBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(249,105,40,0.14)',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: HW_RADIUS.pill,
  },
  launchBadgeText: { color: HW.primary, fontSize: 13, lineHeight: 18 },
  quickActions: { flexDirection: 'row', gap: HW_SPACE.sm },
  goZone: { alignItems: 'center', gap: HW_SPACE.md, paddingVertical: HW_SPACE.lg },
  goButton: {
    width: 108,
    height: 108,
    borderRadius: 54,
    backgroundColor: HW.primary,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: HW.primary,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.35,
    shadowRadius: 16,
    elevation: 8,
  },
  goText: { color: HW.onPrimary, fontSize: 30, lineHeight: 34, letterSpacing: 1 },
  goHint: { color: HW.textMuted, fontSize: 12, lineHeight: 16, textAlign: 'center' },
  subBar: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: HW.outlineVariant,
    paddingTop: HW_SPACE.md,
  },
  subAction: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 4 },
  subActionText: { color: HW.textMuted, fontSize: 12, lineHeight: 16 },
});
