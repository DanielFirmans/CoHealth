import { useEventListener } from 'expo';
import { useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { useNativeRefresh } from '@/features/settings/useNativeRefresh';
import { errorMessage } from '@/format';
import { useTheme } from '@/theme';
import { HuaweiWear, type HealthSensorsUpdate } from '@/wear';

import { HwCard, HwHeader, HwListRow, HwPill, HwScreen, HwSectionTitle, HwToggleRow } from './components';
import { HW } from './tokens';

/**
 * Stitch `Health monitoring` screen wired directly to `HuaweiWear` sensor switches.
 * Unsupported firmware features (`Sleep breathing awareness`, `Pulse wave arrhythmia`) are omitted.
 */
export function HuaweiHealthMonitoringScreen() {
  const router = useRouter();
  const { fonts } = useTheme();
  const [sensors, setSensors] = useState(() => HuaweiWear.getHealthSensors());
  const [stress, setStress] = useState(() => HuaweiWear.getStressStatus());
  const [busy, setBusy] = useState(false);
  const [calibratingLeft, setCalibratingLeft] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(() => {
    setSensors(HuaweiWear.getHealthSensors());
    setStress(HuaweiWear.getStressStatus());
  }, []);
  useNativeRefresh(refresh);

  useEventListener(HuaweiWear, 'onHrvProgress', (ev) => {
    if (calibratingLeft !== null || busy) {
      setCalibratingLeft(ev.secondsLeft > 0 ? ev.secondsLeft : null);
    }
  });

  const updateSensor = async (patch: Partial<HealthSensorsUpdate>) => {
    setBusy(true);
    setError(null);
    try {
      await HuaweiWear.setHealthSensors({
        automaticHeartRate: sensors.automaticHeartRate,
        automaticSpo2: sensors.automaticSpo2,
        truSleep: sensors.truSleep,
        highHeartRateAlert: sensors.highHeartRateAlert,
        lowHeartRateAlert: sensors.lowHeartRateAlert,
        ...patch,
      });
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
      refresh();
    }
  };

  const toggleStress = async (enabled: boolean) => {
    if (busy) return;
    setBusy(true);
    setError(null);
    if (enabled && !stress.lastCalibratedAt) {
      setCalibratingLeft(60);
    }
    try {
      setStress(await HuaweiWear.setAutomaticStress(enabled));
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setCalibratingLeft(null);
      setBusy(false);
      refresh();
    }
  };

  const cancelCalibration = () => {
    void HuaweiWear.cancelHrvMeasurement();
    setCalibratingLeft(null);
  };

  const supported = sensors.supported;
  const off = (key: keyof NonNullable<typeof supported>) => supported !== null && !supported[key];
  const stressUnsupported = supported !== null && (!stress.supported || stress.knownSupported === false);

  return (
    <HwScreen>
      <HwHeader title="Health monitoring" back />

      {supported === null ? (
        <HwCard>
          <Text style={[styles.notice, { fontFamily: fonts.regular }]}>
            Watch not connected. Changes will be saved and sent the next time your watch connects.
          </Text>
        </HwCard>
      ) : null}

      {calibratingLeft !== null ? (
        <HwCard>
          <View style={styles.calibRow}>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={[styles.calibTitle, { fontFamily: fonts.bold }]}>
                Calibrating stress sensor ({calibratingLeft}s)
              </Text>
              <Text style={[styles.notice, { fontFamily: fonts.regular }]}>
                Keep your watch snug on your wrist and sit still until calibration completes.
              </Text>
            </View>
            <HwPill label="Cancel" color={HW.error} active onPress={cancelCalibration} />
          </View>
        </HwCard>
      ) : null}

      {error ? (
        <HwCard>
          <Text style={[styles.errorText, { fontFamily: fonts.medium }]}>{error}</Text>
        </HwCard>
      ) : null}

      <HwCard>
        <HwToggleRow
          first
          icon="moon"
          iconColor={HW.secondary}
          title="HUAWEI TruSleep™"
          subtitle={off('truSleep') ? 'Not supported on this watch' : 'Detailed sleep stage & score tracking'}
          value={sensors.truSleep}
          disabled={busy || off('truSleep')}
          onValueChange={(v) => void updateSensor({ truSleep: v })}
        />
        <HwToggleRow
          icon="heart"
          iconColor={HW.accentPink}
          title="Continuous heart rate monitoring"
          subtitle={off('heartRate') ? 'Not supported on this watch' : '24-hour heart rate tracking'}
          value={sensors.automaticHeartRate}
          disabled={busy || off('heartRate')}
          onValueChange={(v) => void updateSensor({ automaticHeartRate: v })}
        />
        <HwToggleRow
          icon="water"
          iconColor={HW.accentSky}
          title="Automatic SpO₂"
          subtitle={off('spo2') ? 'Not supported on this watch' : 'Periodic blood oxygen monitoring'}
          value={sensors.automaticSpo2}
          disabled={busy || off('spo2')}
          onValueChange={(v) => void updateSensor({ automaticSpo2: v })}
        />
        <HwToggleRow
          icon="happy-outline"
          iconColor={HW.accentYellow}
          title="Automatic stress monitoring"
          subtitle={stressUnsupported ? 'Not supported on this watch' : 'Measure stress automatically'}
          value={stress.enabled}
          disabled={busy || supported === null || stressUnsupported}
          onValueChange={(v) => void toggleStress(v)}
        />
      </HwCard>

      <HwSectionTitle title="Heart rate alerts" />
      <HwCard>
        <HwListRow
          first
          icon="alert-circle-outline"
          iconColor={HW.accentRed}
          title="High & low heart rate alerts"
          subtitle={`High: ${sensors.highHeartRateAlert > 0 ? `${sensors.highHeartRateAlert} bpm` : 'Off'} · Low: ${sensors.lowHeartRateAlert > 0 ? `${sensors.lowHeartRateAlert} bpm` : 'Off'}`}
          onPress={() => router.push('/settings/sync')}
        />
      </HwCard>
    </HwScreen>
  );
}

const styles = StyleSheet.create({
  notice: { color: HW.textMuted, fontSize: 13, lineHeight: 18 },
  errorText: { color: HW.error, fontSize: 13, lineHeight: 18 },
  calibRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  calibTitle: { color: HW.primary, fontSize: 14 },
});
