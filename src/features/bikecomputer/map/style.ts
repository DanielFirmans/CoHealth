import { maplibreStyle, TILEJSON_URL, type MapTheme, type MaplibreStyle } from '@/features/map/palette';
import type { MapMode } from '@/features/map/mapModeStore';

import { ridePalette } from './ridePalette';
import { pmtilesStreamUrl, pmtilesUrl, type InstalledRegion } from './storage';

export type MapSourceKind = 'offline' | 'stream' | 'online';

export type StyleSource =
  | { type: 'vector'; url: string; attribution: string }
  | { type: 'raster'; tiles: string[]; tileSize: number; maxzoom?: number; attribution: string }
  | {
      type: 'raster-dem';
      tiles: string[];
      tileSize: number;
      maxzoom?: number;
      encoding: 'terrarium' | 'mapbox';
      attribution: string;
    };

export interface ResolvableStyle extends Omit<MaplibreStyle, 'sources'> {
  sources: Record<string, StyleSource>;
  terrain?: { source: string; exaggeration: number };
}

export interface ResolvedMapStyle {
  style: ResolvableStyle;
  source: MapSourceKind;
  /** Changes whenever the source, its file version or the look changes: use it as the map's React `key`. */
  key: string;
  /** Credit to show on the map. */
  attribution: string;
}

export interface ResolveMapStyleOptions {
  theme: MapTheme;
  /** Optional 4-mode basemap override (`white`, `dark`, `satellite`, `hybrid`). */
  mode?: MapMode;
  /** Enable 3D DEM terrain extrusion + hillshade relief (mountains & ridges). */
  terrain?: boolean;
  /** High-contrast ride palette instead of the app's map palette. */
  ride?: boolean;
  /** The installed region that covers the rider, if any. */
  region?: InstalledRegion | null;
  /** https URL of a catalog `.pmtiles` file to stream when no region is installed; null or absent means go online. */
  streamUrl?: string | null;
}

// i18n-ok: legal credit lines (ODbL / CC-BY / Esri), shown as written
const CREDIT_PMTILES = '© OpenStreetMap contributors © OpenMapTiles';
// i18n-ok: legal credit line, same as the route map's
const CREDIT_ONLINE = '© OpenFreeMap © OpenMapTiles © OpenStreetMap contributors';
// i18n-ok: Esri World Imagery credit
const CREDIT_SATELLITE = '© Esri, Maxar, Earthstar Geographics';
// i18n-ok: Hybrid credit
const CREDIT_HYBRID = '© Esri · © OpenFreeMap © OpenStreetMap contributors';

const ESRI_SATELLITE_TILES = [
  'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
];

/** Free AWS/Mapzen Terrarium DEM elevation tiles for 3D terrain & mountain hillshading. */
const TERRARIUM_DEM_TILES = [
  'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png',
];

const TERRAIN_SOURCE_ID = 'terrain-dem';

function applyTerrain(style: ResolvableStyle, enabled: boolean | undefined, isSatellite: boolean): ResolvableStyle {
  if (!enabled) return style;
  const hillshadeLayer = {
    id: 'terrain-hillshade',
    type: 'hillshade' as const,
    source: TERRAIN_SOURCE_ID,
    paint: {
      'hillshade-exaggeration': isSatellite ? 0.35 : 0.52,
      'hillshade-shadow-color': '#000000',
      'hillshade-highlight-color': '#FFFFFF',
      'hillshade-accent-color': '#2B3A42',
    },
  };
  // Place hillshade right after the background/raster base so roads and labels stay crisp on top.
  const insertAt = Math.min(isSatellite ? 2 : 1, style.layers.length);
  const layers = [...style.layers.slice(0, insertAt), hillshadeLayer as (typeof style.layers)[number], ...style.layers.slice(insertAt)];
  return {
    ...style,
    sources: {
      ...style.sources,
      [TERRAIN_SOURCE_ID]: {
        type: 'raster-dem',
        tiles: TERRARIUM_DEM_TILES,
        tileSize: 256,
        maxzoom: 15,
        encoding: 'terrarium',
        attribution: '© Mapzen / AWS Open Data',
      },
    },
    terrain: { source: TERRAIN_SOURCE_ID, exaggeration: 1.55 },
    layers,
  };
}

/** The vector source id inside `maplibreStyle()`: its layers refer to it by this name. */
export const MAP_SOURCE_ID = 'openmaptiles';

export function resolveMapStyle(opts: ResolveMapStyleOptions): ResolvedMapStyle {
  const mode = opts.mode;
  const terrain = opts.terrain === true;
  const dimKey = terrain ? ':3d' : ':2d';

  if (mode === 'satellite' || mode === 'hybrid') {
    const rasterSource: StyleSource = {
      type: 'raster',
      tiles: ESRI_SATELLITE_TILES,
      tileSize: 256,
      maxzoom: 19,
      attribution: CREDIT_SATELLITE,
    };

    if (mode === 'satellite') {
      return {
        style: applyTerrain(
          {
            version: 8,
            name: 'cohealth-satellite',
            sources: { satellite: rasterSource },
            layers: [
              { id: 'background', type: 'background', paint: { 'background-color': '#0B0F14' } },
              { id: 'satellite-tiles', type: 'raster', source: 'satellite', paint: { 'raster-opacity': 1 } },
            ],
          },
          terrain,
          true,
        ),
        source: 'online',
        key: `online:satellite${dimKey}`,
        attribution: CREDIT_SATELLITE,
      };
    }

    // Hybrid: satellite imagery + vector roads/boundaries/waterways overlay
    const vecBase = maplibreStyle('dark');
    const roadOverlayLayers = vecBase.layers
      .filter((l) => l.id.startsWith('road-') || l.id === 'boundary' || l.id === 'waterway')
      .map((l) => ({
        ...l,
        paint: {
          ...l.paint,
          ...(l.id.endsWith('-casing')
            ? { 'line-color': 'rgba(0,0,0,0.65)', 'line-opacity': 0.85 }
            : l.id.startsWith('road-')
              ? { 'line-color': 'rgba(255,255,255,0.88)', 'line-opacity': 0.9 }
              : { 'line-opacity': 0.7 }),
        },
      }));
    const vectorUrl: string =
      (opts.region ? pmtilesUrl(opts.region.path) : opts.streamUrl ? pmtilesStreamUrl(opts.streamUrl) : null) ?? TILEJSON_URL;

    return {
      style: applyTerrain(
        {
          version: 8,
          name: 'cohealth-hybrid',
          sources: {
            satellite: rasterSource,
            [MAP_SOURCE_ID]: { type: 'vector', url: vectorUrl, attribution: CREDIT_ONLINE },
          },
          layers: [
            { id: 'background', type: 'background', paint: { 'background-color': '#0B0F14' } },
            { id: 'satellite-tiles', type: 'raster', source: 'satellite', paint: { 'raster-opacity': 1 } },
            ...roadOverlayLayers,
          ],
        },
        terrain,
        true,
      ),
      source: 'online',
      key: `online:hybrid:${opts.region ? `${opts.region.id}:${opts.region.version}` : 'vec'}${dimKey}`,
      attribution: CREDIT_HYBRID,
    };
  }

  const effectiveTheme: MapTheme = mode === 'white' ? 'light' : mode === 'dark' ? 'dark' : opts.theme;
  const base = opts.ride ? maplibreStyle(effectiveTheme, ridePalette(effectiveTheme)) : maplibreStyle(effectiveTheme);
  const look = `${effectiveTheme}${opts.ride ? '-ride' : ''}${dimKey}`;

  const withSource = (url: string, attribution: string): ResolvableStyle =>
    applyTerrain(
      {
        ...base,
        sources: { [MAP_SOURCE_ID]: { type: 'vector', url, attribution } },
      },
      terrain,
      false,
    );

  if (opts.region) {
    const url = pmtilesUrl(opts.region.path);
    return {
      style: withSource(url, CREDIT_PMTILES),
      source: 'offline',
      key: `offline:${opts.region.id}:${opts.region.version}:${look}`,
      attribution: CREDIT_PMTILES,
    };
  }

  const stream = opts.streamUrl ? pmtilesStreamUrl(opts.streamUrl) : null;
  if (stream) {
    return {
      style: withSource(stream, CREDIT_PMTILES),
      source: 'stream',
      key: `stream:${opts.streamUrl}:${look}`,
      attribution: CREDIT_PMTILES,
    };
  }

  return {
    style: withSource(TILEJSON_URL, CREDIT_ONLINE),
    source: 'online',
    key: `online:${look}`,
    attribution: CREDIT_ONLINE,
  };
}
