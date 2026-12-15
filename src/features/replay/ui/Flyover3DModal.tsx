import { Ionicons } from '@expo/vector-icons';
import type { CameraRef, MapProps } from '@maplibre/maplibre-react-native';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Modal, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { PressableScale } from '@/components/PressableScale';
import { resolveMapStyle } from '@/features/bikecomputer/map/style';
import { HW, HW_RADIUS, HW_SPACE } from '@/features/huawei-ui/tokens';
import { MAP_MODES, useMapMode } from '@/features/map/mapModeStore';
import { loadMapLibre } from '@/features/routes/map/maplibre';
import type { LatLon } from '@/features/workouts/analysis/types';
import { useTheme } from '@/theme';

const SPEEDS = [1, 2, 4] as const;
const STEP_MS = 120;

function bearingBetween(a: LatLon, b: LatLon): number {
  const lat1 = (a[0] * Math.PI) / 180;
  const lat2 = (b[0] * Math.PI) / 180;
  const dLon = ((b[1] - a[1]) * Math.PI) / 180;
  const y = Math.sin(dLon) * Math.cos(lat2);
  const x = Math.cos(lat1) * Math.sin(lat2) - Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLon);
  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
}

function downsampleTrack(points: readonly LatLon[], maxPoints = 220): LatLon[] {
  if (points.length <= maxPoints) return [...points];
  const out: LatLon[] = [];
  const step = (points.length - 1) / (maxPoints - 1);
  for (let i = 0; i < maxPoints; i++) {
    out.push(points[Math.round(i * step)]!);
  }
  return out;
}

/**
 * Strava-style interactive 3D Flyover Replay modal:
 * animates a 55° pitched MapLibre camera along the recorded GPS track with Play/Pause, 1x/2x/4x speed,
 * progress bar, and live 4-mode map switcher (`White`, `Dark`, `Satellite`, `Hybrid`).
 */
export function Flyover3DModal({
  visible,
  segments,
  onClose,
}: {
  visible: boolean;
  segments: readonly (readonly LatLon[])[];
  onClose: () => void;
}) {
  const insets = useSafeAreaInsets();
  const { fonts } = useTheme();
  const { mode, setMode } = useMapMode();
  const maplibre = loadMapLibre();
  const cameraRef = useRef<CameraRef>(null);

  const track = useMemo(() => downsampleTrack(segments.flat()), [segments]);
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [speed, setSpeed] = useState<(typeof SPEEDS)[number]>(1);

  useEffect(() => {
    if (visible) {
      setIndex(0);
      setPlaying(true);
    }
  }, [visible]);

  useEffect(() => {
    if (!visible || !playing || track.length < 2) return;
    const id = setInterval(() => {
      setIndex((prev) => {
        const next = prev + speed;
        if (next >= track.length - 1) {
          setPlaying(false);
          return track.length - 1;
        }
        return next;
      });
    }, STEP_MS);
    return () => clearInterval(id);
  }, [visible, playing, speed, track.length]);

  const resolved = useMemo(
    () => resolveMapStyle({ theme: 'dark', mode, ride: false }),
    [mode],
  );

  const currentPoint = track[Math.min(index, Math.max(0, track.length - 1))];
  const lookAheadPoint = track[Math.min(index + 3, Math.max(0, track.length - 1))];

  useEffect(() => {
    if (!visible || !currentPoint) return;
    const bearing =
      lookAheadPoint && (lookAheadPoint[0] !== currentPoint[0] || lookAheadPoint[1] !== currentPoint[1])
        ? bearingBetween(currentPoint, lookAheadPoint)
        : 0;
    try {
      cameraRef.current?.easeTo({
        center: [currentPoint[1], currentPoint[0]],
        zoom: 15.8,
        pitch: 56,
        bearing,
        duration: STEP_MS + 60,
      });
    } catch {
      // Camera initializing
    }
  }, [visible, currentPoint, lookAheadPoint]);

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
    const slice = track.slice(0, Math.max(2, index + 1));
    return {
      type: 'FeatureCollection' as const,
      features:
        slice.length >= 2
          ? [
              {
                type: 'Feature' as const,
                properties: {},
                geometry: {
                  type: 'LineString' as const,
                  coordinates: slice.map((p) => [p[1], p[0]]),
                },
              },
            ]
          : [],
    };
  }, [track, index]);

  const markerGeoJson = useMemo(
    () => ({
      type: 'FeatureCollection' as const,
      features: currentPoint
        ? [
            {
              type: 'Feature' as const,
              properties: {},
              geometry: {
                type: 'Point' as const,
                coordinates: [currentPoint[1], currentPoint[0]],
              },
            },
          ]
        : [],
    }),
    [currentPoint],
  );

  const pct = track.length > 1 ? Math.round((index / (track.length - 1)) * 100) : 0;

  if (!visible) return null;

  const MapView = maplibre?.Map;
  const Camera = maplibre?.Camera;
  const GeoJSONSource = maplibre?.GeoJSONSource;
  const Layer = maplibre?.Layer;

  return (
    <Modal visible={visible} animationType="slide" statusBarTranslucent onRequestClose={onClose}>
      <View style={styles.root}>
        {MapView && Camera && GeoJSONSource && Layer && currentPoint ? (
          <MapView
            key={resolved.key}
            style={styles.map}
            mapStyle={resolved.style as unknown as MapProps['mapStyle']}
            logo={false}
            compass={false}
            attribution={false}
            touchRotate
            touchPitch>
            <Camera
              ref={cameraRef}
              initialViewState={{
                center: [track[0]![1], track[0]![0]],
                zoom: 15.8,
                pitch: 56,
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
                  'circle-radius': 8,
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

        {/* Top Bar: Close + 4 Map Modes */}
        <View style={[styles.topBar, { paddingTop: Math.max(insets.top, 12) + 6 }]}>
          <PressableScale
            accessibilityRole="button"
            accessibilityLabel="Close 3D Replay"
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
        </View>

        {/* Bottom HUD: Progress Bar + Play/Pause + Speed */}
        <View style={[styles.bottomHud, { paddingBottom: Math.max(insets.bottom, 16) + 8 }]}>
          <View style={styles.hudCard}>
            <View style={styles.progressTrack}>
              <View style={[styles.progressFill, { width: `${pct}%` }]} />
            </View>
            <View style={styles.hudControls}>
              <PressableScale
                accessibilityRole="button"
                accessibilityLabel={playing ? 'Pause' : 'Play'}
                onPress={() => {
                  if (index >= track.length - 1) setIndex(0);
                  setPlaying((p) => !p);
                }}
                style={styles.playBtn}>
                <Ionicons name={playing ? 'pause' : 'play'} size={22} color={HW.onPrimary} />
              </PressableScale>

              <View style={styles.pctWrap}>
                <Text style={[styles.hudTitle, { fontFamily: fonts.bold }]}>3D Flyover</Text>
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
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#000000' },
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
    gap: 8,
  },
  closeBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(18,18,22,0.86)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  modeStrip: {
    flexDirection: 'row',
    backgroundColor: 'rgba(18,18,22,0.86)',
    borderRadius: 999,
    padding: 4,
    gap: 2,
  },
  modePill: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
  },
  modePillActive: { backgroundColor: HW.primary },
  modeText: { fontSize: 11, lineHeight: 14 },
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
    gap: HW_SPACE.md,
  },
  progressTrack: {
    height: 4,
    borderRadius: 2,
    backgroundColor: 'rgba(255,255,255,0.18)',
    overflow: 'hidden',
  },
  progressFill: {
    height: 4,
    backgroundColor: HW.primary,
  },
  hudControls: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: HW_SPACE.md,
  },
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
});
