import { useRouter } from 'expo-router';

import { View } from 'react-native';

import { OPEN_IN_STACK } from '@/components/navigation';
import { formatSyncTime } from '@/format';
import { useCoros } from '@/state/CorosProvider';
import { useStrava } from '@/state/StravaProvider';
import { useWatch } from '@/state/WatchProvider';
import { useTheme } from '@/theme';

import { HwCard, HwHeader, HwListRow, HwPill, HwScreen, HwSectionTitle } from './components';
import { HW } from './tokens';

/**
 * `Settings` screen (`src/app/settings/app-settings.tsx`):
 * appearance toggle (System/Light/Dark), goals, manual sync, workout/HR zone settings, connected services, and app settings.
 */
export function HuaweiSettingsScreen() {
  const router = useRouter();
  const { schemePreference, setSchemePreference } = useTheme();
  const { linkState, device, lastSync, sync } = useWatch();
  const strava = useStrava();
  const coros = useCoros();

  const canSync = linkState === 'connected' && device !== null;
  const syncing = linkState === 'syncing';
  const stravaConnected = strava.settings.connectedAt !== null || strava.webConnectedAt !== null;

  return (
    <HwScreen>
      <HwHeader title="Settings" back />

      {/* Appearance (Light / Dark / System) */}
      <HwCard>
        <HwListRow
          first
          icon="contrast-outline"
          iconColor={HW.primary}
          title="Appearance"
          subtitle="Theme mode"
          right={
            <View style={{ flexDirection: 'row', gap: 6 }}>
              {(['system', 'light', 'dark'] as const).map((pref) => (
                <HwPill
                  key={pref}
                  label={pref === 'system' ? 'Auto' : pref === 'light' ? 'Light' : 'Dark'}
                  active={schemePreference === pref}
                  onPress={() => setSchemePreference(pref)}
                />
              ))}
            </View>
          }
        />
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
      <HwSectionTitle title="App & sensors" />
      <HwCard>
        <HwListRow
          first
          icon="notifications-outline"
          title="Notification management"
          onPress={() => router.push('/settings/notifications', OPEN_IN_STACK)}
        />
        <HwListRow
          icon="language-outline"
          title="Language"
          onPress={() => router.push('/settings/appearance', OPEN_IN_STACK)}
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
    </HwScreen>
  );
}
