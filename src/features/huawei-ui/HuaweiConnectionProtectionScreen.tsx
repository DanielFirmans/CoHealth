import { useState } from 'react';
import { PermissionsAndroid, Platform, StyleSheet, Text, View } from 'react-native';

import { VENDOR_NAMES } from '@/features/device/batteryLimits';
import { useBackgroundRestrictions, useBatteryScreens } from '@/features/device/useBackgroundRestrictions';
import { ensureBluetoothConnect } from '@/features/device/useBluetoothPermission';
import { useBackgroundStatus } from '@/features/settings/useBackgroundStatus';
import { errorMessage } from '@/format';
import { useTheme } from '@/theme';
import { HuaweiWear } from '@/wear';

import { HwCard, HwHeader, HwListRow, HwPill, HwPrimaryButton, HwScreen, HwSectionTitle, HwToggleRow } from './components';
import { HW, HW_SPACE } from './tokens';

const INTERVAL_MINUTES = [15, 30, 60, 120] as const;

/**
 * Stitch `Connection protection` screen wired to `WatchService` background link,
 * Android battery optimization exemption, and OEM auto-start screens.
 */
export function HuaweiConnectionProtectionScreen() {
  const { fonts } = useTheme();
  const { status, refresh } = useBackgroundStatus();
  const restrictions = useBackgroundRestrictions();
  const { failed, openBattery, openAutoStart } = useBatteryScreens();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const toggleBackground = async (next: boolean) => {
    setBusy(true);
    setError(null);
    try {
      if (!next) {
        await HuaweiWear.setBackgroundEnabled(null);
        return;
      }
      if (!status.address) {
        setError('Connect a watch first.');
        return;
      }
      if (Platform.OS === 'android' && Number(Platform.Version) >= 33) {
        await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS);
      }
      if ((await ensureBluetoothConnect()) !== 'granted') {
        setError('Bluetooth permission is required to keep the watch connected.');
        return;
      }
      await HuaweiWear.setBackgroundEnabled(status.address);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
      refresh();
    }
  };

  const setInterval = async (min: number) => {
    setBusy(true);
    try {
      await HuaweiWear.setSyncIntervalMinutes(min);
    } finally {
      setBusy(false);
      refresh();
    }
  };

  const batteryOk = restrictions?.ignoringBatteryOptimizations ?? true;
  const vendor = restrictions?.autoStartVendor ?? null;

  return (
    <HwScreen>
      <HwHeader title="Connection protection" back />

      <Text style={[styles.lead, { fontFamily: fonts.regular }]}>
        Keep your watch connected even when CoHealth is swiped from recent apps, so notifications, workouts, and step sync stay reliable.
      </Text>

      {restrictions ? (
        <Text style={[styles.brandLine, { fontFamily: fonts.bold }]}>
          Device: {restrictions.manufacturer}
        </Text>
      ) : null}

      {error ? (
        <HwCard>
          <Text style={[styles.err, { fontFamily: fonts.medium }]}>{error}</Text>
        </HwCard>
      ) : null}

      {/* Background Service Switch */}
      <HwCard>
        <HwToggleRow
          first
          icon="sync"
          iconColor={HW.primary}
          title="Keep watch connected in background"
          subtitle={
            status.running
              ? `Active · ${status.name ?? status.address ?? 'Watch'}`
              : status.address
                ? 'Service stopped · Tap to keep watch alive'
                : 'Connect your watch first'
          }
          value={status.enabled}
          disabled={busy || (!status.enabled && !status.address)}
          onValueChange={(v) => void toggleBackground(v)}
        />
      </HwCard>

      {/* Sync Interval */}
      <HwSectionTitle title="Background sync interval" />
      <View style={styles.intervals}>
        {INTERVAL_MINUTES.map((m) => (
          <HwPill
            key={m}
            label={m >= 60 ? `${m / 60} h` : `${m} min`}
            active={status.syncIntervalMinutes === m}
            onPress={() => void setInterval(m)}
          />
        ))}
      </View>

      {/* Android Optimization Cards matching Stitch */}
      <HwSectionTitle title="System battery & launch setup" />
      <HwCard style={styles.stepCard}>
        <Text style={[styles.cardTitle, { fontFamily: fonts.bold }]}>Ignore battery optimisation</Text>
        <Text style={[styles.cardDesc, { fontFamily: fonts.regular }]}>
          {batteryOk
            ? 'CoHealth is already exempt from battery optimization.'
            : 'Keeps CoHealth running in the background so your band stays connected with the screen off.'}
        </Text>
        <HwPrimaryButton
          label={batteryOk ? 'Review Battery Settings' : 'Allow Unrestricted Battery'}
          secondary={batteryOk}
          onPress={openBattery}
        />
      </HwCard>

      {vendor ? (
        <HwCard style={styles.stepCard}>
          <Text style={[styles.cardTitle, { fontFamily: fonts.bold }]}>App auto launch ({VENDOR_NAMES[vendor]})</Text>
          <Text style={[styles.cardDesc, { fontFamily: fonts.regular }]}>
            Allows CoHealth to restart automatically in the background on {VENDOR_NAMES[vendor]} devices.
          </Text>
          <HwPrimaryButton label="Open Auto-Start Settings" secondary onPress={openAutoStart} />
        </HwCard>
      ) : null}

      {failed ? (
        <HwCard>
          <Text style={[styles.err, { fontFamily: fonts.regular }]}>
            Could not open that system page automatically. Open Android Settings → Apps → CoHealth → Battery → Unrestricted.
          </Text>
        </HwCard>
      ) : null}

      <HwCard>
        <HwListRow
          first
          icon="information-circle-outline"
          title="Background service status"
          value={status.running ? 'Running' : 'Stopped'}
          valueColor={status.running ? HW.accentGreen : HW.textMuted}
        />
        <HwListRow
          icon="battery-charging-outline"
          title="Battery optimization"
          value={batteryOk ? 'Exempt' : 'Restricted'}
          valueColor={batteryOk ? HW.accentGreen : HW.accentYellow}
        />
      </HwCard>
    </HwScreen>
  );
}

const styles = StyleSheet.create({
  lead: { color: HW.textMuted, fontSize: 13, lineHeight: 19 },
  brandLine: { color: HW.text, fontSize: 15, lineHeight: 20 },
  err: { color: HW.error, fontSize: 13, lineHeight: 18 },
  intervals: { flexDirection: 'row', gap: HW_SPACE.sm },
  stepCard: { gap: HW_SPACE.sm },
  cardTitle: { color: HW.text, fontSize: 15, lineHeight: 20 },
  cardDesc: { color: HW.textMuted, fontSize: 13, lineHeight: 18 },
});
