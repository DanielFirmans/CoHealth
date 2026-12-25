import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';

import { appAlert } from '@/components/AppAlert';

import { PressableScale } from '@/components/PressableScale';
import { openCrossTab, openSettingsFromTab } from '@/components/returnOrigin';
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
import { hasNative, HuaweiWear } from '@/wear';

import { HwCard, HwHeader, HwListRow, HwModal, HwPill, HwPrimaryButton, HwScreen, HwSectionTitle } from './components';
import { HW, HW_RADIUS, HW_SPACE, useHwColors, type HwPalette } from './tokens';

/**
 * `Devices` tab screen (`src/app/watch/index.tsx`).
 * Supports live watch sync, custom watch rename, Find Device Start/Stop, and clean cross-tab navigation.
 */
export function HuaweiDevicesScreen() {
  const router = useRouter();
  const { fonts } = useTheme();
  const hw = useHwColors();
  const styles = useMemo(() => makeStyles(hw), [hw]);
  const watch = useWatch();
  const permission = useBluetoothPermission();
  const granted = permission.status === 'granted';
  const bonded = useBondedDevices(granted);
  const { status: bgStatus } = useBackgroundStatus();
  const restrictions = useBackgroundRestrictions();
  const [finding, setFinding] = useState(false);
  const [ringing, setRinging] = useState(false);

  // Watch rename modal
  const [renameOpen, setRenameOpen] = useState(false);
  const [aliasDraft, setAliasDraft] = useState('');
  const [renaming, setRenaming] = useState(false);

  const { device, watches, watchActions, linkState, battery, lastSync, sync, connect, disconnect } = watch;
  const linked = isLinkUp(linkState);
  const connecting = linkState === 'connecting' || linkState === 'authenticating' || linkState === 'initializing';
  const activeRow = device ? watches.find((w) => w.address.toUpperCase() === device.address.toUpperCase()) : null;
  const rememberedWatch = activeRow ?? watches[0] ?? null;
  const baseWatchName = device
    ? shownName(activeWatchName(device, watches))
    : rememberedWatch
      ? shownName(rememberedWatch.alias?.trim() || rememberedWatch.name || rememberedWatch.address)
      : null;
  const watchTitle = baseWatchName
    ? linked
      ? baseWatchName
      : connecting
        ? `${baseWatchName} (Connecting)`
        : `${baseWatchName} (Disconnect)`
    : 'No device paired';
  const targetAddress = device?.address ?? rememberedWatch?.address ?? null;
  const protectionOk =
    bgStatus.enabled &&
    (!restrictions || (restrictions.ignoringBatteryOptimizations && !restrictions.backgroundRestricted));

  const startFindWatch = async () => {
    if (!linked) {
      appAlert('Watch disconnected', 'Connect your watch first to ring or vibrate it.');
      return;
    }
    setFinding(true);
    try {
      await HuaweiWear.findWatch(true);
      setRinging(true);
    } catch (e) {
      appAlert('Find device failed', e instanceof Error ? e.message : String(e));
    } finally {
      setFinding(false);
    }
  };

  const stopFindWatch = async () => {
    setFinding(true);
    try {
      await HuaweiWear.findWatch(false);
    } catch (e) {
      appAlert('Stop failed', e instanceof Error ? e.message : String(e));
    } finally {
      setRinging(false);
      setFinding(false);
    }
  };

  const openRename = () => {
    if (!targetAddress) return;
    setAliasDraft(rememberedWatch?.alias ?? '');
    setRenameOpen(true);
  };

  const saveRename = async (next: string) => {
    if (!targetAddress) return;
    setRenaming(true);
    const trimmed = next.trim().slice(0, 40);
    try {
      await watchActions.rename(targetAddress, trimmed);
      if (hasNative('setWatchAlias')) {
        HuaweiWear.setWatchAlias(trimmed || null);
      }
      setRenameOpen(false);
    } catch (e) {
      appAlert('Rename failed', e instanceof Error ? e.message : String(e));
    } finally {
      setRenaming(false);
    }
  };

  const openSetting = (href: `/settings/${string}`) => openSettingsFromTab(router, href, '/watch');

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
            <View style={styles.nameRow}>
              <Text numberOfLines={1} style={[styles.deviceName, { fontFamily: fonts.bold }]}>
                {watchTitle}
              </Text>
              {targetAddress ? (
                <PressableScale
                  accessibilityRole="button"
                  accessibilityLabel="Rename watch"
                  onPress={openRename}
                  style={styles.renameBtn}>
                  <Ionicons name="pencil" size={14} color={HW.primary} />
                </PressableScale>
              ) : null}
            </View>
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
            {linked ? (
              <HwPrimaryButton
                label={linkState === 'syncing' ? 'Syncing…' : 'Sync'}
                icon="sync"
                loading={linkState === 'syncing'}
                onPress={() => void sync()}
              />
            ) : targetAddress ? (
              <HwPrimaryButton
                label={connecting ? 'Connecting…' : 'Connect'}
                icon="bluetooth"
                loading={connecting}
                disabled={connecting}
                onPress={() => void connect(targetAddress)}
              />
            ) : (
              <HwPrimaryButton
                label="Scan watches"
                icon="search"
                onPress={() => {
                  if (!granted) void permission.request();
                  else {
                    void bonded.reload();
                    void bonded.startScan();
                  }
                }}
              />
            )}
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
          onPress={() => openSetting('/settings/health-monitoring')}
        />
        <HwListRow
          icon="notifications-outline"
          iconColor={HW.accentSky}
          title="Notifications"
          subtitle="Choose apps to forward to your watch"
          onPress={() => openSetting('/settings/notifications')}
        />
        <HwListRow
          icon="chatbubble-ellipses-outline"
          iconColor={HW.tertiary}
          title="Quick replies"
          subtitle="Customize short replies on supported watches"
          onPress={() => openSetting('/settings/quick-replies')}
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
          onPress={() => openSetting('/settings/weather')}
        />
        <HwListRow
          icon="search-outline"
          iconColor={ringing ? HW.error : HW.primary}
          title={ringing ? 'Ringing watch…' : finding ? 'Sending signal…' : 'Find device'}
          subtitle={ringing ? 'Tap Stop to silence your watch' : 'Make your watch ring or vibrate'}
          onPress={ringing ? () => void stopFindWatch() : () => void startFindWatch()}
          right={
            ringing ? (
              <HwPill label="Stop" active color={HW.error} onPress={() => void stopFindWatch()} />
            ) : undefined
          }
        />
        <HwListRow
          icon="shield-checkmark-outline"
          iconColor={protectionOk ? HW.accentGreen : HW.accentYellow}
          title="Band connection protection"
          subtitle="Keep watch connected in background"
          value={protectionOk ? 'Protected' : 'Check setup'}
          valueColor={protectionOk ? HW.accentGreen : HW.accentYellow}
          onPress={() => openSetting('/settings/connection-protection')}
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
          onPress={() => openCrossTab(router, '/routes', '/watch')}
        />
        <HwListRow
          icon="medical-outline"
          iconColor={HW.error}
          title="Safety & SOS relay"
          onPress={() => openSetting('/settings/safety')}
        />
        <HwListRow
          icon="musical-notes-outline"
          title="Music playback control"
          onPress={() => openSetting('/settings/watch-music')}
        />
      </HwCard>

      {/* Pair / Switch Watch */}
      <HwSectionTitle title="Pair or switch device" />
      <AvailableWatchesSection permission={permission} bonded={bonded} />
      <BindConfirmDialog />

      {/* Custom Watch Name Modal */}
      <HwModal visible={renameOpen} title="Custom watch name" onClose={() => setRenameOpen(false)}>
        <Text style={[styles.muted, { fontFamily: fonts.regular }]}>
          Shown on Today, Devices, and connection notifications. Leave blank to restore {baseWatchName ?? 'default name'}.
        </Text>
        <TextInput
          value={aliasDraft}
          onChangeText={setAliasDraft}
          placeholder={baseWatchName ?? 'Watch name'}
          placeholderTextColor={HW.textMuted}
          maxLength={40}
          autoFocus
          style={[styles.renameInput, { fontFamily: fonts.medium }]}
        />
        <View style={styles.heroActions}>
          {rememberedWatch?.alias ? (
            <View style={styles.actionCol}>
              <HwPrimaryButton
                label="Reset"
                secondary
                loading={renaming}
                onPress={() => void saveRename('')}
              />
            </View>
          ) : null}
          <View style={styles.actionCol}>
            <HwPrimaryButton
              label="Save"
              icon="checkmark"
              loading={renaming}
              onPress={() => void saveRename(aliasDraft)}
            />
          </View>
        </View>
      </HwModal>
    </HwScreen>
  );
}

function makeStyles(hw: HwPalette) {
  return StyleSheet.create({
  addBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: hw.surfaceCard,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroCard: { padding: HW_SPACE.xl, gap: HW_SPACE.lg },
  heroTop: { flexDirection: 'row', alignItems: 'center', gap: HW_SPACE.lg },
  watchAvatar: {
    width: 60,
    height: 60,
    borderRadius: 20,
    backgroundColor: hw.surfaceHigh,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroInfo: { flex: 1, gap: 4 },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  deviceName: { color: hw.text, fontSize: 19, lineHeight: 24, flexShrink: 1 },
  renameBtn: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: 'rgba(249,105,40,0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  statusRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  statusText: { fontSize: 13, lineHeight: 18 },
  batteryText: { color: hw.text, fontSize: 13, lineHeight: 18 },
  muted: { color: hw.textMuted, fontSize: 12, lineHeight: 16 },
  heroActions: { flexDirection: 'row', gap: HW_SPACE.md },
  actionCol: { flex: 1 },
  renameInput: {
    backgroundColor: hw.surfaceCard,
    color: hw.text,
    borderRadius: HW_RADIUS.md,
    borderWidth: 1,
    borderColor: hw.outlineVariant,
    paddingHorizontal: HW_SPACE.md,
    paddingVertical: 12,
    fontSize: 16,
  },
});
}
