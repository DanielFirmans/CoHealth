import { describe, expect, it } from 'bun:test';

import { buildFlyoverHtml } from './flyoverHtml';

describe('buildFlyoverHtml', () => {
  it('embeds MapLibre GL JS 5.24.2, OpenFreeMap, Esri, and AWS Terrarium 3D terrain', () => {
    const html = buildFlyoverHtml({
      track: [
        [-7.87, 111.46],
        [-7.72, 111.33],
      ],
      mode: 'hybrid',
      pitch3d: true,
      accentColor: '#FF6600',
      initialSpeed: 1,
      baseDurationMs: 22000,
      autoPlay: true,
    });
    expect(html).toContain('maplibre-gl@5.24.2/dist/maplibre-gl.js');
    expect(html).toContain('https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png');
    expect(html).toContain('https://tiles.openfreemap.org/styles/liberty');
    expect(html).toContain('setTerrain');
    expect(html).toContain('[111.46,-7.87]');
  });
});
