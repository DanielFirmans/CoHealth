import { useFocusEffect, useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { listWorkouts, type WorkoutRow } from '@/db/queries';
import { sportIcon } from '@/features/workouts/sportIcon';
import { sportLabel } from '@/features/workouts/sportLabel';
import { formatElapsed } from '@/features/workouts/summary';
import { formatCount, formatDateTime, formatDistance } from '@/format';
import { fmtDate } from '@/i18n';
import { useWatch } from '@/state/WatchProvider';
import { OPEN_IN_STACK } from '@/components/navigation';
import { useTheme } from '@/theme';

import { HwCard, HwHeader, HwListRow, HwPill, HwScreen, HwSectionTitle } from './components';
import { formatPacePrime, HW, HW_SPACE } from './tokens';

type Filter = 'all' | 'run' | 'walk' | 'ride' | 'other';

const FILTERS: readonly { key: Filter; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'run', label: 'Running' },
  { key: 'walk', label: 'Walking' },
  { key: 'ride', label: 'Cycle' },
  { key: 'other', label: 'Other' },
];

function classifyWorkout(sportName: string): Filter {
  const s = sportName.toLowerCase();
  if (s.includes('run')) return 'run';
  if (s.includes('walk') || s.includes('hik')) return 'walk';
  if (s.includes('cycl') || s.includes('ride') || s.includes('bike')) return 'ride';
  return 'other';
}

/** Stitch `Exercise Records` screen: totals overview, sport filter pills, monthly grouped workout rows. */
export function HuaweiExerciseRecordsScreen() {
  const db = useSQLiteContext();
  const router = useRouter();
  const { fonts } = useTheme();
  const { dataVersion } = useWatch();
  const [filter, setFilter] = useState<Filter>('all');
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

  const visible = useMemo(
    () => (filter === 'all' ? workouts : workouts.filter((w) => classifyWorkout(w.sportName) === filter)),
    [workouts, filter],
  );

  const overview = useMemo(() => {
    let durationSec = 0;
    let calories = 0;
    for (const w of visible) {
      durationSec += w.duration;
      calories += w.calories;
    }
    return {
      hours: (durationSec / 3600).toFixed(1),
      sessions: visible.length,
      calories,
    };
  }, [visible]);

  const sections = useMemo(() => {
    const groups: { title: string; rows: WorkoutRow[] }[] = [];
    for (const w of visible) {
      const month = fmtDate(w.start, 'month').toUpperCase();
      const last = groups[groups.length - 1];
      if (last && last.title === month) last.rows.push(w);
      else groups.push({ title: month, rows: [w] });
    }
    return groups;
  }, [visible]);

  return (
    <HwScreen>
      <HwHeader title="Exercise records" back />

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filters}>
        {FILTERS.map((f) => (
          <HwPill key={f.key} label={f.label} active={filter === f.key} onPress={() => setFilter(f.key)} />
        ))}
      </ScrollView>

      {/* Overview summary */}
      <HwCard style={styles.overviewCard}>
        <Text style={[styles.overviewTitle, { fontFamily: fonts.bold }]}>Overview</Text>
        <View style={styles.overviewRow}>
          <View style={styles.statCell}>
            <Text style={[styles.bigNum, { fontFamily: fonts.numeral }]}>{overview.hours}</Text>
            <Text style={[styles.subText, { fontFamily: fonts.regular }]}>Duration (h)</Text>
          </View>
          <View style={styles.statCell}>
            <Text style={[styles.bigNum, { fontFamily: fonts.numeral }]}>{overview.sessions}</Text>
            <Text style={[styles.subText, { fontFamily: fonts.regular }]}>Sessions</Text>
          </View>
          <View style={styles.statCell}>
            <Text style={[styles.bigNum, { fontFamily: fonts.numeral }]}>{formatCount(overview.calories)}</Text>
            <Text style={[styles.subText, { fontFamily: fonts.regular }]}>Calories (kcal)</Text>
          </View>
        </View>
      </HwCard>

      {sections.length === 0 ? (
        <HwCard>
          <HwListRow
            first
            icon="fitness-outline"
            title="No workouts match this filter"
            subtitle="Try switching filter or record a new workout"
          />
        </HwCard>
      ) : (
        sections.map((sec) => (
          <View key={sec.title} style={styles.sectionBlock}>
            <HwSectionTitle title={sec.title} />
            <HwCard>
              {sec.rows.map((w, idx) => (
                <HwListRow
                  key={w.id}
                  first={idx === 0}
                  sportIcon={sportIcon(w.sportName)}
                  iconColor={HW.primary}
                  title={sportLabel(w.sportName)}
                  subtitle={`${formatDateTime(w.start)} · ${formatElapsed(w.duration)}${w.avgHr ? ` · ${w.avgHr} bpm` : ''}`}
                  value={
                    w.distance > 0
                      ? `${formatDistance(w.distance)} · ${formatPacePrime(w.distance, w.duration)}`
                      : `${w.calories} kcal`
                  }
                  valueColor={HW.text}
                  onPress={() => router.push({ pathname: '/workouts/[id]', params: { id: String(w.id) } })}
                />
              ))}
            </HwCard>
          </View>
        ))
      )}
    </HwScreen>
  );
}

/** Inline card rendered inside Workout Details when `uiMode === 'huawei'`. */
export function HuaweiRecordsShortcut() {
  const { isHuawei } = useTheme();
  const router = useRouter();
  if (!isHuawei) return null;
  return (
    <HwCard>
      <HwListRow
        first
        icon="list-outline"
        iconColor={HW.primary}
        title="All exercise records"
        subtitle="Browse monthly totals and filter by sport"
        onPress={() => router.push('/workouts/records', OPEN_IN_STACK)}
      />
    </HwCard>
  );
}

const styles = StyleSheet.create({
  filters: { gap: HW_SPACE.sm, paddingVertical: 4 },
  overviewCard: { gap: HW_SPACE.md },
  overviewTitle: { color: HW.text, fontSize: 15, lineHeight: 20 },
  overviewRow: { flexDirection: 'row', gap: HW_SPACE.sm },
  statCell: { flex: 1, gap: 2 },
  bigNum: { color: HW.text, fontSize: 22, lineHeight: 28, fontVariant: ['tabular-nums'] },
  subText: { color: HW.textMuted, fontSize: 11, lineHeight: 15 },
  sectionBlock: { gap: HW_SPACE.sm },
});
