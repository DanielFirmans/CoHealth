import type { MapMode } from '@/features/map/mapMode';
import type { LatLon } from '@/features/workouts/analysis/types';

export interface FlyoverHtmlOptions {
  /** Uniformly resampled [lat, lon] points. */
  track: readonly LatLon[];
  mode: MapMode;
  pitch3d: boolean;
  /** Route accent colour (hex). */
  accentColor: string;
  initialSpeed: number;
  baseDurationMs: number;
  /** If true, start playing immediately after load. */
  autoPlay: boolean;
}

/**
 * Self-contained HTML page for MapLibre GL JS v5.24.2 inside Android/iOS WebView.
 * Provides real WebGL 3D terrain extrusion (AWS Terrarium DEM, no API key),
 * OpenFreeMap vector styles (`liberty` with 3D buildings / `dark`), and Esri Satellite / Hybrid.
 * Animation runs inside WebView's own requestAnimationFrame loop for smooth 60fps.
 */
export function buildFlyoverHtml(opts: FlyoverHtmlOptions): string {
  const coords = opts.track.map((p) => [Number(p[1].toFixed(6)), Number(p[0].toFixed(6))]);
  const payload = JSON.stringify({
    coords,
    mode: opts.mode,
    pitch3d: opts.pitch3d,
    accent: opts.accentColor,
    speed: opts.initialSpeed,
    durationMs: opts.baseDurationMs,
    autoPlay: opts.autoPlay,
  }).replace(/</g, '\\u003c');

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
  .maplibregl-ctrl-bottom-left, .maplibregl-ctrl-bottom-right { opacity: 0.85; }
</style>
</head>
<body>
<div id="map"></div>
<script src="https://unpkg.com/maplibre-gl@5.24.2/dist/maplibre-gl.js"></script>
<script>
(function () {
  var CFG = ${payload};
  var coords = CFG.coords;
  var post = function (msg) {
    try { window.ReactNativeWebView && window.ReactNativeWebView.postMessage(JSON.stringify(msg)); } catch (e) {}
  };

  if (typeof maplibregl === 'undefined' || !coords || coords.length < 2) {
    post({ type: 'error', message: typeof maplibregl === 'undefined' ? 'MapLibre GL JS failed to load (check internet).' : 'Route too short.' });
    return;
  }

  var DEM_TILES = ['https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png'];
  var ESRI_SAT = ['https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'];
  var ESRI_LABELS = ['https://services.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}'];

  function styleFor(mode) {
    if (mode === 'white') return 'https://tiles.openfreemap.org/styles/liberty';
    if (mode === 'dark') return 'https://tiles.openfreemap.org/styles/dark';
    var layers = [
      { id: 'bg', type: 'background', paint: { 'background-color': '#0b1016' } },
      { id: 'sat', type: 'raster', source: 'esri-sat', minzoom: 0, maxzoom: 19 }
    ];
    var sources = {
      'esri-sat': {
        type: 'raster',
        tiles: ESRI_SAT,
        tileSize: 256,
        maxzoom: 18,
        attribution: '© Esri'
      }
    };
    if (mode === 'hybrid') {
      sources['esri-labels'] = {
        type: 'raster',
        tiles: ESRI_LABELS,
        tileSize: 256,
        maxzoom: 18
      };
      layers.push({ id: 'labels', type: 'raster', source: 'esri-labels', minzoom: 0, maxzoom: 19 });
    }
    return { version: 8, sources: sources, layers: layers };
  }

  var state = {
    mode: CFG.mode,
    pitch3d: !!CFG.pitch3d,
    speed: CFG.speed || 1,
    playing: !!CFG.autoPlay,
    follow: true,
    progress: 0,
    bearing: 0,
    durationMs: CFG.durationMs || 22000,
    exporting: false
  };

  function bearingBetween(a, b) {
    var lat1 = a[1] * Math.PI / 180, lat2 = b[1] * Math.PI / 180;
    var dLon = (b[0] - a[0]) * Math.PI / 180;
    var y = Math.sin(dLon) * Math.cos(lat2);
    var x = Math.cos(lat1) * Math.sin(lat2) - Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLon);
    return (Math.atan2(y, x) * 180 / Math.PI + 360) % 360;
  }

  function lerpAngle(from, to, alpha) {
    var diff = ((to - from + 540) % 360) - 180;
    return (from + diff * alpha + 360) % 360;
  }

  function sampleAt(p) {
    var maxIdx = coords.length - 1;
    var exact = Math.max(0, Math.min(maxIdx, p * maxIdx));
    var lo = Math.floor(exact);
    var hi = Math.min(maxIdx, lo + 1);
    var frac = exact - lo;
    var a = coords[lo], b = coords[hi];
    var pt = [a[0] + (b[0] - a[0]) * frac, a[1] + (b[1] - a[1]) * frac];
    var ahead = coords[Math.min(maxIdx, lo + 6)];
    return { pt: pt, lo: lo, ahead: ahead };
  }

  state.bearing = bearingBetween(coords[0], coords[Math.min(coords.length - 1, 5)]);

  var map;
  try {
    map = new maplibregl.Map({
      container: 'map',
      style: styleFor(state.mode),
      center: coords[0],
      zoom: state.pitch3d ? 13.8 : 13.2,
      pitch: state.pitch3d ? 62 : 0,
      bearing: state.pitch3d ? state.bearing : 0,
      maxPitch: 75,
      antialias: true,
      canvasContextAttributes: { preserveDrawingBuffer: true }
    });
  } catch (e) {
    post({ type: 'error', message: 'WebGL init failed: ' + (e && e.message ? e.message : String(e)) });
    return;
  }

  function applyTerrainAndOverlays() {
    if (!map.getSource('aws-terrain')) {
      map.addSource('aws-terrain', {
        type: 'raster-dem',
        tiles: DEM_TILES,
        encoding: 'terrarium',
        tileSize: 256,
        maxzoom: 15,
        attribution: '© AWS / Mapzen'
      });
    }
    var styleLayers = (map.getStyle() && map.getStyle().layers) || [];
    if (!map.getLayer('aws-hillshade')) {
      var insertBefore;
      for (var i = 0; i < styleLayers.length; i++) {
        if (styleLayers[i].type === 'symbol' || styleLayers[i].id === 'labels') {
          insertBefore = styleLayers[i].id;
          break;
        }
      }
      map.addLayer({
        id: 'aws-hillshade',
        type: 'hillshade',
        source: 'aws-terrain',
        layout: { visibility: state.pitch3d ? 'visible' : 'none' },
        paint: {
          'hillshade-exaggeration': (state.mode === 'satellite' || state.mode === 'hybrid') ? 0.35 : 0.55,
          'hillshade-shadow-color': '#000000',
          'hillshade-highlight-color': '#ffffff'
        }
      }, insertBefore);
    } else {
      map.setLayoutProperty('aws-hillshade', 'visibility', state.pitch3d ? 'visible' : 'none');
    }
    map.setTerrain(state.pitch3d ? { source: 'aws-terrain', exaggeration: 1.45 } : null);

    var s = sampleAt(state.progress);
    var fullData = {
      type: 'FeatureCollection',
      features: [{ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: coords } }]
    };
    var progCoords = coords.slice(0, Math.max(1, s.lo + 1));
    progCoords.push(s.pt);
    var progData = {
      type: 'FeatureCollection',
      features: progCoords.length >= 2 ? [{ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: progCoords } }] : []
    };
    var headData = {
      type: 'FeatureCollection',
      features: [{ type: 'Feature', properties: {}, geometry: { type: 'Point', coordinates: s.pt } }]
    };

    if (!map.getSource('route-base')) {
      map.addSource('route-base', { type: 'geojson', data: fullData });
      map.addLayer({
        id: 'route-base-line',
        type: 'line',
        source: 'route-base',
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: { 'line-color': 'rgba(255,255,255,0.45)', 'line-width': 4 }
      });
    }
    if (!map.getSource('route-prog')) {
      map.addSource('route-prog', { type: 'geojson', data: progData });
      map.addLayer({
        id: 'route-prog-casing',
        type: 'line',
        source: 'route-prog',
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: { 'line-color': 'rgba(0,0,0,0.65)', 'line-width': 9 }
      });
      map.addLayer({
        id: 'route-prog-line',
        type: 'line',
        source: 'route-prog',
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: { 'line-color': CFG.accent || '#FF6600', 'line-width': 5.5 }
      });
    } else {
      map.getSource('route-prog').setData(progData);
    }
    if (!map.getSource('route-head')) {
      map.addSource('route-head', { type: 'geojson', data: headData });
      map.addLayer({
        id: 'route-head-dot',
        type: 'circle',
        source: 'route-head',
        paint: {
          'circle-radius': 8.5,
          'circle-color': CFG.accent || '#FF6600',
          'circle-stroke-width': 3,
          'circle-stroke-color': '#FFFFFF'
        }
      });
    } else {
      map.getSource('route-head').setData(headData);
    }
  }

  function updateRoute(p) {
    var s = sampleAt(p);
    var progCoords = coords.slice(0, Math.max(1, s.lo + 1));
    progCoords.push(s.pt);
    var progSrc = map.getSource('route-prog');
    if (progSrc) {
      progSrc.setData({
        type: 'FeatureCollection',
        features: progCoords.length >= 2 ? [{ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: progCoords } }] : []
      });
    }
    var headSrc = map.getSource('route-head');
    if (headSrc) {
      headSrc.setData({
        type: 'FeatureCollection',
        features: [{ type: 'Feature', properties: {}, geometry: { type: 'Point', coordinates: s.pt } }]
      });
    }
    return s;
  }

  function snapCamera(s, smooth) {
    if (s.ahead[0] !== s.pt[0] || s.ahead[1] !== s.pt[1]) {
      var tb = bearingBetween(s.pt, s.ahead);
      state.bearing = lerpAngle(state.bearing, tb, smooth ? 0.12 : 1);
    }
    var opts = {
      center: s.pt,
      zoom: state.pitch3d ? 13.8 : 13.2,
      pitch: state.pitch3d ? 62 : 0,
      bearing: state.pitch3d ? state.bearing : 0
    };
    if (smooth) {
      map.jumpTo(opts);
    } else {
      map.easeTo({ ...opts, duration: 350 });
    }
  }

  var ready = false;
  map.on('style.load', function () {
    applyTerrainAndOverlays();
    if (!ready) {
      ready = true;
      var s = sampleAt(state.progress);
      map.jumpTo({
        center: s.pt,
        zoom: state.pitch3d ? 13.8 : 13.2,
        pitch: state.pitch3d ? 62 : 0,
        bearing: state.pitch3d ? state.bearing : 0
      });
      post({ type: 'ready' });
    }
  });

  // Unlock follow immediately whenever user touches/drags/zooms/rotates the map.
  function userMoved(e) {
    if (e && e.originalEvent && state.follow && !state.exporting) {
      state.follow = false;
      post({ type: 'followChange', follow: false });
    }
  }
  map.on('dragstart', userMoved);
  map.on('zoomstart', userMoved);
  map.on('rotatestart', userMoved);
  map.on('pitchstart', userMoved);

  var lastTs = 0;
  var lastPost = 0;
  function tick(ts) {
    if (lastTs === 0) lastTs = ts;
    var dt = Math.min(80, ts - lastTs);
    lastTs = ts;
    if (ready && state.playing && !state.exporting) {
      state.progress = Math.min(1, state.progress + (dt * state.speed) / state.durationMs);
      var s = updateRoute(state.progress);
      if (state.follow) snapCamera(s, true);
      if (ts - lastPost >= 50 || state.progress >= 1) {
        lastPost = ts;
        post({ type: 'progress', progress: state.progress, done: state.progress >= 1 });
      }
      if (state.progress >= 1) state.playing = false;
    }
    requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);

  function handleMsg(raw) {
    var msg;
    try { msg = JSON.parse(raw); } catch (e) { return; }
    if (!msg || !msg.type) return;
    if (msg.type === 'play') {
      if (state.progress >= 1) state.progress = 0;
      state.playing = true;
      lastTs = 0;
    } else if (msg.type === 'pause') {
      state.playing = false;
    } else if (msg.type === 'seek') {
      state.progress = Math.max(0, Math.min(1, Number(msg.progress) || 0));
      var s = updateRoute(state.progress);
      if (state.follow) snapCamera(s, true);
    } else if (msg.type === 'speed') {
      state.speed = Number(msg.speed) || 1;
    } else if (msg.type === 'follow') {
      state.follow = !!msg.follow;
      if (state.follow && ready) snapCamera(sampleAt(state.progress), false);
    } else if (msg.type === 'pitch3d') {
      state.pitch3d = !!msg.pitch3d;
      if (ready) {
        applyTerrainAndOverlays();
        if (state.follow) {
          snapCamera(sampleAt(state.progress), false);
        } else {
          map.easeTo({ pitch: state.pitch3d ? 62 : 0, bearing: state.pitch3d ? state.bearing : 0, duration: 350 });
        }
      }
    } else if (msg.type === 'mode' && msg.mode !== state.mode) {
      state.mode = msg.mode;
      if (ready) map.setStyle(styleFor(state.mode));
    } else if (msg.type === 'exportStart') {
      state.exporting = true;
      state.playing = false;
      state.follow = true;
    } else if (msg.type === 'exportEnd') {
      state.exporting = false;
    }
  }

  window.addEventListener('message', function (e) { handleMsg(e.data); });
  document.addEventListener('message', function (e) { handleMsg(e.data); });
})();
</script>
</body>
</html>`;
}
