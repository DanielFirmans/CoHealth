import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';

import { PressableScale } from '@/components/PressableScale';
import { OPEN_IN_STACK } from '@/components/navigation';
import { AvailableWatchesSection } from '@/features/device/AvailableWatchesSection';
import { BindConfirmDialog } from '@/features/device/BindConfirmDialog';
import { isLinkUp, linkLabel } from '@/features/device/linkState';
import { shownName } from '@/features/device/shownName';
import { useBondedDevices } from '@/features/device/useBondedDevices';
import { useBluetoothPermission } from '@/features/device/useBluetoothPermission';
import { activeWatchName } from '@/features/device/watchName';
import { useBackgroundStatus } from '@/features/settings/useBackgroundStatus';
import { useBackgroundRestrictions } from '@/features/device/useBackgroundRestrictions';
import { formatSyncTime } from '@/format';
import { useWatch } from '@/state/WatchProvider';
import { useTheme } from '@/theme';
import { HuaweiWear } from '@/wear';

import { HwCard, HwHeader, HwListRow, HwPrimaryButton, HwScreen, HwSectionTitle } from './components';
import { HW, HW_RADIUS, HW_SPACE } from './tokens';

/**
 * Huawei Health-style `Devices` screen (Tab 3 when `uiMode === 'huawei'`).
 * Shows real connected watch/band details, live actions (`Find Device`, `Sync`),
 * and only supported CoHealth device features.
 */
export function HuaweiDevicesScreen() {
  const router = useRouter();
  const { fonts } = useTheme();
  const watch = useWatch();
  const permission = useBluetoothPermission();
  const granted = permission.status === 'granted';
  const bonded = useBondedDevices(granted);
  const { status: bgStatus } = useBackgroundStatus();
  const restrictions = useBackgroundRestrictions();
  const [finding, setFinding] = useState(false);

  const { device, watches, linkState, battery, lastSync, sync, disconnect } = watch;
  const linked = isLinkUp(linkState);
  const watchTitle = device ? shownName(activeWatchName(device, watches)) : 'No device connected';
  const protectionOk =
    bgStatus.enabled &&
    (!restrictions || (restrictions.ignoringBatteryOptimizations && !restrictions.backgroundRestricted));

  const triggerFindWatch = async () => {
    if (!linked) {
      Alert.alert('Watch disconnected', 'Connect your watch first to ring or vibrate it.');
      return;
    }
    setFinding(true);
    try {
      await HuaweiWear.findWatch(true);
      Alert.alert('Find device', 'Signal sent to your watch.');
    } catch (e) {
      Alert.alert('Find device failed', e instanceof Error ? e.message : String(e));
    } finally {
      setFinding(false);
    }
  };

  return (
    <HwScreen
      refreshing={bonded.loading}
      onRefresh={() => void bonded.refresh()}
      refreshEnabled={granted}>
      <HwHeader
        title="Devices"
        right={
          <PressableScale
            accessibilityRole="button"
            accessibilityLabel="Scan for devices"
            onPress={() => {
              if (!granted) void permission.request();
              else {
                void bonded.reload();
                void bonded.startScan();
              }
            }}
            style={styles.addBtn}>
            <Ionicons name="add" size={20} color={HW.text} />
          </PressableScale>
        }
      />

      {/* Device Hero Card */}
      <HwCard style={styles.heroCard}>
        <View style={styles.heroTop}>
          <View style={styles.watchAvatar}>
            <Ionicons name="watch" size={32} color={linked ? HW.primary : HW.textMuted} />
          </View>
          <View style={styles.heroInfo}>
            <Text numberOfLines={1} style={[styles.deviceName, { fontFamily: fonts.bold }]}>
              {watchTitle}
            </Text>
            <View style={styles.statusRow}>
              <View style={[styles.dot, { backgroundColor: linked ? HW.accentGreen : HW.textMuted }]} />
              <Text style={[styles.statusText, { color: linked ? HW.accentGreen : HW.textMuted, fontFamily: fonts.medium }]}>
                {linkLabel(linkState)}
              </Text>
              {battery !== null ? (
                <Text style={[styles.batteryText, { fontFamily: fonts.medium }]}>· {battery}%</Text>
              ) : null}
            </View>
            {lastSync ? (
              <Text style={[styles.muted, { fontFamily: fonts.regular }]}>
                Last synced: {formatSyncTime(lastSync)}
              </Text>
            ) : null}
          </View>
        </View>

        <View style={styles.heroActions}>
          <View style={styles.actionCol}>
            <HwPrimaryButton
              label={linkState === 'syncing' ? 'Syncing…' : 'Sync'}
              icon="sync"
              disabled={!linked}
              loading={linkState === 'syncing'}
              onPress={() => void sync()}
            />
          </View>
          {linked ? (
            <View style={styles.actionCol}>
              <HwPrimaryButton
                label="Disconnect"
                icon="close-circle-outline"
                secondary
                onPress={() => void disconnect()}
              />
            </View>
          ) : null}
        </View>
      </HwCard>

      {/* Primary Device Features */}
      <HwCard>
        <HwListRow
          first
          icon="color-palette-outline"
          iconColor={HW.primary}
          title="Watch faces"
          subtitle="Manage and upload watch faces"
          onPress={() => router.push('/watch/faces')}
        />
        <HwListRow
          icon="heart-outline"
          iconColor={HW.accentPink}
          title="Health monitoring"
          subtitle="TruSleep, continuous HR, SpO₂ & stress"
          onPress={() => router.push('/settings/health-monitoring', OPEN_IN_STACK)}
        />
        <HwListRow
          icon="notifications-outline"
          iconColor={HW.accentSky}
          title="Notifications"
          subtitle="Choose apps to forward to your watch"
          onPress={() => router.push('/settings/notifications', OPEN_IN_STACK)}
        />
        <HwListRow
          icon="chatbubble-ellipses-outline"
          iconColor={HW.tertiary}
          title="Quick replies"
          subtitle="Customize short replies on supported watches"
          onPress={() => router.push('/settings/quick-replies', OPEN_IN_STACK)}
        />
        <HwListRow
          icon="alarm-outline"
          iconColor={HW.accentYellow}
          title="Alarm"
          subtitle="Watch alarms and reminders"
          onPress={() => router.push('/watch/alarms')}
        />
        <HwListRow
          icon="partly-sunny-outline"
          iconColor={HW.accentSky}
          title="Weather reports"
          subtitle="Sync local forecast to your watch"
          onPress={() => router.push('/settings/weather', OPEN_IN_STACK)}
        />
        <HwListRow
          icon="search-outline"
          iconColor={HW.primary}
          title={finding ? 'Ringing watch…' : 'Find device'}
          subtitle="Make your watch ring or vibrate"
          onPress={() => void triggerFindWatch()}
        />
        <HwListRow
          icon="shield-checkmark-outline"
          iconColor={protectionOk ? HW.accentGreen : HW.accentYellow}
          title="Band connection protection"
          subtitle="Keep watch connected in background"
          value={protectionOk ? 'Protected' : 'Check setup'}
          valueColor={protectionOk ? HW.accentGreen : HW.accentYellow}
          onPress={() => router.push('/settings/connection-protection', OPEN_IN_STACK)}
        />
      </HwCard>

      {/* More Watch Tools */}
      <HwSectionTitle title="More watch tools" />
      <HwCard>
        <HwListRow
          first
          icon="images-outline"
          title="Photo watch faces"
          onPress={() => router.push('/watch/photos')}
        />
        <HwListRow
          icon="trail-sign-outline"
          title="Routes"
          onPress={() => router.push('/routes')}
        />
        <HwListRow
          icon="medical-outline"
          iconColor={HW.error}
          title="Safety & SOS relay"
          onPress={() => router.push('/settings/safety', OPEN_IN_STACK)}
        />
        <HwListRow
          icon="musical-notes-outline"
          title="Music playback control"
          onPress={() => router.push('/settings/watch-music', OPEN_IN_STACK)}
        />
      </HwCard>

      {/* Pair / Switch Watch */}
      <HwSectionTitle title="Pair or switch device" />
      <AvailableWatchesSection permission={permission} bonded={bonded} />
      <BindConfirmDialog />
    </HwScreen>
  );
}

const styles = StyleSheet.create({
  addBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: HW.surfaceCard,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroCard: { padding: HW_SPACE.xl, gap: HW_SPACE.lg },
  heroTop: { flexDirection: 'row', alignItems: 'center', gap: HW_SPACE.lg },
  watchAvatar: {
    width: 60,
    height: 60,
    borderRadius: 20,
    backgroundColor: HW.surfaceHigh,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroInfo: { flex: 1, gap: 4 },
  deviceName: { color: HW.text, fontSize: 19, lineHeight: 24 },
  statusRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  statusText: { fontSize: 13, lineHeight: 18 },
  batteryText: { color: HW.text, fontSize: 13, lineHeight: 18 },
  muted: { color: HW.textMuted, fontSize: 12, lineHeight: 16 },
  heroActions: { flexDirection: 'row', gap: HW_SPACE.md },
  actionCol: { flex: 1 },
});
