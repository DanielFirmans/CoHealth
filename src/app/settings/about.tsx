import Constants from 'expo-constants';
import { useTranslation } from 'react-i18next';
import { StyleSheet, Text, View } from 'react-native';

import { CoHealthRingLogo, HwCard, HwHeader, HwListRow, HwScreen } from '@/features/huawei-ui/components';
import { HW, HW_SPACE } from '@/features/huawei-ui/tokens';
import { useTheme } from '@/theme';

export default function AboutScreen() {
  const { t } = useTranslation('settings');
  const { fonts } = useTheme();
  const version = Constants.expoConfig?.version ?? '1.4.0';

  return (
    <HwScreen>
      <HwHeader title={t('screens.about')} back />

      <HwCard style={styles.heroCard}>
        <View style={styles.logoWrap}>
          <CoHealthRingLogo size={72} />
        </View>
        <Text style={[styles.appName, { fontFamily: fonts.headline }]}>CoHealth</Text>
        <Text style={[styles.versionBadge, { fontFamily: fonts.medium }]}>v{version}</Text>
      </HwCard>

      <HwCard>
        <HwListRow first icon="apps-outline" iconColor={HW.primary} title={t('about.app')} value="CoHealth" />
        <HwListRow icon="pricetag-outline" iconColor={HW.accentSky} title={t('about.version')} value={version} />
        <HwListRow icon="document-text-outline" iconColor={HW.tertiary} title={t('about.license')} value="AGPL-3.0-or-later" />
      </HwCard>

      <HwCard style={styles.privacyCard}>
        <Text style={[styles.privacyTitle, { fontFamily: fonts.bold }]}>{t('about.privacyTitle')}</Text>
        <Text style={[styles.privacyBody, { fontFamily: fonts.regular }]}>{t('about.privacy')}</Text>
      </HwCard>
    </HwScreen>
  );
}

const styles = StyleSheet.create({
  heroCard: { alignItems: 'center', paddingVertical: HW_SPACE.xl, gap: HW_SPACE.xs },
  logoWrap: {
    width: 84,
    height: 84,
    borderRadius: 24,
    backgroundColor: '#000000',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: HW_SPACE.xs,
  },
  appName: { color: HW.text, fontSize: 24, lineHeight: 30 },
  versionBadge: { color: HW.textMuted, fontSize: 13, lineHeight: 18 },
  privacyCard: { gap: HW_SPACE.sm },
  privacyTitle: { color: HW.text, fontSize: 15, lineHeight: 20 },
  privacyBody: { color: HW.textMuted, fontSize: 13, lineHeight: 20 },
});
