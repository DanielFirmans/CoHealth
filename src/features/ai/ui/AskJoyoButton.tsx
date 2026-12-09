import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { Button } from '@/components/Button';
import { HeaderIconButton } from '@/components/HeaderIconButton';
import { useCoachAccess } from '@/features/coach/useCoachAccess';
import { useFeatureToggles } from '@/features/settings/featureToggles';

import { useByokAccess } from '../hooks';
import { joyoAiDestination, OPEN_JOYO_AI, type ChatSeed } from '../open';

/** Opens CoHealth AI (or its BYOK setup), optionally with a workout or night to talk about. */
function useOpenJoyoAi(seed?: ChatSeed): () => void {
  const router = useRouter();
  const { access, settings } = useByokAccess();
  const coachAccess = useCoachAccess();
  return () => router.navigate(joyoAiDestination({ settings, access, coachAccess }, seed), OPEN_JOYO_AI);
}

/** Header shortcut for CoHealth AI; hidden until enabled in Settings -> About & advanced. */
export function AskJoyoHeaderButton() {
  const { t } = useTranslation('ai');
  const { aiEnabled } = useFeatureToggles();
  const open = useOpenJoyoAi();
  if (!aiEnabled) return null;
  return <HeaderIconButton icon="sparkles" label={t('ask.header')} onPress={open} />;
}

/** Secondary action inside a detail screen; hidden until enabled in Settings -> About & advanced. */
export function AskJoyoAction({ seed }: { seed: ChatSeed }) {
  const { t } = useTranslation('ai');
  const { aiEnabled } = useFeatureToggles();
  const open = useOpenJoyoAi(seed);
  if (!aiEnabled) return null;
  return <Button label={t(seed.seed === 'workout' ? 'ask.workout' : 'ask.sleep')} variant="secondary" icon="chatbubble-ellipses" onPress={open} />;
}
