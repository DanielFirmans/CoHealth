import { Ionicons } from '@expo/vector-icons';
import { Stack, useLocalSearchParams, useNavigation, useRouter } from 'expo-router';
import { CommonActions } from 'expo-router/react-navigation';
import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { PanResponder, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { useHideTabBar } from '@/components/navigation';
import { PressableScale } from '@/components/PressableScale';
import { Screen } from '@/components/Screen';
import { BikeRideView } from '@/features/bikecomputer/ui/BikeRideView';
import { useBikeSettings } from '@/features/bikecomputer/ui/useBikeSettings';
import { useOverlayRoute } from '@/features/live/overlayRoute';
import { useTrail } from '@/features/live/trail';
import { holdScreenOn, releaseScreen } from '@/features/strength/keepAwake';
import { formatPace } from '@/features/workouts/analysis/types';
import { SPORT_ROWS, type ManualSport } from '@/features/workouts/manual';
import { formatElapsed } from '@/features/workouts/summary';
import { errorMessage } from '@/format';
import { fmtDistance } from '@/i18n';
import { useRecorder } from '@/state/RecorderProvider';
import { useStrava } from '@/state/StravaProvider';
import { spacing, useColors } from '@/theme';

import { anchorLiveStack, WORKOUTS_ROUTE, WORKOUTS_STACK } from '../liveRoute';
import { FinishDialog } from './FinishDialog';
import { paceSecPerKm } from './format';
import { LiveView } from './LiveView';
import { ReadyView } from './ReadyView';
import { MapBackdrop } from './RecordBackdrop';
import { RecordStage } from './RecordStage';
import { SetupView } from './SetupView';

/** The tag this screen holds the screen on under, so the strength logger's hold is not released with it. */
const KEEP_AWAKE_TAG = 'recording';

type Dialog = 'finish' | 'discard' | null;

/**
 * Recording a workout on the phone. The recording itself lives in `RecorderProvider`, so leaving this screen (back button, gesture, the
 * Workouts tab) leaves it running; only "Buang" ends it without saving. The screen follows the recorder's phase: setup, ready (GPS and
 * sensors connecting), live numbers. While a recording is live, back lands on the Workouts list (see `liveRoute.ts`).
 */
export function RecordScreen() {
  const { t } = useTranslation('workouts');
  const db = useSQLiteContext();
  const router = useRouter();
  const navigation = useNavigation();
  const { snapshot, pause, resume, lap, finish, discard } = useRecorder();
  const { settings } = useStrava();
  const overlay = useOverlayRoute();
  const trail = useTrail(snapshot.position);
  const colors = useColors();
  const stravaAvailable = settings.connectedAt !== null;

  const { sport: sportParam } = useLocalSearchParams<{ sport?: string }>();
  // The loop planner opens the recorder with the activity of the loop; anything else starts on a run.
  const [sport, setSport] = useState<ManualSport>(sportParam === 'walk' ? 'walk' : 'run');
  const [finishSport, setFinishSport] = useState<ManualSport>(sportParam === 'walk' ? 'walk' : 'run');
  const [detailOpen, setDetailOpen] = useState(false);
  const [dialog, setDialog] = useState<Dialog>(null);
  const [strava, setStrava] = useState(true);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [discarding, setDiscarding] = useState(false);
  const [leaving, setLeaving] = useState(false);

  const { phase, status } = snapshot;
  const bike = useBikeSettings();
  // Bike computer mode takes the whole screen (no header, no scrolling page) while a ride is recording.
  const bikeLive = bike.enabled && snapshot.sport === 'ride' && (phase === 'active' || phase === 'saving');
  // Strava-style live full-map mode while recording with GPS until user slides up to detail view.
  const mapLive = !leaving && !bikeLive && (phase === 'active' || phase === 'saving') && snapshot.gps && !detailOpen;
  // Before the clock runs (or in Strava full-map live mode), the screen is a full map under a sheet with its own back button.
  const stage = !leaving && !bikeLive && (phase === 'idle' || phase === 'ready' || mapLive);
  useHideTabBar((bikeLive || stage) && !leaving);
  const goBack = () => (router.canGoBack() ? router.back() : router.replace(WORKOUTS_ROUTE));

  const slideUpResponder = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_e, g) => Math.abs(g.dy) > 12 && Math.abs(g.dy) > Math.abs(g.dx),
        onPanResponderRelease: (_e, g) => {
          if (g.dy < -24) setDetailOpen(true);
        },
      }),
    [],
  );

  // Opened from another tab, from Manual entry or from the notification, the live screen can sit on its own or on a screen it has nothing
  // to do with. Putting the Workouts list under it makes back (hardware, header, iOS swipe) a plain pop onto the list with the live card.
  useEffect(() => {
    const state = navigation.getState();
    if (!state) return;
    const routes: { name: string; key?: string }[] = state.routes;
    const next = anchorLiveStack(routes, phase, () => ({ name: WORKOUTS_STACK.list }));
    if (next) navigation.dispatch(CommonActions.reset({ index: next.length - 1 - (routes.length - 1 - state.index), routes: next }));
  }, [navigation, phase]);
  const awake = phase === 'ready' || phase === 'active';
  useEffect(() => {
    if (!awake) return;
    void holdScreenOn(KEEP_AWAKE_TAG);
    return () => {
      void releaseScreen(KEEP_AWAKE_TAG);
    };
  }, [awake]);

  /** The clock stops while the person decides, so the minutes in the dialog are not part of the workout. */
  const askFinish = () => {
    if (status === 'recording') pause();
    setFinishSport(snapshot.sport ?? sport);
    setDialog('finish');
  };

  const keepGoing = () => {
    setDialog(null);
    if (status === 'paused') resume();
  };

  const save = async () => {
    setSaveError(null);
    setNotice(null);
    try {
      const result = await finish({ strava: stravaAvailable && strava });
      setDialog(null);
      if (result) {
        const chosen = SPORT_ROWS[finishSport];
        await db.runAsync(
          'UPDATE workouts SET sport_type = ?, sport_name = ? WHERE id = ?',
          chosen.type,
          chosen.name,
          result.workoutId,
        );
        setLeaving(true);
        router.replace({ pathname: '/workouts/[id]', params: { id: String(result.workoutId) } });
      } else {
        setNotice(t('record.finish.nothing'));
      }
    } catch (e) {
      setDialog(null);
      setSaveError(errorMessage(e));
    }
  };

  const confirmDiscard = async () => {
    setDiscarding(true);
    try {
      await discard();
      setDialog(null);
      setSaveError(null);
      if (router.canGoBack()) router.back();
      else router.replace(WORKOUTS_ROUTE);
    } catch {
      // The recording is still there (the phase did not change): the dialog closes and "Buang" can be tried again.
      setDialog(null);
    } finally {
      setDiscarding(false);
    }
  };

  return (
    <>
      <Stack.Screen options={{ headerShown: !(bikeLive || stage) }} />
      {bikeLive && !leaving ? (
        <BikeRideView
          saving={phase === 'saving'}
          saveError={saveError}
          onFinish={askFinish}
          onSaveAgain={() => void save()}
          onDiscard={() => setDialog('discard')}
        />
      ) : stage && phase === 'idle' ? (
        <SetupView sport={sport} onSport={setSport} notice={notice} onBack={goBack} />
      ) : stage && phase === 'ready' ? (
        <ReadyView onBack={goBack} />
      ) : mapLive && snapshot.live ? (
        <RecordStage
          onBack={goBack}
          segments={[]}
          backdrop={
            <MapBackdrop
              position={snapshot.position}
              location="granted"
              route={overlay.selected?.line ?? null}
              routeColor={overlay.color}
              track={trail}
            />
          }>
          <View {...slideUpResponder.panHandlers} style={liveMapStyles.handleZone}>
            <PressableScale
              accessibilityRole="button"
              accessibilityLabel="Open full workout stats"
              onPress={() => setDetailOpen(true)}
              style={liveMapStyles.handleBtn}>
              <View style={[liveMapStyles.handleBar, { backgroundColor: colors.hairline }]} />
              <View style={liveMapStyles.handleLabelRow}>
                <Ionicons name="chevron-up" size={14} color={colors.mutedForeground} />
                <AppText variant="caption" muted>
                  Slide up for full stats
                </AppText>
              </View>
            </PressableScale>
          </View>

          <View style={liveMapStyles.statRow}>
            <View style={liveMapStyles.statCell}>
              <AppText variant="caption" muted>
                Time
              </AppText>
              <AppText variant="heading" style={liveMapStyles.num}>
                {formatElapsed(snapshot.live.movingSec)}
              </AppText>
            </View>
            <View style={[liveMapStyles.statCell, liveMapStyles.statDivider, { borderColor: colors.hairline }]}>
              <AppText variant="caption" muted>
                Distance
              </AppText>
              <AppText variant="heading" style={liveMapStyles.num}>
                {fmtDistance(snapshot.live.distanceM)}
              </AppText>
            </View>
            <View style={liveMapStyles.statCell}>
              <AppText variant="caption" muted>
                Pace
              </AppText>
              <AppText variant="heading" style={liveMapStyles.num}>
                {paceSecPerKm(snapshot.live.speedMps) ? `${formatPace(paceSecPerKm(snapshot.live.speedMps))} /km` : '-- /km'}
              </AppText>
            </View>
          </View>

          <Button
            label={snapshot.live.status === 'paused' ? t('record.live.resume') : t('record.live.pause')}
            variant="primary"
            icon={snapshot.live.status === 'paused' ? 'play' : 'pause'}
            disabled={phase === 'saving'}
            style={liveMapStyles.pauseBtn}
            onPress={snapshot.live.status === 'paused' ? resume : pause}
          />
          <View style={liveMapStyles.subRow}>
            <Button
              label={t('record.live.lap')}
              icon="flag"
              disabled={phase === 'saving' || snapshot.live.status === 'paused'}
              style={liveMapStyles.halfBtn}
              onPress={lap}
            />
            <Button
              label={t('record.live.finish')}
              icon="stop-circle"
              loading={phase === 'saving'}
              disabled={phase === 'saving'}
              style={liveMapStyles.halfBtn}
              onPress={askFinish}
            />
          </View>
        </RecordStage>
      ) : (
        <Screen>
          {leaving ? null : (
            <LiveView
              saving={phase === 'saving'}
              saveError={saveError}
              selectedSport={sport}
              onSelectSport={(s) => {
                setSport(s);
                setFinishSport(s);
              }}
              onShowMap={snapshot.gps ? () => setDetailOpen(false) : undefined}
              onFinish={askFinish}
              onSaveAgain={() => void save()}
              onDiscard={() => setDialog('discard')}
            />
          )}
        </Screen>
      )}
      <FinishDialog
        visible={dialog === 'finish'}
        live={snapshot.live}
        sport={finishSport}
        onSport={setFinishSport}
        stravaAvailable={stravaAvailable}
        strava={strava}
        onStrava={setStrava}
        busy={phase === 'saving'}
        onSave={() => void save()}
        onResume={keepGoing}
        onDiscard={() => setDialog('discard')}
      />
      <ConfirmDialog
        visible={dialog === 'discard'}
        title={t('record.finish.discardTitle')}
        message={t('record.finish.discardMessage')}
        confirmLabel={t('record.finish.discardConfirm')}
        destructive
        busy={discarding}
        onConfirm={() => void confirmDiscard()}
        onCancel={() => setDialog(status === 'finished' ? null : 'finish')}
      />
    </>
  );
}

const liveMapStyles = StyleSheet.create({
  handleZone: { alignItems: 'center', paddingTop: 2, paddingBottom: 4 },
  handleBtn: { alignItems: 'center', gap: 4, paddingHorizontal: 16, paddingVertical: 4 },
  handleBar: { width: 38, height: 4, borderRadius: 2 },
  handleLabelRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  statRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 4 },
  statCell: { flex: 1, alignItems: 'center', gap: 2 },
  statDivider: { borderLeftWidth: StyleSheet.hairlineWidth, borderRightWidth: StyleSheet.hairlineWidth },
  num: { fontVariant: ['tabular-nums'] },
  pauseBtn: { minHeight: 54 },
  subRow: { flexDirection: 'row', gap: spacing.sm },
  halfBtn: { flex: 1, minHeight: 46 },
});
