import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';

import { OPEN_IN_STACK } from '@/components/navigation';
import { PressableScale } from '@/components/PressableScale';
import { isLinkUp } from '@/features/device/linkState';
import { shownName } from '@/features/device/shownName';
import { activeWatchName } from '@/features/device/watchName';
import { useCoros } from '@/state/CorosProvider';
import { useStrava } from '@/state/StravaProvider';
import { useWatch } from '@/state/WatchProvider';
import { useTheme } from '@/theme';

import { HwCard, HwHeader, HwListRow, HwScreen, HwSectionTitle } from './components';
import { HW, HW_RADIUS, HW_SPACE } from './tokens';

/**
 * Huawei Health-style `Me` screen (Tab 4 when `uiMode === 'huawei'`).
 * Matches the clean 4-tab Stitch revision (no VIP, no My orders, no My assets),
 * with Settings, Privacy management, About, and live Connected Services status.
 */
export function HuaweiMeScreen() {
  const router = useRouter();
  const { fonts } = useTheme();
  const { device, watches, linkState } = useWatch();
  const strava = useStrava();
  const coros = useCoros();

  const stravaConnected = strava.settings.connectedAt !== null || strava.webConnectedAt !== null;
  const corosConnected = coros.connected;
  const displayName =
    coros.settings.nickname?.trim() ||
    coros.settings.email?.split('@')[0] ||
    (device ? shownName(activeWatchName(device, watches)) : 'CoHealth User');

  return (
    <HwScreen padBottom={24}>
      <HwHeader
        title="Me"
        right={
          <PressableScale
            accessibilityRole="button"
            accessibilityLabel="App settings"
            onPress={() => router.push('/settings/app-settings', OPEN_IN_STACK)}
            style={styles.iconBtn}>
            <Ionicons name="settings-outline" size={20} color={HW.text} />
          </PressableScale>
        }
      />

      {/* Profile Identity Strip */}
      <HwCard onPress={() => router.push('/settings/profile', OPEN_IN_STACK)} style={styles.profileCard}>
        <View style={styles.avatar}>
          <Ionicons name="person" size={26} color={HW.primary} />
        </View>
        <View style={styles.profileInfo}>
          <Text numberOfLines={1} style={[styles.profileName, { fontFamily: fonts.bold }]}>
            {displayName}
          </Text>
          <Text numberOfLines={1} style={[styles.profileSub, { fontFamily: fonts.regular }]}>
            {isLinkUp(linkState) && device
              ? `${shownName(activeWatchName(device, watches))} connected`
              : 'Tap to edit body profile & stats'}
          </Text>
        </View>
        <Ionicons name="chevron-forward" size={18} color={HW.textMuted} />
      </HwCard>

      {/* Weekly / Monthly Report Card */}
      <HwCard onPress={() => router.push('/reports')} style={styles.reportCard}>
        <View style={styles.reportLeft}>
          <View style={styles.reportIcon}>
            <Ionicons name="document-text-outline" size={20} color={HW.primary} />
          </View>
          <View style={styles.reportText}>
            <Text style={[styles.reportTitle, { fontFamily: fonts.bold }]}>Weekly/Monthly report</Text>
            <Text style={[styles.profileSub, { fontFamily: fonts.regular }]}>View your activity summary</Text>
          </View>
        </View>
        <Ionicons name="chevron-forward" size={18} color={HW.textMuted} />
      </HwCard>

      {/* Health Data */}
      <HwSectionTitle title="Health data" />
      <HwCard>
        <HwListRow
          first
          icon="bar-chart-outline"
          iconColor={HW.primary}
          title="My data"
          subtitle="Import FIT, Apple Health, or Huawei backup"
          onPress={() => router.push('/settings/import', OPEN_IN_STACK)}
        />
        <HwListRow
          icon="calendar-outline"
          iconColor={HW.tertiary}
          title="My plans"
          subtitle="Training plans & coach"
          onPress={() => router.push('/coach', OPEN_IN_STACK)}
        />
        <HwListRow
          icon="podium-outline"
          iconColor={HW.accentYellow}
          title="My activities"
          subtitle="Workout history & splits"
          onPress={() => router.push('/workouts/records')}
        />
        <HwListRow
          icon="trail-sign-outline"
          iconColor={HW.accentSky}
          title="My routes"
          subtitle="Saved GPX/TCX routes & loop planner"
          onPress={() => router.push('/routes')}
        />
        <HwListRow
          icon="person-outline"
          iconColor={HW.secondary}
          title="Profile"
          subtitle="Height, weight, birth year & gear"
          onPress={() => router.push('/settings/profile', OPEN_IN_STACK)}
        />
      </HwCard>

      {/* Connected Services */}
      <HwSectionTitle title="Connected services" />
      <HwCard>
        <HwListRow
          first
          icon="share-social-outline"
          iconColor={HW.primary}
          title="Strava"
          value={stravaConnected ? 'Connected' : 'Not connected'}
          valueColor={stravaConnected ? HW.accentGreen : HW.textMuted}
          onPress={() => router.push('/settings/strava', OPEN_IN_STACK)}
        />
        <HwListRow
          icon="cloud-upload-outline"
          iconColor={HW.accentSky}
          title="COROS Training Hub"
          value={corosConnected ? (coros.authExpired ? 'Session expired' : 'Connected') : 'Not connected'}
          valueColor={corosConnected ? (coros.authExpired ? HW.error : HW.accentGreen) : HW.textMuted}
          onPress={() => router.push('/settings/coros', OPEN_IN_STACK)}
        />
        <HwListRow
          icon="heart-circle-outline"
          iconColor={HW.accentPink}
          title="Health Connect"
          onPress={() => router.push('/settings/health', OPEN_IN_STACK)}
        />
        <HwListRow
          icon="git-network-outline"
          title="All data sources"
          onPress={() => router.push('/settings/sources', OPEN_IN_STACK)}
        />
      </HwCard>

      {/* Other */}
      <HwSectionTitle title="Other" />
      <HwCard>
        <HwListRow
          first
          icon="settings-outline"
          title="Settings"
          subtitle="Interface style, goals, units & sync"
          onPress={() => router.push('/settings/app-settings', OPEN_IN_STACK)}
        />
        <HwListRow
          icon="shield-checkmark-outline"
          iconColor={HW.tertiary}
          title="Privacy management"
          subtitle="Permissions, AI consent & local data"
          onPress={() => router.push('/settings/privacy', OPEN_IN_STACK)}
        />
        <HwListRow
          icon="information-circle-outline"
          title="About"
          onPress={() => router.push('/settings/about', OPEN_IN_STACK)}
        />
      </HwCard>
    </HwScreen>
  );
}

const styles = StyleSheet.create({
  iconBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: HW.surfaceCard,
    alignItems: 'center',
    justifyContent: 'center',
  },
  profileCard: { flexDirection: 'row', alignItems: 'center', gap: HW_SPACE.md },
  avatar: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: 'rgba(249,105,40,0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  profileInfo: { flex: 1, gap: 2 },
  profileName: { color: HW.text, fontSize: 18, lineHeight: 24 },
  profileSub: { color: HW.textMuted, fontSize: 12, lineHeight: 16 },
  reportCard: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  reportLeft: { flexDirection: 'row', alignItems: 'center', gap: HW_SPACE.md, flex: 1 },
  reportIcon: {
    width: 38,
    height: 38,
    borderRadius: HW_RADIUS.md,
    backgroundColor: 'rgba(249,105,40,0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  reportText: { flex: 1, gap: 2 },
  reportTitle: { color: HW.text, fontSize: 15, lineHeight: 20 },
});
