import { useRouter } from 'expo-router';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { NavRow } from '@/components/NavRow';
import { Card, Divider } from '@/components/Screen';
import { startStrengthWorkout } from '@/features/strength/start';
import { useStrengthHistory } from '@/features/strength/history';
import { ActiveWorkoutBanner } from '@/features/strength/ui/ActiveWorkoutBanner';
import { useNow } from '@/hooks/useNow';
import { fmtDate, useLocale } from '@/i18n';
import { spacing } from '@/theme';

import { strengthGlance } from './strengthWeek';
import { OPEN_IN_STACK } from '@/components/navigation';

/** Today without a watch starts here: the logger, the way in to routines, and one line about the last workout. */
export function StrengthTodayCard() {
  const { t } = useTranslation('today');
  const router = useRouter();
  const locale = useLocale();
  const { ready, workouts } = useStrengthHistory();
  const now = useNow(60_000);
  const glance = useMemo(() => strengthGlance(workouts, now), [workouts, now]);
  return (
    <View style={styles.stack}>
      <ActiveWorkoutBanner />
      <Card>
        <AppText variant="heading">{t('noWatch.strength.title')}</AppText>
        {ready ? (
          <AppText variant="caption" muted>
            {glance.lastAt === null
              ? t('noWatch.strength.none')
              : t('noWatch.strength.last', {
                  date: fmtDate(new Date(glance.lastAt), 'weekday', locale),
                  name: glance.lastName.length > 0 ? glance.lastName : t('noWatch.strength.untitled'),
                  count: glance.lastWeek,
                })}
          </AppText>
        ) : null}
        <View style={styles.actions}>
          <Button label={t('noWatch.strength.start')} variant="primary" icon="barbell" onPress={() => startStrengthWorkout()} style={styles.action} />
          <Button label={t('noWatch.strength.routines')} icon="albums-outline" onPress={() => router.push('/strength')} style={styles.action} />
        </View>
      </Card>
    </View>
  );
}

/** What else the phone can do on its own: exercise library, history, and a workout from a file. */
export function PhoneOnlyLinks() {
  const { t } = useTranslation('today');
  const router = useRouter();
  return (
    <Card style={styles.flush}>
      <NavRow icon="library-outline" tint="workouts" title={t('noWatch.library.title')} subtitle={t('noWatch.library.subtitle')} onPress={() => router.push('/coach/library', OPEN_IN_STACK)} />
      <Divider />
      <NavRow icon="calendar-outline" tint="steps" title={t('noWatch.history.title')} subtitle={t('noWatch.history.subtitle')} onPress={() => router.push('/strength/history', OPEN_IN_STACK)} />
    </Card>
  );
}

/** One compact prompt instead of the empty watch cards. Pairing stays available here and from the Watch tab. */
export function ConnectWatchPrompt() {
  const { t } = useTranslation('today');
  const router = useRouter();
  return (
    <Card style={styles.flush}>
      <NavRow icon="watch-outline" tint="link" title={t('noWatch.connect.title')} subtitle={t('noWatch.connect.subtitle')} onPress={() => router.push('/watch')} />
    </Card>
  );
}

/** External JoyoRogo diary card removed in CoHealth. */
export function RogoStrengthCard() {
  return null;
}

const styles = StyleSheet.create({
  stack: { gap: spacing.md },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginTop: spacing.sm },
  action: { flexGrow: 1 },
  flush: { padding: 0, gap: 0, overflow: 'hidden' },
});
