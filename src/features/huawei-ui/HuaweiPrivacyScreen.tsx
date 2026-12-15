import { useRouter } from 'expo-router';
import { Linking, StyleSheet, Text } from 'react-native';

import { OPEN_IN_STACK } from '@/components/navigation';
import { useTheme } from '@/theme';

import { HwCard, HwHeader, HwListRow, HwScreen, HwSectionTitle } from './components';
import { HW } from './tokens';

/**
 * `Privacy management` sub-screen (`src/app/settings/privacy.tsx`),
 * organizing OS permissions, connected cloud services, import/export, and local diagnostics.
 */
export function HuaweiPrivacyScreen() {
  const router = useRouter();
  const { fonts } = useTheme();

  return (
    <HwScreen>
      <HwHeader title="Privacy management" back />

      <HwCard>
        <Text style={[styles.lead, { fontFamily: fonts.regular }]}>
          CoHealth stores your workouts, heart rate, sleep, and body metrics locally on your phone. Nothing leaves your device unless you explicitly connect Strava, COROS, or Health Connect.
        </Text>
      </HwCard>

      <HwSectionTitle title="Connected services" />
      <HwCard>
        <HwListRow
          first
          icon="cloud-outline"
          iconColor={HW.accentSky}
          title="Connected cloud & sources"
          subtitle="Strava, COROS Training Hub & Health Connect"
          onPress={() => router.push('/settings/sources', OPEN_IN_STACK)}
        />
      </HwCard>

      <HwSectionTitle title="System permissions & data" />
      <HwCard>
        <HwListRow
          first
          icon="key-outline"
          iconColor={HW.primary}
          title="Android app permissions"
          subtitle="Bluetooth, Location, Notifications & Battery"
          onPress={() => void Linking.openSettings()}
        />
        <HwListRow
          icon="download-outline"
          title="Import & restore data"
          subtitle="Import FIT, Huawei Health archive, or Health Connect"
          onPress={() => router.push('/settings/import', OPEN_IN_STACK)}
        />
        <HwListRow
          icon="document-text-outline"
          title="Diagnostics & connection log"
          subtitle="Inspect local BLE/upload logs"
          onPress={() => router.push('/settings/log', OPEN_IN_STACK)}
        />
      </HwCard>
    </HwScreen>
  );
}

const styles = StyleSheet.create({
  lead: { color: HW.textMuted, fontSize: 13, lineHeight: 19 },
});
