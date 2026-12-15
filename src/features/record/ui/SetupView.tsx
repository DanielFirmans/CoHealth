import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useMemo, useState, type ComponentProps } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { OPEN_IN_STACK } from '@/components/navigation';
import { PressableScale } from '@/components/PressableScale';
import { openCrossTab } from '@/components/returnOrigin';
import { SwitchRow } from '@/components/SwitchRow';
import { Notice } from '@/components/States';
import { useOverlayRoute } from '@/features/live/overlayRoute';
import { RoutePicker } from '@/features/live/ui/RouteOverlayButton';
import { SPORT_ROWS, type ManualSport } from '@/features/workouts/manual';
import { sportLabel } from '@/features/workouts/sportLabel';
import { errorMessage } from '@/format';
import { useRecorder } from '@/state/RecorderProvider';
import { useSensors } from '@/state/SensorsProvider';
import { useWatch } from '@/state/WatchProvider';
import { spacing, useColors } from '@/theme';

import { hasWatch, setBandStartEnabled, useBandStartEnabled } from '../bandLink';
import { bandSportCode } from '../bandLinkCore';
import { canPrepare, gpsChip, permissionPlan } from './format';
import { GpsLine } from './GpsLine';
import { PermissionCards, useRecordPermissions } from './PermissionGate';
import { MapBackdrop } from './RecordBackdrop';
import { RecordStage } from './RecordStage';
import { StartButton } from './StartButton';
import { StatPreview } from './StatPreview';
import { useBandSegment, useGpsSegment, useSensorsSegment, useStepsSegment } from './statusSegments';
import { useGpsWarmUp } from './useGpsWarmUp';

const LOCATION_DENIED = 'ERR_LOCATION_PERMISSION';
const EXTRAS_MAX_SHARE = 0.28;

interface SetupViewProps {
  sport: ManualSport;
  onSport: (sport: ManualSport) => void;
  notice: string | null;
  onBack: () => void;
}

/**
 * Clean pre-start recording stage: full map backdrop with floating map controls,
 * status pill, start button, and quiet quick links. Sport type is picked after finishing.
 */
export function SetupView({ sport, notice, onBack }: SetupViewProps) {
  const { t } = useTranslation('workouts');
  const router = useRouter();
  const { height } = useWindowDimensions();
  const { prepare, snapshot } = useRecorder();
  const { saved, hub } = useSensors();
  const { linkState, device } = useWatch();
  const overlay = useOverlayRoute();
  const bandStart = useBandStartEnabled();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [routePickerOpen, setRoutePickerOpen] = useState(false);

  const autoSensors = saved.filter((s) => s.autoConnect);
  const plan = permissionPlan(sport, autoSensors.length);
  const permissions = useRecordPermissions(plan, hub.bluetooth);
  const allowed = canPrepare(plan, permissions.location, permissions.bluetooth);
  const warming = plan.location && permissions.location === 'granted';
  useGpsWarmUp(sport, warming);

  const fix = warming ? snapshot.fix : null;
  const chip = gpsChip(plan, permissions.location, fix);
  const gpsSegment = useGpsSegment(chip, fix);
  const sensorsSegment = useSensorsSegment(autoSensors.length, () =>
    openCrossTab(router, '/watch/sensors', '/workouts/record', OPEN_IN_STACK),
  );
  const stepsSegment = useStepsSegment(permissions.steps === 'granted', () => {});
  const bandSegment = useBandSegment(linkState, () => openCrossTab(router, '/watch', '/workouts/record'));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const watchKnown = useMemo(() => device !== null || hasWatch(), [device, linkState]);
  const showBand = watchKnown && bandStart && bandSportCode(sport) !== null;
  const segments = [gpsSegment, sensorsSegment, ...(plan.steps ? [stepsSegment] : []), ...(showBand ? [bandSegment] : [])];

  const start = async () => {
    setBusy(true);
    setError(null);
    try {
      await prepare(sport, sportLabel(SPORT_ROWS[sport].name));
    } catch (e) {
      if ((e as { code?: unknown } | null)?.code === LOCATION_DENIED) permissions.locationRefused();
      else setError(t('record.setup.prepareError', { error: errorMessage(e) }));
    } finally {
      setBusy(false);
    }
  };

  return (
    <RecordStage
      onBack={onBack}
      segments={segments}
      backdrop={
        <MapBackdrop
          position={snapshot.position}
          location={permissions.location}
          route={overlay.selected?.line ?? null}
          routeColor={overlay.color}
        />
      }>
      <ScrollView
        style={[styles.extras, { maxHeight: height * EXTRAS_MAX_SHARE }]}
        contentContainerStyle={styles.extrasContent}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}>
        {notice ? <Notice icon="information-circle">{notice}</Notice> : null}
        {error ? <Notice tone="danger">{error}</Notice> : null}
        {chip === 'fair' || chip === 'weak' ? <GpsLine fix={snapshot.fix} /> : null}
        {device !== null && plan.location ? (
          <SwitchRow
            icon="watch-outline"
            label={t('record.bandLink.setting')}
            value={bandStart}
            onValueChange={setBandStartEnabled}
          />
        ) : null}
        {autoSensors.length > 0 && hub.bluetooth === 'off' ? <Notice icon="bluetooth">{t('record.setup.bluetoothOff')}</Notice> : null}
        <PermissionCards permissions={permissions} plan={plan} />
      </ScrollView>

      <StatPreview sport={sport} layout="row" />
      <StartButton label={t('record.setup.start')} disabled={!allowed} loading={busy} onPress={() => void start()} />

      <View style={styles.actions}>
        <TextAction
          icon="trail-sign-outline"
          label={overlay.selected ? overlay.selected.route.name : t('record.setup.actions.routes')}
          onPress={() => setRoutePickerOpen(true)}
        />
        <TextAction
          icon="repeat"
          label={t('record.setup.actions.loop')}
          onPress={() => openCrossTab(router, '/routes/loop', '/workouts/record', OPEN_IN_STACK)}
        />
        <TextAction
          icon="bluetooth"
          label={t('record.setup.sensors')}
          onPress={() => openCrossTab(router, '/watch/sensors', '/workouts/record', OPEN_IN_STACK)}
        />
      </View>
      <RoutePicker
        visible={routePickerOpen}
        overlay={overlay}
        onClose={() => setRoutePickerOpen(false)}
        onManageRoutes={() => openCrossTab(router, '/routes', '/workouts/record')}
      />
    </RecordStage>
  );
}

interface TextActionProps {
  icon: ComponentProps<typeof Ionicons>['name'];
  label: string;
  onPress: () => void;
}

function TextAction({ icon, label, onPress }: TextActionProps) {
  const colors = useColors();
  return (
    <PressableScale accessibilityRole="button" accessibilityLabel={label} onPress={onPress} scaleTo={0.96} style={styles.action}>
      <Ionicons name={icon} size={18} color={colors.mutedForeground} />
      <AppText variant="label" numberOfLines={1}>
        {label}
      </AppText>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  extras: { flexGrow: 0 },
  extrasContent: { gap: spacing.sm },
  actions: { flexDirection: 'row', justifyContent: 'space-between' },
  action: { flex: 1, minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.xs },
});
