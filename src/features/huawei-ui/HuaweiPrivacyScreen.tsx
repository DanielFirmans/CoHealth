import { useRouter } from 'expo-router';
import { Linking, StyleSheet, Text } from 'react-native';

import { OPEN_IN_STACK } from '@/components/navigation';
import { useTheme } from '@/theme';

import { HwCard, HwHeader, HwListRow, HwScreen, HwSectionTitle } from './components';
import { HW } from './tokens';

/**
 * Stitch-aligned `Privacy management` sub-screen (`src/app/settings/privacy.tsx`),
 * organizing CoHealth's AI consent/data controls, OS permissions, import/export, and diagnostics.
 */
export function HuaweiPrivacyScreen() {
  const router = useRouter();
  const { fonts } = useTheme();

  return (
    <HwScreen>
      <HwHeader title="Privacy management" back />

      <HwCard>
        <Text style={[styles.lead, { fontFamily: fonts.regular }]}>
          CoHealth stores your workouts, heart rate, sleep, and body metrics locally on your phone. Nothing leaves your device unless you connect Strava, COROS, Health Connect, or an AI provider.
        </Text>
      </HwCard>

      <HwSectionTitle title="AI & cloud consent" />
      <HwCard>
        <HwListRow
          first
          icon="shield-checkmark-outline"
          iconColor={HW.tertiary}
          title="AI privacy & consent"
          subtitle="Manage what data can be shared with AI assistants"
          onPress={() => router.push('/settings/ai-consent', OPEN_IN_STACK)}
        />
        <HwListRow
          icon="server-outline"
          iconColor={HW.accentSky}
          title="AI data & notes"
          subtitle="Review stored AI summaries and notes"
          onPress={() => router.push('/settings/ai-data', OPEN_IN_STACK)}
        />
        <HwListRow
          icon="cloud-outline"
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
