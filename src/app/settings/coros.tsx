import { useFocusEffect } from 'expo-router';
import { useCallback } from 'react';

import { Screen } from '@/components/Screen';
import { CorosSection } from '@/features/settings/CorosSection';
import { useCoros } from '@/state/CorosProvider';

export default function CorosSettingsScreen() {
  const { refresh } = useCoros();
  useFocusEffect(
    useCallback(() => {
      void refresh().catch(() => {});
    }, [refresh]),
  );
  return (
    <Screen>
      <CorosSection />
    </Screen>
  );
}
