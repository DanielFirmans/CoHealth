import type { MapMode } from '@/features/map/mapMode';
import type { LatLon } from '@/features/workouts/analysis/types';

export interface FlyoverHtmlOptions {
  /** Uniformly resampled [lat, lon] points. */
  track: readonly LatLon[];
  totalDistM?: number;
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
 * - Uses lighter `bright` style (instead of heavy `liberty` 3D buildings), capped pixelRatio (<= 1.25),
 *   no antialiasing, and throttled GeoJSON/bridge updates for smooth, lightweight 3D terrain flyovers.
 * - Exports crisp 9:16 (720x1280) JPEG frames directly from the WebGL canvas with cover-cropping and
 *   drawn CoHealth ring logo + stats HUD so exported MP4 videos are never black or squashed.
 */
export function buildFlyoverHtml(opts: FlyoverHtmlOptions): string {
  const coords = opts.track.map((p) => [Number(p[1].toFixed(6)), Number(p[0].toFixed(6))]);
  const totalDistM = opts.totalDistM ?? 0;
  const baseZoom3d = totalDistM > 30_000 ? 12.2 : totalDistM > 8_000 ? 13.1 : 14.2;
  const baseZoom2d = totalDistM > 30_000 ? 11.4 : totalDistM > 8_000 ? 12.6 : 13.8;
  const payload = JSON.stringify({
    coords,
    mode: opts.mode,
    pitch3d: opts.pitch3d,
    accent: opts.accentColor,
    speed: opts.initialSpeed,
    durationMs: opts.baseDurationMs,
    autoPlay: opts.autoPlay,
    zoom3d: baseZoom3d,
    zoom2d: baseZoom2d,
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
  .maplibregl-ctrl-bottom-left, .maplibregl-ctrl-bottom-right { opacity: 0.78; }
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
    if (mode === 'white') return 'https://tiles.openfreemap.org/styles/bright';
    if (mode === 'dark') return 'https://tiles.openfreemap.org/styles/dark';
    var layers = [
      { id: 'bg', type: 'background', paint: { 'background-color': '#0b1016' } },
      { id: 'sat', type: 'raster', source: 'esri-sat', minzoom: 0, maxzoom: 19 }
    ];
    var sources = {
      'esri-sat': { type: 'raster', tiles: ESRI_SAT, tileSize: 256, maxzoom: 18, attribution: '© Esri' }
    };
    if (mode === 'hybrid') {
      sources['esri-labels'] = { type: 'raster', tiles: ESRI_LABELS, tileSize: 256, maxzoom: 18 };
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
    durationMs: CFG.durationMs || 28000,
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
    var ahead = coords[Math.min(maxIdx, lo + 8)];
    return { pt: pt, lo: lo, ahead: ahead };
  }

  state.bearing = bearingBetween(coords[0], coords[Math.min(coords.length - 1, 8)]);

  var map;
  try {
    map = new maplibregl.Map({
      container: 'map',
      style: styleFor(state.mode),
      center: coords[0],
      zoom: state.pitch3d ? CFG.zoom3d : CFG.zoom2d,
      pitch: state.pitch3d ? 56 : 0,
      bearing: state.pitch3d ? state.bearing : 0,
      maxPitch: 68,
      maxTileCacheSize: 220,
      fadeDuration: 100,
      pixelRatio: Math.min(window.devicePixelRatio || 1, 1.25),
      antialias: false,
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
        maxzoom: 14,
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
          'hillshade-exaggeration': (state.mode === 'satellite' || state.mode === 'hybrid') ? 0.34 : 0.48,
          'hillshade-shadow-color': '#000000',
          'hillshade-highlight-color': '#ffffff'
        }
      }, insertBefore);
    } else {
      map.setLayoutProperty('aws-hillshade', 'visibility', state.pitch3d ? 'visible' : 'none');
    }
    map.setTerrain(state.pitch3d ? { source: 'aws-terrain', exaggeration: 1.4 } : null);

    var s = sampleAt(state.progress);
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
      map.addSource('route-base', {
        type: 'geojson',
        data: { type: 'FeatureCollection', features: [{ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: coords } }] }
      });
      map.addLayer({
        id: 'route-base-line',
        type: 'line',
        source: 'route-base',
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: { 'line-color': 'rgba(255,255,255,0.42)', 'line-width': 3.5 }
      });
    }
    if (!map.getSource('route-prog')) {
      map.addSource('route-prog', { type: 'geojson', data: progData });
      map.addLayer({
        id: 'route-prog-casing',
        type: 'line',
        source: 'route-prog',
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: { 'line-color': 'rgba(0,0,0,0.62)', 'line-width': 8.5 }
      });
      map.addLayer({
        id: 'route-prog-line',
        type: 'line',
        source: 'route-prog',
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: { 'line-color': CFG.accent || '#F96928', 'line-width': 5 }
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
          'circle-radius': 8,
          'circle-color': CFG.accent || '#F96928',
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
      state.bearing = lerpAngle(state.bearing, tb, smooth ? 0.08 : 1);
    }
    var opts = {
      center: s.pt,
      zoom: state.pitch3d ? CFG.zoom3d : CFG.zoom2d,
      pitch: state.pitch3d ? 56 : 0,
      bearing: state.pitch3d ? state.bearing : 0
    };
    if (smooth) map.jumpTo(opts);
    else map.easeTo({ center: opts.center, zoom: opts.zoom, pitch: opts.pitch, bearing: opts.bearing, duration: 350 });
  }

  // Offscreen 9:16 canvas for crisp, un-squashed MP4 frame composition.
  var outCanvas = document.createElement('canvas');
  outCanvas.width = 720;
  outCanvas.height = 1280;
  var outCtx = outCanvas.getContext('2d');

  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function drawExportFrame(items, sportName, is3d) {
    var src = map.getCanvas();
    var sw = src.width, sh = src.height;
    var dw = 720, dh = 1280;
    outCtx.fillStyle = '#000000';
    outCtx.fillRect(0, 0, dw, dh);
    if (sw > 0 && sh > 0) {
      // Aspect-preserving cover crop so terrain and route never stretch or squash.
      var scale = Math.max(dw / sw, dh / sh);
      var cw = sw * scale, ch = sh * scale;
      outCtx.drawImage(src, (dw - cw) / 2, (dh - ch) / 2, cw, ch);
    }

    if (items && items.length > 0) {
      var padX = 28, cardW = dw - padX * 2, cardY = 64;
      var cardH = 148;
      roundRect(outCtx, padX, cardY, cardW, cardH, 24);
      outCtx.fillStyle = 'rgba(12,12,16,0.82)';
      outCtx.fill();
      outCtx.strokeStyle = 'rgba(255,255,255,0.18)';
      outCtx.lineWidth = 1.5;
      outCtx.stroke();

      // HD CoHealth gradient ring mark
      var gx = padX + 34, gy = cardY + 34;
      var grad = outCtx.createLinearGradient(gx - 12, gy + 12, gx + 12, gy - 12);
      grad.addColorStop(0, '#FFB238');
      grad.addColorStop(0.5, '#FF6E3B');
      grad.addColorStop(1, '#FF3A52');
      outCtx.beginPath();
      outCtx.arc(gx, gy, 11, 0, Math.PI * 2);
      outCtx.strokeStyle = grad;
      outCtx.lineWidth = 5;
      outCtx.stroke();

      outCtx.fillStyle = '#FFFFFF';
      outCtx.font = 'bold 21px sans-serif';
      outCtx.textBaseline = 'middle';
      outCtx.fillText((sportName || 'CoHealth') + ' · ' + (is3d ? '3D Terrain' : '2D'), gx + 24, gy + 1);

      var colW = (cardW - 44) / Math.max(1, items.length);
      for (var i = 0; i < items.length; i++) {
        var cx = padX + 22 + colW * i;
        outCtx.fillStyle = 'rgba(255,255,255,0.68)';
        outCtx.font = '15px sans-serif';
        outCtx.fillText(items[i].label, cx, cardY + 80);
        outCtx.fillStyle = '#FFFFFF';
        outCtx.font = 'bold 25px sans-serif';
        outCtx.fillText(items[i].value, cx, cardY + 112);
      }
    }

    // Bottom subtle CoHealth watermark
    outCtx.fillStyle = 'rgba(0,0,0,0.45)';
    roundRect(outCtx, dw / 2 - 86, dh - 64, 172, 34, 17);
    outCtx.fill();
    var wg = outCtx.createLinearGradient(dw / 2 - 64, dh - 37, dw / 2 - 48, dh - 57);
    wg.addColorStop(0, '#FFB238');
    wg.addColorStop(1, '#FF3A52');
    outCtx.beginPath();
    outCtx.arc(dw / 2 - 58, dh - 47, 7, 0, Math.PI * 2);
    outCtx.strokeStyle = wg;
    outCtx.lineWidth = 3.2;
    outCtx.stroke();
    outCtx.fillStyle = '#FFFFFF';
    outCtx.font = 'bold 17px sans-serif';
    outCtx.fillText('CoHealth', dw / 2 - 42, dh - 46);

    return outCanvas.toDataURL('image/jpeg', 0.86);
  }

  var ready = false;
  map.on('style.load', function () {
    applyTerrainAndOverlays();
    if (!ready) {
      ready = true;
      var s = sampleAt(state.progress);
      map.jumpTo({
        center: s.pt,
        zoom: state.pitch3d ? CFG.zoom3d : CFG.zoom2d,
        pitch: state.pitch3d ? 56 : 0,
        bearing: state.pitch3d ? state.bearing : 0
      });
      post({ type: 'ready' });
    }
  });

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
  var lastGeoTs = 0;
  var lastPostTs = 0;
  function tick(ts) {
    if (lastTs === 0) lastTs = ts;
    var dt = Math.min(80, ts - lastTs);
    lastTs = ts;
    if (ready && state.playing && !state.exporting) {
      state.progress = Math.min(1, state.progress + (dt * state.speed) / state.durationMs);
      var s = sampleAt(state.progress);
      if (state.follow) snapCamera(s, true);
      if (ts - lastGeoTs >= 45 || state.progress >= 1) {
        lastGeoTs = ts;
        updateRoute(state.progress);
      }
      if (ts - lastPostTs >= 100 || state.progress >= 1) {
        lastPostTs = ts;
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
        if (state.follow) snapCamera(sampleAt(state.progress), false);
        else map.easeTo({ pitch: state.pitch3d ? 56 : 0, bearing: state.pitch3d ? state.bearing : 0, duration: 350 });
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
    } else if (msg.type === 'exportFrame') {
      state.progress = Math.max(0, Math.min(1, Number(msg.progress) || 0));
      var es = updateRoute(state.progress);
      snapCamera(es, true);
      map.triggerRepaint();
      setTimeout(function () {
        try {
          var dataUrl = drawExportFrame(msg.items || [], msg.sportName || '', !!msg.is3d);
          post({ type: 'exportFrame', index: msg.index, dataUrl: dataUrl });
        } catch (err) {
          post({ type: 'exportError', message: err && err.message ? err.message : String(err) });
        }
      }, 110);
    }
  }

  window.addEventListener('message', function (e) { handleMsg(e.data); });
  document.addEventListener('message', function (e) { handleMsg(e.data); });
})();
</script>
</body>
</html>`;
}
