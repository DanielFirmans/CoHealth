import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { OPEN_IN_STACK } from '@/components/navigation';
import { Card } from '@/components/Screen';
import { Bullet, StepIntro } from '@/features/onboarding/StepIntro';
import { spacing } from '@/theme';

/** Optional account & connected services step during first-run onboarding (app works 100% locally without signing in). */
export function AccountStep() {
  const { t } = useTranslation('onboarding');
  const router = useRouter();
  return (
    <>
      <StepIntro icon="person-circle" tint="steps" title={t('account.title')} badge={t('badge.optional')}>
        {t('account.intro')}
      </StepIntro>
      <Card>
        <AppText variant="heading">{t('account.givesTitle')}</AppText>
        <View style={styles.bullets}>
          <Bullet label={'\u2022'}>{t('account.gives1')}</Bullet>
          <Bullet label={'\u2022'}>{t('account.gives2')}</Bullet>
          <Bullet label={'\u2022'}>{t('account.gives3')}</Bullet>
        </View>
        <AppText variant="caption" muted>
          {t('account.note')}
        </AppText>
      </Card>
      <Button
        label={t('account.openHuawei')}
        variant="secondary"
        icon="swap-horizontal-outline"
        onPress={() => router.push('/settings/sources', OPEN_IN_STACK)}
      />
    </>
  );
}

const styles = StyleSheet.create({
  bullets: { gap: spacing.sm },
});
