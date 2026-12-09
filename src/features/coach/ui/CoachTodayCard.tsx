import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { Button } from '@/components/Button';
import { FadeIn } from '@/components/motion';
import { PressableScale } from '@/components/PressableScale';
import { Card } from '@/components/Screen';
import { Skeleton } from '@/components/States';
import { OPEN_IN_STACK } from '@/components/navigation';
import { AiInsightInline } from '@/features/ai/ui/AiInsight';
import { useFeatureToggles } from '@/features/settings/featureToggles';
import type { NightHrvAvailability } from '@/features/today/nightHrv';
import { spacing } from '@/theme';

import { useCoach } from '../useCoach';
import { FeelPicker } from './FeelPicker';
import { SuggestionBlock } from './SuggestionBlock';

/**
 * Coach Today card: hidden by default until the user enables Coach in Settings -> About & advanced.
 * Once enabled, runs completely locally on-device with no JoyoRogo sign-in or Pro gate.
 */
export function CoachTodayCard({ dataVersion, availability }: { dataVersion: number; availability: NightHrvAvailability | null }) {
  const { coachEnabled } = useFeatureToggles();
  const { t } = useTranslation('coach');
  const router = useRouter();
  const coach = useCoach(dataVersion, availability);
  if (!coachEnabled) return null;
  if (!coach) return <Skeleton width="100%" height={150} radius="card" />;
  const hasPlan = coach.progress !== null;
  return (
    <FadeIn>
      <Card>
        <PressableScale accessibilityRole="button" accessibilityLabel={t('card.details')} onPress={() => router.push('/coach')} scaleTo={0.99}>
          <SuggestionBlock suggestion={coach.suggestion} maxReasons={2} />
        </PressableScale>
        <AiInsightInline coach={coach} />
        {coach.needsFeel ? <FeelPicker feel={coach.feel} onChange={coach.setFeel} /> : null}
        <View style={styles.actions}>
          <Button label={t('card.details')} variant="secondary" icon="chevron-forward" onPress={() => router.push('/coach')} style={styles.action} />
          {hasPlan ? null : <Button label={t('card.createPlan')} variant="primary" icon="add" onPress={() => router.push('/coach/setup', OPEN_IN_STACK)} style={styles.action} />}
        </View>
      </Card>
    </FadeIn>
  );
}

const styles = StyleSheet.create({
  actions: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.sm },
  action: { flex: 1 },
});
