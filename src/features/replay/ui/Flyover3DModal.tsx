import { Ionicons } from '@expo/vector-icons';
import { Directory, File, Paths } from 'expo-file-system';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Modal, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { WebView, type WebViewMessageEvent } from 'react-native-webview';

import { appAlert } from '@/components/AppAlert';
import { PressableScale } from '@/components/PressableScale';
import { CoHealthRingLogo } from '@/features/huawei-ui/components';
import { HW, HW_RADIUS, HW_SPACE } from '@/features/huawei-ui/tokens';
import { MAP_MODES, useMapMode } from '@/features/map/mapModeStore';
import { shareVideoFile } from '@/features/replay/shareVideo';
import type { LatLon } from '@/features/workouts/analysis/types';
import { useTheme } from '@/theme';

import ReplayEncoder from '../../../../modules/replay-encoder';

import { buildFlyoverHtml } from './flyoverHtml';

const SPEEDS = [1, 2, 4] as const;
const BASE_DURATION_MS = 28_000;

export interface FlyoverStats {
  sportName?: string;
  distanceM?: number;
  durationS?: number;
  avgPaceSecPerKm?: number | null;
  ascentM?: number | null;
  avgHr?: number | null;
}

type StatKey = 'distance' | 'time' | 'pace' | 'elevation' | 'hr';

const ALL_STAT_OPTIONS: readonly { key: StatKey; label: string; icon: keyof typeof Ionicons.glyphMap }[] = [
  { key: 'distance', label: 'Distance', icon: 'map-outline' },
  { key: 'time', label: 'Time', icon: 'time-outline' },
  { key: 'pace', label: 'Pace', icon: 'speedometer-outline' },
  { key: 'elevation', label: 'Elevation', icon: 'trending-up-outline' },
  { key: 'hr', label: 'Heart rate', icon: 'heart-outline' },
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

function buildUniformTrack(raw: readonly LatLon[], targetCount = 260): { points: LatLon[]; totalDist: number } {
  if (raw.length < 2) return { points: [...raw], totalDist: 0 };
  const cum: number[] = [0];
  for (let i = 1; i < raw.length; i++) {
    cum.push(cum[i - 1]! + haversineM(raw[i - 1]!, raw[i]!));
  }
  const totalDist = cum[cum.length - 1] ?? 0;
  if (totalDist <= 0) return { points: [...raw.slice(0, targetCount)], totalDist: 0 };
  const count = Math.min(targetCount, Math.max(50, raw.length));
  const points: LatLon[] = [];
  let seg = 0;
  for (let i = 0; i < count; i++) {
    const d = (totalDist * i) / (count - 1);
    while (seg < cum.length - 2 && cum[seg + 1]! < d) seg++;
    const segLen = cum[seg + 1]! - cum[seg]! || 1;
    const f = Math.max(0, Math.min(1, (d - cum[seg]!) / segLen));
    const a = raw[seg]!;
    const b = raw[seg + 1]!;
    points.push([a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]);
  }
  return { points, totalDist };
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

function base64ToBytes(dataUrl: string): Uint8Array {
  const b64 = dataUrl.replace(/^data:image\/\w+;base64,/, '');
  const bin = globalThis.atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

/**
 * Strava-style interactive 3D/2D Flyover Replay modal powered by MapLibre GL JS (WebGL) inside WebView:
 * - Real 3D DEM terrain extrusion via AWS Terrarium tiles + lighter `bright` / `dark` / Esri Satellite & Hybrid
 * - Smooth throttled GeoJSON/bridge updates + capped DPR for lightweight performance on Android
 * - Real 9:16 (720×1280) MP4 export composited directly inside WebView canvas (never black, never squashed)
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
  const webRef = useRef<WebView>(null);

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
  const [ready, setReady] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  const progressRef = useRef(0);
  const exportingRef = useRef(false);
  const frameWaiterRef = useRef<{ resolve: (dataUrl: string) => void; reject: (err: Error) => void } | null>(null);

  const initialModeRef = useRef(mode);
  const initialPitchRef = useRef(pitch3d);
  const initialSpeedRef = useRef(speed);
  useEffect(() => {
    if (visible) {
      initialModeRef.current = mode;
      initialPitchRef.current = pitch3d;
      initialSpeedRef.current = speed;
      progressRef.current = 0;
      setProgress(0);
      setPlaying(true);
      setFollow(true);
      setStatsOpen(false);
      setReady(false);
      setLoadError(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, track, reloadKey]);

  const html = useMemo(
    () =>
      track.length >= 2
        ? buildFlyoverHtml({
            track,
            totalDistM: stats?.distanceM ?? resampled.totalDist,
            mode: initialModeRef.current,
            pitch3d: initialPitchRef.current,
            accentColor: HW.primary,
            initialSpeed: initialSpeedRef.current,
            baseDurationMs: BASE_DURATION_MS,
            autoPlay: true,
          })
        : '',
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [track, visible, reloadKey],
  );

  const send = useCallback((msg: Record<string, unknown>) => {
    webRef.current?.postMessage(JSON.stringify(msg));
  }, []);

  useEffect(() => {
    if (ready) send({ type: 'mode', mode });
  }, [mode, ready, send]);

  useEffect(() => {
    if (ready) send({ type: 'pitch3d', pitch3d });
  }, [pitch3d, ready, send]);

  useEffect(() => {
    if (ready) send({ type: 'speed', speed });
  }, [speed, ready, send]);

  const handleMessage = (event: WebViewMessageEvent) => {
    try {
      const msg = JSON.parse(event.nativeEvent.data) as {
        type?: string;
        progress?: number;
        done?: boolean;
        follow?: boolean;
        message?: string;
        dataUrl?: string;
      };
      if (msg.type === 'ready') {
        setReady(true);
        setLoadError(null);
      } else if (msg.type === 'progress' && typeof msg.progress === 'number') {
        progressRef.current = msg.progress;
        setProgress(msg.progress);
        if (msg.done) setPlaying(false);
      } else if (msg.type === 'followChange' && typeof msg.follow === 'boolean') {
        setFollow(msg.follow);
      } else if (msg.type === 'exportFrame' && msg.dataUrl) {
        const w = frameWaiterRef.current;
        frameWaiterRef.current = null;
        w?.resolve(msg.dataUrl);
      } else if (msg.type === 'exportError') {
        const w = frameWaiterRef.current;
        frameWaiterRef.current = null;
        w?.reject(new Error(msg.message ?? 'WebGL frame export failed'));
      } else if (msg.type === 'error') {
        setLoadError(msg.message ?? 'Failed to initialize 3D map.');
      }
    } catch {
      // Ignore malformed messages
    }
  };

  const togglePlay = () => {
    if (progressRef.current >= 1) {
      progressRef.current = 0;
      setProgress(0);
      send({ type: 'seek', progress: 0 });
    }
    const next = !playing;
    setPlaying(next);
    send({ type: next ? 'play' : 'pause' });
  };

  const reFollow = () => {
    setFollow(true);
    send({ type: 'follow', follow: true });
  };

  const toggleStat = (key: StatKey) => {
    setEnabledStats((prev) => (prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]));
  };

  const totalDistM = stats?.distanceM ?? resampled.totalDist;

  const statsForProgress = (p: number): Record<StatKey, { label: string; value: string; icon: keyof typeof Ionicons.glyphMap }> => ({
    distance: { label: 'Distance', value: `${((totalDistM * p) / 1000).toFixed(2)} km`, icon: 'map-outline' },
    time: { label: 'Time', value: stats?.durationS ? fmtDur(stats.durationS * p) : '--', icon: 'time-outline' },
    pace: { label: 'Avg pace', value: fmtPace(stats?.avgPaceSecPerKm), icon: 'speedometer-outline' },
    elevation: { label: 'Elevation', value: stats?.ascentM != null ? `${Math.round(stats.ascentM * p)} m` : '0 m', icon: 'trending-up-outline' },
    hr: { label: 'Avg HR', value: stats?.avgHr ? `${Math.round(stats.avgHr)} bpm` : '--', icon: 'heart-outline' },
  });

  const handleExportVideo = async () => {
    if (exportingRef.current || track.length < 2 || !ready) return;
    const support = await ReplayEncoder.getSupport().catch(() => null);
    if (!support?.available || !support.h264) {
      appAlert('Video export unavailable', 'Hardware H.264 video encoder is not available on this device.');
      return;
    }
    exportingRef.current = true;
    setExporting(true);
    setExportPct(0);
    setPlaying(false);
    setStatsOpen(false);
    setFollow(true);
    send({ type: 'exportStart' });

    const FPS = 15;
    const TOTAL_FRAMES = 90;
    const dir = new Directory(Paths.cache, 'flyover');
    if (!dir.exists) dir.create({ intermediates: true, idempotent: true });
    const outFile = new File(dir, `cohealth-flyover-${Date.now()}.mp4`);
    let sessionId: string | null = null;

    try {
      const session = await ReplayEncoder.begin({ path: outFile.uri, width: 720, height: 1280, fps: FPS });
      sessionId = session.id;

      for (let i = 0; i < TOTAL_FRAMES; i++) {
        if (!exportingRef.current) break;
        const p = i / (TOTAL_FRAMES - 1);
        progressRef.current = p;
        setProgress(p);
        const snap = statsForProgress(p);
        const items = enabledStats.map((k) => ({ label: snap[k].label, value: snap[k].value }));

        const dataUrl = await new Promise<string>((resolve, reject) => {
          const timer = setTimeout(() => {
            if (frameWaiterRef.current) {
              frameWaiterRef.current = null;
              reject(new Error('Timed out waiting for WebGL frame.'));
            }
          }, 5000);
          frameWaiterRef.current = {
            resolve: (u) => {
              clearTimeout(timer);
              resolve(u);
            },
            reject: (err) => {
              clearTimeout(timer);
              reject(err);
            },
          };
          send({ type: 'exportFrame', index: i, progress: p, items, sportName: stats?.sportName || 'CoHealth', is3d: pitch3d });
        });

        const frameFile = new File(dir, `f-${Date.now()}-${i}.jpg`);
        frameFile.write(base64ToBytes(dataUrl));
        await ReplayEncoder.appendFrame(session.id, frameFile.uri, i);
        try {
          frameFile.delete();
        } catch {
          // Ignore temp cleanup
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
      if (sessionId !== null) await ReplayEncoder.cancel(sessionId).catch(() => {});
      appAlert('Export failed', e instanceof Error ? e.message : String(e));
    } finally {
      frameWaiterRef.current = null;
      send({ type: 'exportEnd' });
      exportingRef.current = false;
      setExporting(false);
      setExportPct(0);
    }
  };

  if (!visible) return null;

  const pct = Math.round(progress * 100);
  const statValues = statsForProgress(progress);

  return (
    <Modal visible={visible} animationType="slide" statusBarTranslucent onRequestClose={onClose}>
      <View style={styles.root}>
        <View style={styles.captureFrame}>
          {track.length >= 2 && !loadError ? (
            <WebView
              key={reloadKey}
              ref={webRef}
              source={{ html, baseUrl: 'https://tiles.openfreemap.org' }}
              originWhitelist={['*']}
              javaScriptEnabled
              domStorageEnabled
              androidLayerType="hardware"
              mixedContentMode="never"
              allowsInlineMediaPlayback
              scrollEnabled={false}
              bounces={false}
              overScrollMode="never"
              style={styles.map}
              onMessage={handleMessage}
              onError={() => setLoadError('Could not load 3D terrain map. Check your internet connection.')}
            />
          ) : (
            <View style={styles.fallback}>
              <Ionicons name="cube-outline" size={40} color={HW.textMuted} />
              <Text style={[styles.fallbackText, { fontFamily: fonts.medium }]}>
                {loadError ?? '3D map unavailable'}
              </Text>
              {loadError ? (
                <PressableScale
                  onPress={() => {
                    setLoadError(null);
                    setReady(false);
                    setReloadKey((k) => k + 1);
                  }}
                  style={styles.retryBtn}>
                  <Text style={[styles.actionText, { color: HW.onPrimary, fontFamily: fonts.bold }]}>Retry</Text>
                </PressableScale>
              ) : null}
            </View>
          )}

          {!ready && !loadError && track.length >= 2 ? (
            <View pointerEvents="none" style={styles.loadingOverlay}>
              <ActivityIndicator color={HW.primary} size="large" />
              <Text style={[styles.fallbackText, { fontFamily: fonts.medium }]}>Loading 3D terrain…</Text>
            </View>
          ) : null}

          {enabledStats.length > 0 ? (
            <View pointerEvents="none" style={[styles.statsBanner, { top: Math.max(insets.top, 12) + 56 }]}>
              <View style={styles.statsBrand}>
                <CoHealthRingLogo size={16} />
                <Text style={[styles.statsBrandText, { fontFamily: fonts.bold }]}>
                  {stats?.sportName || 'CoHealth'} · {pitch3d ? '3D Terrain' : '2D'}
                </Text>
              </View>
              <View style={styles.statsGrid}>
                {enabledStats.map((key) => {
                  const s = statValues[key];
                  return (
                    <View key={key} style={styles.statCell}>
                      <View style={styles.statLblRow}>
                        <Ionicons name={s.icon} size={11} color="rgba(255,255,255,0.68)" />
                        <Text style={[styles.statLbl, { fontFamily: fonts.regular }]}>{s.label}</Text>
                      </View>
                      <Text style={[styles.statVal, { fontFamily: fonts.numeral }]}>{s.value}</Text>
                    </View>
                  );
                })}
              </View>
            </View>
          ) : null}
        </View>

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
                    <Ionicons name={opt.icon} size={13} color={on ? HW.onPrimary : '#FFFFFF'} />
                    <Text
                      style={[
                        styles.statChipText,
                        { color: on ? HW.onPrimary : '#FFFFFF', fontFamily: on ? fonts.bold : fonts.medium },
                      ]}>
                      {opt.label}
                    </Text>
                  </PressableScale>
                );
              })}
            </View>
          </View>
        ) : null}

        <View style={[styles.bottomHud, { paddingBottom: Math.max(insets.bottom, 16) + 8 }]}>
          <View style={styles.hudCard}>
            <View style={styles.progressTrack}>
              <View style={[styles.progressFill, { width: `${exporting ? exportPct : pct}%` }]} />
            </View>
            {exporting ? (
              <View style={styles.hudControls}>
                <ActivityIndicator color={HW.primary} />
                <View style={styles.pctWrap}>
                  <Text style={[styles.hudTitle, { fontFamily: fonts.bold }]}>Exporting 9:16 MP4…</Text>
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
                    onPress={togglePlay}
                    style={styles.playBtn}>
                    <Ionicons name={playing ? 'pause' : 'play'} size={22} color={HW.onPrimary} />
                  </PressableScale>
                  <View style={styles.pctWrap}>
                    <Text style={[styles.hudTitle, { fontFamily: fonts.bold }]}>
                      {pitch3d ? '3D Terrain Flyover' : '2D Flyover'}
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
                              { color: active ? HW.onPrimary : '#FFFFFF', fontFamily: fonts.bold },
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
                  <PressableScale
                    disabled={!ready}
                    onPress={() => void handleExportVideo()}
                    style={[styles.exportPill, !ready && styles.exportDisabled]}>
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
  map: { flex: 1, backgroundColor: '#000000' },
  fallback: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 10, paddingHorizontal: 24 },
  fallbackText: { color: '#A1A1A6', fontSize: 14, textAlign: 'center' },
  retryBtn: { backgroundColor: HW.primary, paddingHorizontal: 18, paddingVertical: 9, borderRadius: 999, marginTop: 4 },
  loadingOverlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(0,0,0,0.68)',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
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
  modePill: { paddingHorizontal: 9, paddingVertical: 6, borderRadius: 999 },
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
  statCell: { minWidth: 68, gap: 1 },
  statLblRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  statVal: { color: '#FFFFFF', fontSize: 16, lineHeight: 20 },
  statLbl: { color: 'rgba(255,255,255,0.68)', fontSize: 10, lineHeight: 13 },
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
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: '#2C2C2E',
  },
  statChipActive: { backgroundColor: HW.primary },
  statChipText: { fontSize: 12 },
  bottomHud: { position: 'absolute', left: HW_SPACE.md, right: HW_SPACE.md, bottom: 0 },
  hudCard: {
    backgroundColor: 'rgba(18,18,22,0.92)',
    borderRadius: HW_RADIUS.card,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255,255,255,0.16)',
    padding: HW_SPACE.md,
    gap: 10,
  },
  progressTrack: { height: 4, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.18)', overflow: 'hidden' },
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
  hudSub: { color: '#A1A1A6', fontSize: 12, lineHeight: 16 },
  speedRow: { flexDirection: 'row', gap: 6 },
  speedBtn: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999, backgroundColor: '#2C2C2E' },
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
    backgroundColor: '#2C2C2E',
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
  exportDisabled: { opacity: 0.45 },
  actionText: { fontSize: 13 },
  cancelBtn: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: 'rgba(239,68,68,0.16)',
  },
});
