import Constants from 'expo-constants';
import { useTranslation } from 'react-i18next';

import { Details } from '@/components/Details';
import { Pair, PairGrid } from '@/features/settings/PairGrid';
import { Section, Screen } from '@/components/Screen';

export default function AboutScreen() {
  const { t } = useTranslation('settings');
  return (
    <Screen>
      <Section title="CoHealth" icon="information-circle">
        <PairGrid>
          <Pair label={t('about.app')} value="CoHealth" />
          <Pair label={t('about.version')} value={Constants.expoConfig?.version ?? null} />
          <Pair label={t('about.license')} value="AGPL-3.0-or-later" />
        </PairGrid>
        <Details title={t('about.privacyTitle')}>{t('about.privacy')}</Details>
      </Section>
    </Screen>
  );
}
