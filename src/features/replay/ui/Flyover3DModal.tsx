import { Ionicons } from '@expo/vector-icons';
import type { CameraRef, MapProps, ViewStateChangeEvent } from '@maplibre/maplibre-react-native';
import { Directory, File, Paths } from 'expo-file-system';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Modal, StyleSheet, Text, View, type NativeSyntheticEvent } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { captureRef } from 'react-native-view-shot';

import { PressableScale } from '@/components/PressableScale';
import { resolveMapStyle } from '@/features/bikecomputer/map/style';
import { CoHealthRingLogo } from '@/features/huawei-ui/components';
import { HW, HW_RADIUS, HW_SPACE } from '@/features/huawei-ui/tokens';
import { MAP_MODES, useMapMode } from '@/features/map/mapModeStore';
import { shareVideoFile } from '@/features/replay/shareVideo';
import { loadMapLibre } from '@/features/routes/map/maplibre';
import type { LatLon } from '@/features/workouts/analysis/types';
import { useTheme } from '@/theme';

import ReplayEncoder from '../../../../modules/replay-encoder';

const SPEEDS = [1, 2, 4] as const;
const BASE_DURATION_MS = 22_000;

export interface FlyoverStats {
  sportName?: string;
  distanceM?: number;
  durationS?: number;
  avgPaceSecPerKm?: number | null;
  ascentM?: number | null;
  avgHr?: number | null;
}

type StatKey = 'distance' | 'time' | 'pace' | 'elevation' | 'hr';

const ALL_STAT_OPTIONS: readonly { key: StatKey; label: string }[] = [
  { key: 'distance', label: 'Distance' },
  { key: 'time', label: 'Time' },
  { key: 'pace', label: 'Pace' },
  { key: 'elevation', label: 'Elevation' },
  { key: 'hr', label: 'Heart rate' },
];

function haversineM(a: LatLon, b: LatLon): number {
  const R = 6_371_000;
  const dLat = ((b[0] - a[0]) * Math.PI) / 180;
  const dLon = ((b[1] - a[1]) * Math.PI) / 180;
  const lat1 = (a[0] * Math.PI) / 180;
  const lat2 = (b[0] * Math.PI) / 180;
  const s = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.atan2(Math.sqrt(s), Math.sqrt(1 - s));
}

function bearingBetween(a: LatLon, b: LatLon): number {
  const lat1 = (a[0] * Math.PI) / 180;
  const lat2 = (b[0] * Math.PI) / 180;
  const dLon = ((b[1] - a[1]) * Math.PI) / 180;
  const y = Math.sin(dLon) * Math.cos(lat2);
  const x = Math.cos(lat1) * Math.sin(lat2) - Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLon);
  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
}

function lerpAngle(from: number, to: number, alpha: number): number {
  let diff = ((to - from + 540) % 360) - 180;
  return (from + diff * alpha + 360) % 360;
}

interface ResampledTrack {
  points: LatLon[];
  cumDist: number[];
  totalDist: number;
}

function buildUniformTrack(raw: readonly LatLon[], targetCount = 320): ResampledTrack {
  if (raw.length < 2) {
    return { points: [...raw], cumDist: raw.map(() => 0), totalDist: 0 };
  }
  const cum: number[] = [0];
  for (let i = 1; i < raw.length; i++) {
    cum.push(cum[i - 1]! + haversineM(raw[i - 1]!, raw[i]!));
  }
  const totalDist = cum[cum.length - 1] ?? 0;
  if (totalDist <= 0) {
    return { points: [...raw.slice(0, targetCount)], cumDist: raw.slice(0, targetCount).map(() => 0), totalDist: 0 };
  }
  const count = Math.min(targetCount, Math.max(60, raw.length));
  const points: LatLon[] = [];
  const cumDist: number[] = [];
  let seg = 0;
  for (let i = 0; i < count; i++) {
    const d = (totalDist * i) / (count - 1);
    while (seg < cum.length - 2 && cum[seg + 1]! < d) seg++;
    const segLen = (cum[seg + 1]! - cum[seg]!) || 1;
    const f = Math.max(0, Math.min(1, (d - cum[seg]!) / segLen));
    const a = raw[seg]!;
    const b = raw[seg + 1]!;
    points.push([a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]);
    cumDist.push(d);
  }
  return { points, cumDist, totalDist };
}

function samplePointAt(track: readonly LatLon[], progress: number): { point: LatLon; idx: number; lookAhead: LatLon } {
  const maxIdx = Math.max(0, track.length - 1);
  const exact = Math.max(0, Math.min(maxIdx, progress * maxIdx));
  const lo = Math.floor(exact);
  const hi = Math.min(maxIdx, lo + 1);
  const frac = exact - lo;
  const a = track[lo]!;
  const b = track[hi]!;
  const point: LatLon = [a[0] + (b[0] - a[0]) * frac, a[1] + (b[1] - a[1]) * frac];
  const lookAhead = track[Math.min(maxIdx, lo + 6)]!;
  return { point, idx: lo, lookAhead };
}

function fmtDur(sec: number): string {
  const s = Math.max(0, Math.round(sec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
  return `${m}:${String(r).padStart(2, '0')}`;
}

function fmtPace(secPerKm: number | null | undefined): string {
  if (!secPerKm || !Number.isFinite(secPerKm) || secPerKm <= 0) return '--';
  const s = Math.round(secPerKm);
  return `${Math.floor(s / 60)}'${String(s % 60).padStart(2, '0')}"/km`;
}

/**
 * Strava-style interactive 3D/2D Flyover Replay modal:
 * - True 3D DEM terrain + hillshade in 3D mode (toggleable 2D / 3D)
 * - Smooth requestAnimationFrame distance-resampled motion + smoothed bearing
 * - Free pan/zoom/orbit camera when dragged manually + floating `Follow` button to re-lock
 * - Customizable live HUD display stats (`Distance`, `Time`, `Pace`, `Elevation`, `Heart rate`)
 * - Direct MP4 Video Export via native `ReplayEncoder` (`MediaCodec` + `MediaMuxer`)
 */
export function Flyover3DModal({
  visible,
  segments,
  stats,
  onClose,
}: {
  visible: boolean;
  segments: readonly (readonly LatLon[])[];
  stats?: FlyoverStats;
  onClose: () => void;
}) {
  const insets = useSafeAreaInsets();
  const { fonts } = useTheme();
  const { mode, setMode, pitch3d, togglePitch3d } = useMapMode();
  const maplibre = loadMapLibre();
  const cameraRef = useRef<CameraRef>(null);
  const captureViewRef = useRef<View>(null);

  const resampled = useMemo(() => buildUniformTrack(segments.flat()), [segments]);
  const track = resampled.points;

  const [progress, setProgress] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [follow, setFollow] = useState(true);
  const [speed, setSpeed] = useState<(typeof SPEEDS)[number]>(1);
  const [statsOpen, setStatsOpen] = useState(false);
  const [enabledStats, setEnabledStats] = useState<StatKey[]>(['distance', 'time', 'pace', 'elevation']);
  const [exporting, setExporting] = useState(false);
  const [exportPct, setExportPct] = useState(0);

  const progressRef = useRef(0);
  const bearingRef = useRef(0);
  const followRef = useRef(true);
  const exportingRef = useRef(false);

  useEffect(() => {
    followRef.current = follow;
  }, [follow]);

  useEffect(() => {
    if (visible) {
      progressRef.current = 0;
      setProgress(0);
      setPlaying(true);
      setFollow(true);
      followRef.current = true;
      setStatsOpen(false);
      if (track.length >= 2) {
        bearingRef.current = bearingBetween(track[0]!, track[Math.min(track.length - 1, 5)]!);
      }
    }
  }, [visible, track]);

  const moveCameraTo = useCallback(
    (p: number, durationMs = 0) => {
      if (track.length < 2) return;
      const { point, lookAhead } = samplePointAt(track, p);
      if (lookAhead[0] !== point[0] || lookAhead[1] !== point[1]) {
        const targetB = bearingBetween(point, lookAhead);
        bearingRef.current = lerpAngle(bearingRef.current, targetB, 0.14);
      }
      try {
        cameraRef.current?.easeTo({
          center: [point[1], point[0]],
          zoom: pitch3d ? 15.6 : 15.2,
          pitch: pitch3d ? 58 : 0,
          bearing: pitch3d ? bearingRef.current : 0,
          duration: durationMs,
        });
      } catch {
        // Camera initializing
      }
    },
    [track, pitch3d],
  );

  // Smooth requestAnimationFrame loop driving interpolated progress & camera updates.
  useEffect(() => {
    if (!visible || !playing || exporting || track.length < 2) return;
    let rafId = 0;
    let lastTs = 0;
    let lastStateTs = 0;
    let lastCamTs = 0;

    const tick = (ts: number) => {
      if (lastTs === 0) lastTs = ts;
      const dt = Math.min(80, ts - lastTs);
      lastTs = ts;
      const next = Math.min(1, progressRef.current + (dt * speed) / BASE_DURATION_MS);
      progressRef.current = next;

      // Update React marker/HUD at ~30fps and MapLibre camera smoothly every ~32ms without overlapping easeTo fights.
      if (ts - lastStateTs >= 32 || next >= 1) {
        lastStateTs = ts;
        setProgress(next);
      }
      if (followRef.current && (ts - lastCamTs >= 40 || next >= 1)) {
        lastCamTs = ts;
        moveCameraTo(next, 35);
      }

      if (next >= 1) {
        setPlaying(false);
        return;
      }
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [visible, playing, exporting, speed, track.length, moveCameraTo]);

  // Adjust pitch smoothly when user toggles 2D/3D without forcing center if !follow.
  useEffect(() => {
    if (!visible || track.length < 2) return;
    if (followRef.current) {
      moveCameraTo(progressRef.current, 350);
    } else {
      try {
        (cameraRef.current as unknown as { easeTo?: (o: Record<string, unknown>) => void } | null)?.easeTo?.({
          pitch: pitch3d ? 58 : 0,
          bearing: pitch3d ? bearingRef.current : 0,
          duration: 350,
        });
      } catch {
        // Camera initializing
      }
    }
  }, [pitch3d, visible, track.length, moveCameraTo]);

  const handleRegionChange = (event: NativeSyntheticEvent<ViewStateChangeEvent>) => {
    if (event.nativeEvent.userInteraction && followRef.current) {
      followRef.current = false;
      setFollow(false);
    }
  };

  const reFollow = () => {
    followRef.current = true;
    setFollow(true);
    moveCameraTo(progressRef.current, 400);
  };

  const toggleStat = (key: StatKey) => {
    setEnabledStats((prev) => (prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]));
  };

  const handleExportVideo = async () => {
    if (exportingRef.current || track.length < 2 || !captureViewRef.current) return;
    const support = await ReplayEncoder.getSupport().catch(() => null);
    if (!support?.available || !support.h264) {
      Alert.alert('Video export unavailable', 'Hardware H.264 video encoder is not available on this device.');
      return;
    }
    exportingRef.current = true;
    setExporting(true);
    setExportPct(0);
    setPlaying(false);
    setStatsOpen(false);
    followRef.current = true;
    setFollow(true);

    const FPS = 15;
    const TOTAL_FRAMES = 90; // 6 seconds smooth flyover MP4
    const WIDTH = 720;
    const HEIGHT = 1280;
    const dir = new Directory(Paths.cache, 'flyover');
    if (!dir.exists) dir.create({ intermediates: true, idempotent: true });
    const outFile = new File(dir, `cohealth-flyover-${Date.now()}.mp4`);
    let sessionId: string | null = null;

    try {
      const session = await ReplayEncoder.begin({ path: outFile.uri, width: WIDTH, height: HEIGHT, fps: FPS });
      sessionId = session.id;

      for (let i = 0; i < TOTAL_FRAMES; i++) {
        if (!exportingRef.current) break;
        const p = i / (TOTAL_FRAMES - 1);
        progressRef.current = p;
        setProgress(p);
        moveCameraTo(p, 0);
        // Wait briefly for MapLibre TextureView + React HUD to present the frame.
        await new Promise((r) => setTimeout(r, 75));
        const frameUri = await captureRef(captureViewRef, {
          format: 'jpg',
          quality: 0.9,
          width: WIDTH,
          height: HEIGHT,
          result: 'tmpfile',
        });
        await ReplayEncoder.appendFrame(session.id, frameUri, i);
        try {
          new File(frameUri).delete();
        } catch {
          // Ignore temp frame cleanup
        }
        setExportPct(Math.round(((i + 1) / TOTAL_FRAMES) * 100));
      }

      if (exportingRef.current) {
        await ReplayEncoder.finish(session.id);
        sessionId = null;
        await shareVideoFile(outFile.uri, stats?.sportName ? `CoHealth · ${stats.sportName}` : 'CoHealth Flyover');
      } else if (sessionId !== null) {
        await ReplayEncoder.cancel(sessionId);
        sessionId = null;
      }
    } catch (e) {
      if (sessionId !== null) {
        await ReplayEncoder.cancel(sessionId).catch(() => {});
      }
      Alert.alert('Export failed', e instanceof Error ? e.message : String(e));
    } finally {
      exportingRef.current = false;
      setExporting(false);
      setExportPct(0);
    }
  };

  const resolved = useMemo(
    () => resolveMapStyle({ theme: 'dark', mode, terrain: pitch3d, ride: false }),
    [mode, pitch3d],
  );

  const sampled = track.length >= 2 ? samplePointAt(track, progress) : null;
  const currentPoint = sampled?.point ?? track[0];
  const currentIdx = sampled?.idx ?? 0;

  const fullGeoJson = useMemo(
    () => ({
      type: 'FeatureCollection' as const,
      features:
        track.length >= 2
          ? [
              {
                type: 'Feature' as const,
                properties: {},
                geometry: {
                  type: 'LineString' as const,
                  coordinates: track.map((p) => [p[1], p[0]]),
                },
              },
            ]
          : [],
    }),
    [track],
  );

  const progressGeoJson = useMemo(() => {
    const coords = track.slice(0, Math.max(1, currentIdx + 1)).map((p) => [p[1], p[0]]);
    if (currentPoint) coords.push([currentPoint[1], currentPoint[0]]);
    return {
      type: 'FeatureCollection' as const,
      features:
        coords.length >= 2
          ? [
              {
                type: 'Feature' as const,
                properties: {},
                geometry: { type: 'LineString' as const, coordinates: coords },
              },
            ]
          : [],
    };
  }, [track, currentIdx, currentPoint]);

  const markerGeoJson = useMemo(
    () => ({
      type: 'FeatureCollection' as const,
      features: currentPoint
        ? [
            {
              type: 'Feature' as const,
              properties: {},
              geometry: { type: 'Point' as const, coordinates: [currentPoint[1], currentPoint[0]] },
            },
          ]
        : [],
    }),
    [currentPoint],
  );

  const pct = Math.round(progress * 100);
  const totalDistM = stats?.distanceM ?? resampled.totalDist;
  const liveDistKm = ((totalDistM * progress) / 1000).toFixed(2);
  const liveTime = stats?.durationS ? fmtDur(stats.durationS * progress) : '--';
  const liveElev = stats?.ascentM != null ? `${Math.round(stats.ascentM * progress)} m` : '0 m';
  const livePace = fmtPace(stats?.avgPaceSecPerKm);
  const liveHr = stats?.avgHr ? `${Math.round(stats.avgHr)} bpm` : '--';

  const statValues: Record<StatKey, { label: string; value: string }> = {
    distance: { label: 'Distance', value: `${liveDistKm} km` },
    time: { label: 'Time', value: liveTime },
    pace: { label: 'Avg pace', value: livePace },
    elevation: { label: 'Elevation', value: liveElev },
    hr: { label: 'Avg HR', value: liveHr },
  };

  if (!visible) return null;

  const MapView = maplibre?.Map;
  const Camera = maplibre?.Camera;
  const GeoJSONSource = maplibre?.GeoJSONSource;
  const Layer = maplibre?.Layer;

  return (
    <Modal visible={visible} animationType="slide" statusBarTranslucent onRequestClose={onClose}>
      <View style={styles.root}>
        {/* Capture Container: Map + Live Custom Stats Overlay (captured into MP4 video) */}
        <View ref={captureViewRef} collapsable={false} style={styles.captureFrame}>
          {MapView && Camera && GeoJSONSource && Layer && currentPoint ? (
            <MapView
              key={resolved.key}
              androidView="texture"
              style={styles.map}
              mapStyle={resolved.style as unknown as MapProps['mapStyle']}
              logo={false}
              compass={false}
              attribution={false}
              touchRotate
              touchPitch
              onRegionWillChange={handleRegionChange}
              onRegionDidChange={handleRegionChange}>
              <Camera
                ref={cameraRef}
                initialViewState={{
                  center: [track[0]![1], track[0]![0]],
                  zoom: pitch3d ? 15.6 : 15.2,
                  pitch: pitch3d ? 58 : 0,
                }}
              />
              <GeoJSONSource id="flyover-base" data={fullGeoJson}>
                <Layer
                  id="flyover-base-line"
                  type="line"
                  layout={{ 'line-cap': 'round', 'line-join': 'round' }}
                  paint={{ 'line-color': 'rgba(255,255,255,0.35)', 'line-width': 4 }}
                />
              </GeoJSONSource>
              <GeoJSONSource id="flyover-progress" data={progressGeoJson}>
                <Layer
                  id="flyover-progress-casing"
                  type="line"
                  layout={{ 'line-cap': 'round', 'line-join': 'round' }}
                  paint={{ 'line-color': 'rgba(0,0,0,0.65)', 'line-width': 9 }}
                />
                <Layer
                  id="flyover-progress-line"
                  type="line"
                  layout={{ 'line-cap': 'round', 'line-join': 'round' }}
                  paint={{ 'line-color': HW.primary, 'line-width': 5.5 }}
                />
              </GeoJSONSource>
              <GeoJSONSource id="flyover-head" data={markerGeoJson}>
                <Layer
                  id="flyover-head-dot"
                  type="circle"
                  paint={{
                    'circle-radius': 8.5,
                    'circle-color': HW.primary,
                    'circle-stroke-width': 3,
                    'circle-stroke-color': '#FFFFFF',
                  }}
                />
              </GeoJSONSource>
            </MapView>
          ) : (
            <View style={styles.fallback}>
              <Ionicons name="cube-outline" size={40} color={HW.textMuted} />
              <Text style={[styles.fallbackText, { fontFamily: fonts.medium }]}>3D map unavailable</Text>
            </View>
          )}

          {/* Custom Display Stats Overlay (visible live & baked into exported video) */}
          {enabledStats.length > 0 ? (
            <View pointerEvents="none" style={[styles.statsBanner, { top: Math.max(insets.top, 12) + 56 }]}>
              <View style={styles.statsBrand}>
                <CoHealthRingLogo size={16} />
                <Text style={[styles.statsBrandText, { fontFamily: fonts.bold }]}>
                  {stats?.sportName || 'CoHealth'} · {pitch3d ? '3D' : '2D'}
                </Text>
              </View>
              <View style={styles.statsGrid}>
                {enabledStats.map((key) => (
                  <View key={key} style={styles.statCell}>
                    <Text style={[styles.statVal, { fontFamily: fonts.numeral }]}>{statValues[key].value}</Text>
                    <Text style={[styles.statLbl, { fontFamily: fonts.regular }]}>{statValues[key].label}</Text>
                  </View>
                ))}
              </View>
            </View>
          ) : null}
        </View>

        {/* Top Bar: Close + 4 Map Modes + 2D/3D Toggle */}
        {!exporting ? (
          <View style={[styles.topBar, { paddingTop: Math.max(insets.top, 12) + 6 }]}>
            <PressableScale
              accessibilityRole="button"
              accessibilityLabel="Close Flyover"
              onPress={onClose}
              style={styles.closeBtn}>
              <Ionicons name="close" size={22} color="#FFFFFF" />
            </PressableScale>
            <View style={styles.modeStrip}>
              {MAP_MODES.map((m) => {
                const active = m.id === mode;
                return (
                  <PressableScale
                    key={m.id}
                    onPress={() => setMode(m.id)}
                    style={[styles.modePill, active && styles.modePillActive]}>
                    <Text
                      style={[
                        styles.modeText,
                        { color: active ? HW.onPrimary : '#FFFFFF', fontFamily: active ? fonts.bold : fonts.medium },
                      ]}>
                      {m.label}
                    </Text>
                  </PressableScale>
                );
              })}
            </View>
            <PressableScale
              accessibilityRole="button"
              accessibilityLabel={pitch3d ? 'Switch to 2D' : 'Switch to 3D'}
              onPress={togglePitch3d}
              style={[styles.dimBtn, pitch3d && styles.dimBtnActive]}>
              <Text style={[styles.dimBtnText, { color: pitch3d ? HW.onPrimary : '#FFFFFF', fontFamily: fonts.bold }]}>
                {pitch3d ? '3D' : '2D'}
              </Text>
            </PressableScale>
          </View>
        ) : null}

        {/* Floating Re-Follow Button when user manually pans/orbits */}
        {!follow && !exporting ? (
          <PressableScale
            accessibilityRole="button"
            accessibilityLabel="Follow moving point"
            onPress={reFollow}
            style={[styles.followBtn, { bottom: Math.max(insets.bottom, 16) + 172 }]}>
            <Ionicons name="locate" size={16} color={HW.onPrimary} />
            <Text style={[styles.followText, { fontFamily: fonts.bold }]}>Follow</Text>
          </PressableScale>
        ) : null}

        {/* Custom Display Stats Picker Popover */}
        {statsOpen && !exporting ? (
          <View style={[styles.statsPopover, { bottom: Math.max(insets.bottom, 16) + 168 }]}>
            <Text style={[styles.popoverTitle, { fontFamily: fonts.bold }]}>Display stats</Text>
            <View style={styles.chipWrap}>
              {ALL_STAT_OPTIONS.map((opt) => {
                const on = enabledStats.includes(opt.key);
                return (
                  <PressableScale
                    key={opt.key}
                    onPress={() => toggleStat(opt.key)}
                    style={[styles.statChip, on && styles.statChipActive]}>
                    <Text
                      style={[
                        styles.statChipText,
                        { color: on ? HW.onPrimary : HW.text, fontFamily: on ? fonts.bold : fonts.medium },
                      ]}>
                      {opt.label}
                    </Text>
                  </PressableScale>
                );
              })}
            </View>
          </View>
        ) : null}

        {/* Bottom HUD */}
        <View style={[styles.bottomHud, { paddingBottom: Math.max(insets.bottom, 16) + 8 }]}>
          <View style={styles.hudCard}>
            <View style={styles.progressTrack}>
              <View style={[styles.progressFill, { width: `${exporting ? exportPct : pct}%` }]} />
            </View>
            {exporting ? (
              <View style={styles.hudControls}>
                <ActivityIndicator color={HW.primary} />
                <View style={styles.pctWrap}>
                  <Text style={[styles.hudTitle, { fontFamily: fonts.bold }]}>Exporting MP4 video…</Text>
                  <Text style={[styles.hudSub, { fontFamily: fonts.numeral }]}>{exportPct}%</Text>
                </View>
                <PressableScale
                  onPress={() => {
                    exportingRef.current = false;
                  }}
                  style={styles.cancelBtn}>
                  <Text style={[styles.speedText, { color: HW.error, fontFamily: fonts.bold }]}>Cancel</Text>
                </PressableScale>
              </View>
            ) : (
              <>
                <View style={styles.hudControls}>
                  <PressableScale
                    accessibilityRole="button"
                    accessibilityLabel={playing ? 'Pause' : 'Play'}
                    onPress={() => {
                      if (progressRef.current >= 1) {
                        progressRef.current = 0;
                        setProgress(0);
                      }
                      setPlaying((p) => !p);
                    }}
                    style={styles.playBtn}>
                    <Ionicons name={playing ? 'pause' : 'play'} size={22} color={HW.onPrimary} />
                  </PressableScale>

                  <View style={styles.pctWrap}>
                    <Text style={[styles.hudTitle, { fontFamily: fonts.bold }]}>
                      {pitch3d ? '3D Flyover' : '2D Flyover'}
                    </Text>
                    <Text style={[styles.hudSub, { fontFamily: fonts.numeral }]}>{pct}%</Text>
                  </View>

                  <View style={styles.speedRow}>
                    {SPEEDS.map((s) => {
                      const active = speed === s;
                      return (
                        <PressableScale
                          key={s}
                          onPress={() => setSpeed(s)}
                          style={[styles.speedBtn, active && styles.speedBtnActive]}>
                          <Text
                            style={[
                              styles.speedText,
                              { color: active ? HW.onPrimary : HW.text, fontFamily: fonts.bold },
                            ]}>
                            {s}x
                          </Text>
                        </PressableScale>
                      );
                    })}
                  </View>
                </View>

                <View style={styles.actionRow}>
                  <PressableScale
                    onPress={() => setStatsOpen((o) => !o)}
                    style={[styles.actionPill, statsOpen && styles.actionPillActive]}>
                    <Ionicons name="options-outline" size={16} color={statsOpen ? HW.onPrimary : '#FFFFFF'} />
                    <Text
                      style={[
                        styles.actionText,
                        { color: statsOpen ? HW.onPrimary : '#FFFFFF', fontFamily: fonts.medium },
                      ]}>
                      Stats ({enabledStats.length})
                    </Text>
                  </PressableScale>

                  <PressableScale onPress={() => void handleExportVideo()} style={styles.exportPill}>
                    <Ionicons name="videocam-outline" size={16} color={HW.onPrimary} />
                    <Text style={[styles.actionText, { color: HW.onPrimary, fontFamily: fonts.bold }]}>
                      Export MP4
                    </Text>
                  </PressableScale>
                </View>
              </>
            )}
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#000000' },
  captureFrame: { flex: 1, position: 'relative' },
  map: { flex: 1 },
  fallback: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 10 },
  fallbackText: { color: HW.textMuted, fontSize: 14 },
  topBar: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    paddingHorizontal: HW_SPACE.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
  },
  closeBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: 'rgba(18,18,22,0.86)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  dimBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: 'rgba(18,18,22,0.86)',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255,255,255,0.2)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  dimBtnActive: { backgroundColor: HW.primary, borderColor: HW.primary },
  dimBtnText: { fontSize: 12 },
  modeStrip: {
    flexDirection: 'row',
    backgroundColor: 'rgba(18,18,22,0.86)',
    borderRadius: 999,
    padding: 3,
    gap: 2,
  },
  modePill: {
    paddingHorizontal: 9,
    paddingVertical: 6,
    borderRadius: 999,
  },
  modePillActive: { backgroundColor: HW.primary },
  modeText: { fontSize: 11, lineHeight: 14 },
  statsBanner: {
    position: 'absolute',
    left: HW_SPACE.md,
    right: HW_SPACE.md,
    backgroundColor: 'rgba(12,12,16,0.78)',
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255,255,255,0.16)',
    paddingHorizontal: 12,
    paddingVertical: 10,
    gap: 6,
  },
  statsBrand: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  statsBrandText: { color: '#FFFFFF', fontSize: 12 },
  statsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  statCell: { minWidth: 64 },
  statVal: { color: '#FFFFFF', fontSize: 16, lineHeight: 20 },
  statLbl: { color: 'rgba(255,255,255,0.65)', fontSize: 10, lineHeight: 13 },
  followBtn: {
    position: 'absolute',
    right: HW_SPACE.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: HW.primary,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 999,
    elevation: 6,
  },
  followText: { color: HW.onPrimary, fontSize: 13 },
  statsPopover: {
    position: 'absolute',
    left: HW_SPACE.md,
    right: HW_SPACE.md,
    backgroundColor: 'rgba(18,18,22,0.95)',
    borderRadius: HW_RADIUS.card,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255,255,255,0.18)',
    padding: HW_SPACE.md,
    gap: 10,
  },
  popoverTitle: { color: '#FFFFFF', fontSize: 13 },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  statChip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: HW.surfaceHigh,
  },
  statChipActive: { backgroundColor: HW.primary },
  statChipText: { fontSize: 12 },
  bottomHud: {
    position: 'absolute',
    left: HW_SPACE.md,
    right: HW_SPACE.md,
    bottom: 0,
  },
  hudCard: {
    backgroundColor: 'rgba(18,18,22,0.92)',
    borderRadius: HW_RADIUS.card,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255,255,255,0.16)',
    padding: HW_SPACE.md,
    gap: 10,
  },
  progressTrack: {
    height: 4,
    borderRadius: 2,
    backgroundColor: 'rgba(255,255,255,0.18)',
    overflow: 'hidden',
  },
  progressFill: { height: 4, backgroundColor: HW.primary },
  hudControls: { flexDirection: 'row', alignItems: 'center', gap: HW_SPACE.md },
  playBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: HW.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pctWrap: { flex: 1, gap: 2 },
  hudTitle: { color: '#FFFFFF', fontSize: 14, lineHeight: 18 },
  hudSub: { color: HW.textMuted, fontSize: 12, lineHeight: 16 },
  speedRow: { flexDirection: 'row', gap: 6 },
  speedBtn: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: HW.surfaceHigh,
  },
  speedBtnActive: { backgroundColor: HW.primary },
  speedText: { fontSize: 12, lineHeight: 16 },
  actionRow: { flexDirection: 'row', gap: 8 },
  actionPill: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 9,
    borderRadius: 12,
    backgroundColor: HW.surfaceHigh,
  },
  actionPillActive: { backgroundColor: HW.primary },
  exportPill: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 9,
    borderRadius: 12,
    backgroundColor: HW.primary,
  },
  actionText: { fontSize: 13 },
  cancelBtn: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: 'rgba(239,68,68,0.16)',
  },
});
