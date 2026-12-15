import { useRouter } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';

import { OPEN_IN_STACK } from '@/components/navigation';
import { formatSyncTime } from '@/format';
import { useCoros } from '@/state/CorosProvider';
import { useStrava } from '@/state/StravaProvider';
import { useWatch } from '@/state/WatchProvider';
import { useTheme } from '@/theme';

import { HwCard, HwHeader, HwListRow, HwPill, HwPrimaryButton, HwScreen, HwSectionTitle } from './components';
import { HW, HW_SPACE } from './tokens';

/**
 * Stitch `Settings` screen (`src/app/settings/app-settings.tsx`):
 * includes the 1-tap UI Switcher (`Huawei Health UI` <-> `Classic CoHealth UI`),
 * manual sync, goals, workout/HR zone settings, connected services, and sensors.
 */
export function HuaweiSettingsScreen() {
  const router = useRouter();
  const { fonts, uiMode, setUiMode, classicTheme } = useTheme();
  const { linkState, device, lastSync, sync } = useWatch();
  const strava = useStrava();
  const coros = useCoros();

  const canSync = linkState === 'connected' && device !== null;
  const syncing = linkState === 'syncing';
  const stravaConnected = strava.settings.connectedAt !== null || strava.webConnectedAt !== null;

  return (
    <HwScreen>
      <HwHeader title="Settings" back />

      {/* UI Version Switcher */}
      <HwSectionTitle title="Interface style" />
      <HwCard style={styles.switchCard}>
        <Text style={[styles.switchDesc, { fontFamily: fonts.regular }]}>
          Switch anytime between the Huawei Health AMOLED layout and the Classic CoHealth layout. Your data, watch link, and Strava/COROS logins stay intact.
        </Text>
        <View style={styles.pillRow}>
          <HwPill
            label="Huawei Health UI"
            active={uiMode === 'huawei'}
            onPress={() => void setUiMode('huawei')}
          />
          <HwPill
            label={`Classic UI (${classicTheme.id})`}
            active={uiMode === 'classic'}
            onPress={() => void setUiMode('classic')}
          />
        </View>
      </HwCard>

      {/* Goals & Manual Sync */}
      <HwCard>
        <HwListRow
          first
          icon="flag-outline"
          iconColor={HW.primary}
          title="Goals"
          subtitle="Steps, calories, exercise minutes & weight"
          onPress={() => router.push('/settings/goals', OPEN_IN_STACK)}
        />
        <HwListRow
          icon="sync"
          iconColor={HW.tertiary}
          title="Sync data manually"
          subtitle={lastSync ? `Last synced: ${formatSyncTime(lastSync)}` : 'Not synced yet'}
          right={
            <HwPill
              label={syncing ? 'Syncing' : 'SYNC'}
              active={canSync}
              onPress={canSync ? () => void sync() : () => router.push('/watch')}
            />
          }
        />
      </HwCard>

      {/* Workout & Heart Rate */}
      <HwSectionTitle title="Workout & heart rate" />
      <HwCard>
        <HwListRow
          first
          icon="heart-outline"
          iconColor={HW.accentPink}
          title="Exercise heart rate settings"
          subtitle="HR zones (Max HR / HRR / LTHR) & alerts"
          onPress={() => router.push('/settings/hr-zones', OPEN_IN_STACK)}
        />
        <HwListRow
          icon="bicycle-outline"
          iconColor={HW.tertiary}
          title="Bike computer & ride display"
          onPress={() => router.push('/settings/bikecomputer', OPEN_IN_STACK)}
        />
        <HwListRow
          icon="footsteps-outline"
          iconColor={HW.primary}
          title="Gear (shoes & bikes)"
          onPress={() => router.push('/settings/gear', OPEN_IN_STACK)}
        />
      </HwCard>

      {/* Connected Apps */}
      <HwSectionTitle title="Connected services" />
      <HwCard>
        <HwListRow
          first
          icon="share-social-outline"
          iconColor={HW.primary}
          title="Strava"
          value={stravaConnected ? 'Connected' : 'Off'}
          valueColor={stravaConnected ? HW.accentGreen : HW.textMuted}
          onPress={() => router.push('/settings/strava', OPEN_IN_STACK)}
        />
        <HwListRow
          icon="cloud-upload-outline"
          iconColor={HW.accentSky}
          title="COROS Training Hub"
          value={coros.connected ? (coros.authExpired ? 'Expired' : 'Connected') : 'Off'}
          valueColor={coros.connected ? (coros.authExpired ? HW.error : HW.accentGreen) : HW.textMuted}
          onPress={() => router.push('/settings/coros', OPEN_IN_STACK)}
        />
        <HwListRow
          icon="heart-circle-outline"
          iconColor={HW.accentPink}
          title="Health Connect"
          onPress={() => router.push('/settings/health', OPEN_IN_STACK)}
        />
      </HwCard>

      {/* App & Sensors */}
      <HwSectionTitle title="App & external sensors" />
      <HwCard>
        <HwListRow
          first
          icon="notifications-outline"
          title="Notification management"
          onPress={() => router.push('/settings/notifications', OPEN_IN_STACK)}
        />
        <HwListRow
          icon="language-outline"
          title="Language & classic themes"
          onPress={() => router.push('/settings/appearance', OPEN_IN_STACK)}
        />
        <HwListRow
          icon="scale-outline"
          title="Smart scale"
          onPress={() => router.push('/settings/scale', OPEN_IN_STACK)}
        />
        <HwListRow
          icon="thermometer-outline"
          title="Bedroom thermometer"
          onPress={() => router.push('/settings/thermometer', OPEN_IN_STACK)}
        />
        <HwListRow
          icon="speedometer-outline"
          title="Cycling sensors"
          onPress={() => router.push('/settings/cycling', OPEN_IN_STACK)}
        />
        <HwListRow
          icon="construct-outline"
          title="Advanced & experimental"
          onPress={() => router.push('/settings/advanced', OPEN_IN_STACK)}
        />
      </HwCard>

      <HwPrimaryButton
        label="Switch to Classic CoHealth UI"
        icon="swap-horizontal"
        secondary
        onPress={() => void setUiMode('classic')}
      />
    </HwScreen>
  );
}

const styles = StyleSheet.create({
  switchCard: { gap: HW_SPACE.md },
  switchDesc: { color: HW.textMuted, fontSize: 13, lineHeight: 18 },
  pillRow: { flexDirection: 'row', flexWrap: 'wrap', gap: HW_SPACE.sm },
});
