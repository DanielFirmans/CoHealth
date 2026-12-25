import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import Storage from 'expo-sqlite/kv-store';
import { useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';

import { OPEN_IN_STACK } from '@/components/navigation';
import { PressableScale } from '@/components/PressableScale';
import { openCrossTab } from '@/components/returnOrigin';
import { isLinkUp } from '@/features/device/linkState';
import { shownName } from '@/features/device/shownName';
import { activeWatchName } from '@/features/device/watchName';
import { useCoros } from '@/state/CorosProvider';
import { useStrava } from '@/state/StravaProvider';
import { useWatch } from '@/state/WatchProvider';
import { useTheme } from '@/theme';

import { HwCard, HwHeader, HwListRow, HwModal, HwPrimaryButton, HwScreen, HwSectionTitle } from './components';
import { HW, HW_RADIUS, HW_SPACE, useHwColors } from './tokens';

const DISPLAY_NAME_KEY = 'cohealth.profile.displayName';

function readCustomDisplayName(): string {
  try {
    return Storage.getItemSync(DISPLAY_NAME_KEY)?.trim() ?? '';
  } catch {
    return '';
  }
}

/**
 * `Me` tab screen (`src/app/settings/index.tsx`).
 * Custom display name falls back to COROS nickname/email when left empty.
 */
export function HuaweiMeScreen() {
  const router = useRouter();
  const { fonts } = useTheme();
  const hw = useHwColors();
  const { device, watches, linkState } = useWatch();
  const strava = useStrava();
  const coros = useCoros();

  const [customName, setCustomName] = useState<string>(() => readCustomDisplayName());
  const [nameModalOpen, setNameModalOpen] = useState(false);
  const [nameDraft, setNameDraft] = useState('');

  const stravaConnected = strava.settings.connectedAt !== null || strava.webConnectedAt !== null;
  const corosConnected = coros.connected;
  const corosDefaultName =
    coros.settings.nickname?.trim() ||
    coros.settings.email?.split('@')[0] ||
    (device ? shownName(activeWatchName(device, watches)) : 'CoHealth User');
  const displayName = customName || corosDefaultName;

  const openNameEditor = () => {
    setNameDraft(customName);
    setNameModalOpen(true);
  };

  const saveDisplayName = (value: string) => {
    const clean = value.trim().slice(0, 40);
    setCustomName(clean);
    try {
      if (clean) Storage.setItemSync(DISPLAY_NAME_KEY, clean);
      else Storage.removeItemSync(DISPLAY_NAME_KEY);
    } catch {
      // Non-fatal
    }
    setNameModalOpen(false);
  };

  return (
    <HwScreen padBottom={24}>
      <HwHeader
        title="Me"
        right={
          <PressableScale
            accessibilityRole="button"
            accessibilityLabel="App settings"
            onPress={() => router.push('/settings/app-settings', OPEN_IN_STACK)}
            style={[styles.iconBtn, { backgroundColor: hw.surfaceCard }]}>
            <Ionicons name="settings-outline" size={20} color={hw.text} />
          </PressableScale>
        }
      />

      {/* Profile Identity Strip */}
      <HwCard onPress={() => router.push('/settings/profile', OPEN_IN_STACK)} style={styles.profileCard}>
        <View style={styles.avatar}>
          <Ionicons name="person" size={26} color={HW.primary} />
        </View>
        <View style={styles.profileInfo}>
          <Text numberOfLines={1} style={[styles.profileName, { color: hw.text, fontFamily: fonts.bold }]}>
            {displayName}
          </Text>
          <Text numberOfLines={1} style={[styles.profileSub, { color: hw.textMuted, fontFamily: fonts.regular }]}>
            {isLinkUp(linkState) && device
              ? `${shownName(activeWatchName(device, watches))} connected`
              : 'Tap to edit body profile & stats'}
          </Text>
        </View>
        <PressableScale
          accessibilityRole="button"
          accessibilityLabel="Edit display name"
          onPress={openNameEditor}
          style={styles.editNameBtn}>
          <Ionicons name="pencil" size={16} color={HW.primary} />
        </PressableScale>
      </HwCard>

      {/* Weekly / Monthly Report Card */}
      <HwCard onPress={() => openCrossTab(router, '/reports', '/settings')} style={styles.reportCard}>
        <View style={styles.reportLeft}>
          <View style={styles.reportIcon}>
            <Ionicons name="document-text-outline" size={20} color={HW.primary} />
          </View>
          <View style={styles.reportText}>
            <Text style={[styles.reportTitle, { color: hw.text, fontFamily: fonts.bold }]}>Weekly/Monthly report</Text>
            <Text style={[styles.profileSub, { color: hw.textMuted, fontFamily: fonts.regular }]}>View your activity summary</Text>
          </View>
        </View>
        <Ionicons name="chevron-forward" size={18} color={hw.textMuted} />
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
          icon="podium-outline"
          iconColor={HW.accentYellow}
          title="My activities"
          subtitle="Workout history & splits"
          onPress={() => openCrossTab(router, '/workouts/records', '/settings')}
        />
        <HwListRow
          icon="trail-sign-outline"
          iconColor={HW.accentSky}
          title="My routes"
          subtitle="Saved GPX/TCX routes & loop planner"
          onPress={() => openCrossTab(router, '/routes', '/settings')}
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
          subtitle="Goals, HR zones, language & sync"
          onPress={() => router.push('/settings/app-settings', OPEN_IN_STACK)}
        />
        <HwListRow
          icon="shield-checkmark-outline"
          iconColor={HW.tertiary}
          title="Privacy management"
          subtitle="Permissions, connected services & local data"
          onPress={() => router.push('/settings/privacy', OPEN_IN_STACK)}
        />
        <HwListRow
          icon="information-circle-outline"
          title="About"
          onPress={() => router.push('/settings/about', OPEN_IN_STACK)}
        />
      </HwCard>

      {/* Custom Display Name Modal */}
      <HwModal visible={nameModalOpen} title="Display name" onClose={() => setNameModalOpen(false)}>
        <Text style={[styles.profileSub, { color: hw.textMuted, fontFamily: fonts.regular }]}>
          Leave blank to use your COROS name ({corosDefaultName}).
        </Text>
        <TextInput
          value={nameDraft}
          onChangeText={setNameDraft}
          placeholder={corosDefaultName}
          placeholderTextColor={hw.textMuted}
          maxLength={40}
          autoFocus
          style={[styles.nameInput, { backgroundColor: hw.surfaceCard, color: hw.text, borderColor: hw.outlineVariant, fontFamily: fonts.medium }]}
        />
        <View style={styles.modalBtnRow}>
          {customName ? (
            <View style={styles.modalBtnCol}>
              <HwPrimaryButton label="Reset to default" secondary onPress={() => saveDisplayName('')} />
            </View>
          ) : null}
          <View style={styles.modalBtnCol}>
            <HwPrimaryButton label="Save" icon="checkmark" onPress={() => saveDisplayName(nameDraft)} />
          </View>
        </View>
      </HwModal>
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
  editNameBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: 'rgba(249,105,40,0.14)',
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
  nameInput: {
    backgroundColor: HW.surfaceCard,
    color: HW.text,
    borderRadius: HW_RADIUS.md,
    borderWidth: 1,
    borderColor: HW.outlineVariant,
    paddingHorizontal: HW_SPACE.md,
    paddingVertical: 12,
    fontSize: 16,
  },
  modalBtnRow: { flexDirection: 'row', gap: HW_SPACE.sm },
  modalBtnCol: { flex: 1 },
});
