import type { CameraRef, MapProps } from '@maplibre/maplibre-react-native';
import { useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { resolveMapStyle } from '@/features/bikecomputer/map/style';
import { MapFloatingControls } from '@/features/map/MapFloatingControls';
import { useMapMode } from '@/features/map/mapModeStore';
import { boundsOf, lineCollection, pointCollection } from '@/features/routes/map/geometry';
import { FIT_PADDING } from '@/features/routes/map/mapConfig';
import { MapAttribution } from '@/features/routes/map/MapAttribution';
import { loadMapLibre } from '@/features/routes/map/maplibre';
import { RouteLayers } from '@/features/routes/map/RouteLayers';
import { formatRouteDistance, routeStats, type RoutePoint } from '@/features/routes/routeModel';
import { RouteView } from '@/features/workouts/RouteView';
import { spacing, useTheme } from '@/theme';

interface RouteMapProps {
  points: readonly RoutePoint[];
  /** Height of the map in dp; the width is the parent's. */
  height?: number;
  /** Optional custom line color override. */
  color?: string;
}

/**
 * A saved route on an interactive 2D/3D MapLibre basemap with White / Dark / Satellite / Hybrid switcher
 * and 3D DEM terrain when 3D mode is active.
 */
export function RouteMap({ points, height = 260, color }: RouteMapProps) {
  const { t } = useTranslation('routes');
  const { colors, radius } = useTheme();
  const maplibre = loadMapLibre();
  const { mode, setMode, pitch3d, togglePitch3d } = useMapMode();
  const [loadFailed, setLoadFailed] = useState(false);
  const cameraRef = useRef<CameraRef>(null);

  const resolved = useMemo(
    () => resolveMapStyle({ theme: 'dark', mode, terrain: pitch3d, ride: false }),
    [mode, pitch3d],
  );

  const shape = useMemo(() => {
    const bounds = boundsOf(points);
    if (!bounds || points.length < 2) return null;
    return {
      bounds,
      line: lineCollection([points]),
      start: pointCollection([points[0]]),
      end: pointCollection([points[points.length - 1]]),
      distanceM: routeStats(points).distanceM,
    };
  }, [points]);

  if (!maplibre || !shape || loadFailed) {
    return (
      <View style={styles.fallback}>
        <RouteView route={points} />
        {shape ? (
          <AppText variant="caption" muted>
            {maplibre ? t('map.loadFailedCaption') : t('map.unavailableCaption')}
          </AppText>
        ) : null}
      </View>
    );
  }

  const { Map: MapView, Camera } = maplibre;
  return (
    <View
      accessible
      accessibilityLabel={t('map.mapLabel', { distance: formatRouteDistance(shape.distanceM) })}
      style={[styles.frame, { height, borderRadius: radius.tile, backgroundColor: colors.muted }]}>
      <MapView
        key={`${shape.bounds.join(',')}:${resolved.key}`}
        mapStyle={resolved.style as unknown as MapProps['mapStyle']}
        logo={false}
        compass={false}
        touchRotate
        touchPitch
        attribution={false}
        onDidFailLoadingMap={() => setLoadFailed(true)}>
        <Camera
          ref={cameraRef}
          initialViewState={{ bounds: shape.bounds, padding: FIT_PADDING, pitch: pitch3d ? 50 : 0 }}
        />
        <RouteLayers maplibre={maplibre} color={color ?? colors.workouts} line={shape.line} start={shape.start} end={shape.end} />
      </MapView>
      <MapFloatingControls
        mode={mode}
        onMode={setMode}
        pitch3d={pitch3d}
        onToggle3d={togglePitch3d}
        onRecenter={() => {
          try {
            cameraRef.current?.fitBounds(shape.bounds, { padding: FIT_PADDING, duration: 500 });
          } catch {
            // Camera initializing
          }
        }}
        bottomOffset={12}
      />
      <MapAttribution />
    </View>
  );
}

const styles = StyleSheet.create({
  frame: { overflow: 'hidden' },
  fallback: { gap: spacing.sm },
});
