import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { WebView, type WebViewMessageEvent } from 'react-native-webview';

import type { MapMode } from '@/features/map/mapMode';

export interface LiveTerrain3DMapProps {
  mode: MapMode;
  position: { lat: number; lon: number } | null;
  route?: readonly { lat: number; lon: number }[] | null;
  track?: readonly { lat: number; lon: number }[] | null;
  routeColor: string;
  trackColor: string;
  puckColor: string;
  follow: boolean;
  onFollowChange: (follow: boolean) => void;
}

function buildLive3DHtml(initial: {
  mode: MapMode;
  center: [number, number];
  routeColor: string;
  trackColor: string;
  puckColor: string;
}): string {
  const cfg = JSON.stringify(initial).replace(/</g, '\\u003c');
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no" />
<link rel="stylesheet" href="https://unpkg.com/maplibre-gl@5.24.2/dist/maplibre-gl.css" />
<style>
  html, body, #map { margin: 0; padding: 0; width: 100%; height: 100%; background: #000; overflow: hidden; }
  .maplibregl-ctrl-attrib { font-size: 9px !important; background: rgba(0,0,0,0.45) !important; color: rgba(255,255,255,0.75) !important; padding: 1px 5px !important; border-radius: 6px 0 0 0; }
  .maplibregl-ctrl-attrib a { color: rgba(255,255,255,0.85) !important; }
</style>
</head>
<body>
<div id="map"></div>
<script src="https://unpkg.com/maplibre-gl@5.24.2/dist/maplibre-gl.js"></script>
<script>
(function () {
  var CFG = ${cfg};
  var post = function (m) {
    try { window.ReactNativeWebView && window.ReactNativeWebView.postMessage(JSON.stringify(m)); } catch (e) {}
  };
  if (typeof maplibregl === 'undefined') return;

  var DEM = ['https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png'];
  var SAT = ['https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'];
  var LBL = ['https://services.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}'];

  function styleFor(mode) {
    if (mode === 'white') return 'https://tiles.openfreemap.org/styles/bright';
    if (mode === 'dark') return 'https://tiles.openfreemap.org/styles/dark';
    var sources = { sat: { type: 'raster', tiles: SAT, tileSize: 256, maxzoom: 18, attribution: '© Esri' } };
    var layers = [
      { id: 'bg', type: 'background', paint: { 'background-color': '#0b1016' } },
      { id: 'sat', type: 'raster', source: 'sat', minzoom: 0, maxzoom: 19 }
    ];
    if (mode === 'hybrid') {
      sources.lbl = { type: 'raster', tiles: LBL, tileSize: 256, maxzoom: 18 };
      layers.push({ id: 'lbl', type: 'raster', source: 'lbl', minzoom: 0, maxzoom: 19 });
    }
    return { version: 8, sources: sources, layers: layers };
  }

  var state = { mode: CFG.mode, follow: true, route: [], track: [], pos: CFG.center };
  var map = new maplibregl.Map({
    container: 'map',
    style: styleFor(state.mode),
    center: CFG.center,
    zoom: 13.6,
    pitch: 56,
    bearing: 0,
    maxPitch: 68,
    maxTileCacheSize: 180,
    fadeDuration: 100,
    pixelRatio: Math.min(window.devicePixelRatio || 1, 1.25),
    antialias: false
  });

  function lineFc(pts) {
    return {
      type: 'FeatureCollection',
      features: pts.length >= 2 ? [{ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: pts } }] : []
    };
  }
  function ptFc(pt) {
    return {
      type: 'FeatureCollection',
      features: pt ? [{ type: 'Feature', properties: {}, geometry: { type: 'Point', coordinates: pt } }] : []
    };
  }

  function applyLayers() {
    if (!map.getSource('dem')) {
      map.addSource('dem', { type: 'raster-dem', tiles: DEM, encoding: 'terrarium', tileSize: 256, maxzoom: 14, attribution: '© AWS / Mapzen' });
    }
    if (!map.getLayer('hill')) {
      var layers = (map.getStyle() && map.getStyle().layers) || [];
      var before;
      for (var i = 0; i < layers.length; i++) {
        if (layers[i].type === 'symbol' || layers[i].id === 'lbl') { before = layers[i].id; break; }
      }
      map.addLayer({
        id: 'hill', type: 'hillshade', source: 'dem',
        paint: { 'hillshade-exaggeration': (state.mode === 'satellite' || state.mode === 'hybrid') ? 0.34 : 0.48 }
      }, before);
    }
    map.setTerrain({ source: 'dem', exaggeration: 1.45 });

    if (!map.getSource('route')) {
      map.addSource('route', { type: 'geojson', data: lineFc(state.route) });
      map.addLayer({ id: 'route-l', type: 'line', source: 'route', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': CFG.routeColor, 'line-width': 4.5, 'line-opacity': 0.85 } });
    }
    if (!map.getSource('track')) {
      map.addSource('track', { type: 'geojson', data: lineFc(state.track) });
      map.addLayer({ id: 'track-l', type: 'line', source: 'track', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': CFG.trackColor, 'line-width': 5.5 } });
    }
    if (!map.getSource('puck')) {
      map.addSource('puck', { type: 'geojson', data: ptFc(state.pos) });
      map.addLayer({ id: 'puck-c', type: 'circle', source: 'puck', paint: { 'circle-radius': 8.5, 'circle-color': CFG.puckColor, 'circle-stroke-width': 3, 'circle-stroke-color': '#FFFFFF' } });
    }
  }

  var ready = false;
  map.on('style.load', function () {
    applyLayers();
    if (!ready) { ready = true; post({ type: 'ready' }); }
  });

  function userMoved(e) {
    if (e && e.originalEvent && state.follow) {
      state.follow = false;
      post({ type: 'follow', follow: false });
    }
  }
  map.on('dragstart', userMoved);
  map.on('zoomstart', userMoved);
  map.on('rotatestart', userMoved);
  map.on('pitchstart', userMoved);

  function handle(raw) {
    var m;
    try { m = JSON.parse(raw); } catch (e) { return; }
    if (!m || !m.type) return;
    if (m.type === 'mode' && m.mode !== state.mode) {
      state.mode = m.mode;
      if (ready) map.setStyle(styleFor(state.mode));
    } else if (m.type === 'update') {
      if (m.pos) {
        state.pos = m.pos;
        if (ready && map.getSource('puck')) map.getSource('puck').setData(ptFc(m.pos));
        if (ready && state.follow) map.easeTo({ center: m.pos, duration: 280 });
      }
      if (m.route) {
        state.route = m.route;
        if (ready && map.getSource('route')) map.getSource('route').setData(lineFc(m.route));
      }
      if (m.track) {
        state.track = m.track;
        if (ready && map.getSource('track')) map.getSource('track').setData(lineFc(m.track));
      }
    } else if (m.type === 'follow') {
      state.follow = !!m.follow;
      if (state.follow && ready && state.pos) {
        map.easeTo({ center: state.pos, zoom: 13.6, pitch: 56, duration: 400 });
      }
    }
  }
  window.addEventListener('message', function (e) { handle(e.data); });
  document.addEventListener('message', function (e) { handle(e.data); });
})();
</script>
</body>
</html>`;
}

/**
 * Real WebGL 3D terrain map (MapLibre GL JS + OpenFreeMap/Esri + AWS Terrarium DEM)
 * shown inside `Record workout` / `LiveWorkoutScreen` whenever the user toggles `3D` on.
 */
export function LiveTerrain3DMap({
  mode,
  position,
  route,
  track,
  routeColor,
  trackColor,
  puckColor,
  follow,
  onFollowChange,
}: LiveTerrain3DMapProps) {
  const webRef = useRef<WebView>(null);
  const [ready, setReady] = useState(false);

  const initialCenter = useMemo<[number, number]>(() => {
    if (position) return [position.lon, position.lat];
    if (route && route.length > 0) return [route[0]!.lon, route[0]!.lat];
    return [111.46, -7.87];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const html = useMemo(
    () => buildLive3DHtml({ mode, center: initialCenter, routeColor, trackColor, puckColor }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  const send = useCallback((msg: Record<string, unknown>) => {
    webRef.current?.postMessage(JSON.stringify(msg));
  }, []);

  useEffect(() => {
    if (ready) send({ type: 'mode', mode });
  }, [mode, ready, send]);

  useEffect(() => {
    if (!ready) return;
    send({
      type: 'update',
      pos: position ? [position.lon, position.lat] : null,
      route: route ? route.map((p) => [p.lon, p.lat]) : [],
      track: track ? track.map((p) => [p.lon, p.lat]) : [],
    });
  }, [ready, position, route, track, send]);

  useEffect(() => {
    if (ready && follow) send({ type: 'follow', follow: true });
  }, [ready, follow, send]);

  const onMessage = (e: WebViewMessageEvent) => {
    try {
      const m = JSON.parse(e.nativeEvent.data) as { type?: string; follow?: boolean };
      if (m.type === 'ready') setReady(true);
      else if (m.type === 'follow' && typeof m.follow === 'boolean') onFollowChange(m.follow);
    } catch {
      // Ignore malformed messages
    }
  };

  return (
    <View style={styles.fill}>
      <WebView
        ref={webRef}
        source={{ html, baseUrl: 'https://tiles.openfreemap.org' }}
        originWhitelist={['*']}
        javaScriptEnabled
        domStorageEnabled
        androidLayerType="hardware"
        mixedContentMode="never"
        scrollEnabled={false}
        bounces={false}
        overScrollMode="never"
        style={styles.fill}
        onMessage={onMessage}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, backgroundColor: '#000000' },
});
