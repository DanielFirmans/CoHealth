import { memo, useId, useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Defs, Line, LinearGradient, Path, Stop, Text as SvgText } from 'react-native-svg';

import { fmtDecimal } from '@/i18n';

import { isFootKind } from '../sport';
import { formatDuration, formatPace, type AnalysisSeries, type SportKind } from '../types';
import {
  chartGeometry,
  clamp,
  formatAxisTick,
  formatYTick,
  hrGradientStops,
  readoutAt,
  yPosition,
  type ChartGeometry,
  type ChartMetric,
} from './chartMath';
import { useAnalysisContext } from './context';
import { Txt } from './primitives';
import { useScrub } from './scrub';
import { hrZoneColors, type AnalysisPalette } from './theme';

export const PAD_X = 6;
const TOOLTIP_WIDTH = 112;

export function metricColor(palette: AnalysisPalette, metric: ChartMetric): string {
  switch (metric) {
    case 'pace':
    case 'speed':
      return palette.pace;
    case 'gap':
      return palette.gap ?? palette.pace;
    case 'hr':
      return palette.hr;
    case 'alt':
      return palette.elevation;
    case 'cad':
    case 'stride':
      return palette.cadence;
    case 'power':
      return palette.power;
    case 'hrv':
      return palette.hrv;
    case 'stress':
      return palette.stress;
  }
}

/** Picks dark or white text based on relative luminance of a hex fill (`#rrggbb`). */
function pillTextColor(hex: string): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return '#FFFFFF';
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;
  const lum = 0.299 * r + 0.587 * g + 0.114 * b;
  return lum > 0.62 ? '#111827' : '#FFFFFF';
}

interface PanelProps {
  series: AnalysisSeries;
  metric: ChartMetric;
  width: number;
  height: number;
  /** A thin strip: no ticks or labels. */
  compact?: boolean;
  /** Six bpm bounds; paints the heart-rate line by zone. */
  hrBounds?: readonly number[] | null;
  /** Text of an x tick (axis units); the default is elapsed time or distance. A whole-day chart labels the clock time. */
  xLabel?: (value: number) => string;
  /** Real values (one per sample, null where there is none) drawn as dots over the line. */
  markers?: readonly (number | null)[] | null;
  /** Overlay a subtle elevation silhouette behind the primary curve (Strava style). */
  elevationOverlay?: boolean;
  /** Horizontal dashed reference line (average value of the metric). */
  averageValue?: number | null;
  /** Enables Strava-style gridlines, richer area fill, unit footer, and floating scrub pill tooltip. */
  stravaStyle?: boolean;
  /** Short unit label shown at bottom-left of Y-axis when `stravaStyle` is on. */
  unitLabel?: string;
  /** Optional sport kind for formatting speed/cadence units inside floating tooltip. */
  kind?: SportKind;
}

interface CrosshairProps {
  series: AnalysisSeries;
  metric: ChartMetric;
  geo: ChartGeometry;
  width: number;
  height: number;
  color: string;
  dot: boolean;
  stravaStyle: boolean;
  kind?: SportKind;
}

function formatScrubPrimary(
  series: AnalysisSeries,
  index: number,
  metric: ChartMetric,
  kind: SportKind | undefined,
  t: ReturnType<typeof useAnalysisContext>['t'],
): string {
  const r = readoutAt(series, index);
  switch (metric) {
    case 'pace':
      return r.pace !== null ? `${formatPace(r.pace)} ${t('unit.perKm')}` : '--';
    case 'gap':
      return r.gap != null ? `${formatPace(r.gap)} ${t('unit.perKm')}` : '--';
    case 'speed':
      return r.speedKmh !== null ? `${fmtDecimal(r.speedKmh, 1)} ${t('unit.kmh')}` : '--';
    case 'hr':
      return r.hr !== null ? `${Math.round(r.hr)} ${t('unit.bpm')}` : '--';
    case 'alt':
      return r.alt !== null ? `${Math.round(r.alt)} ${t('unit.m')}` : '--';
    case 'cad':
      return r.cad !== null ? `${Math.round(r.cad)} ${t(kind === 'ride' ? 'unit.rpm' : 'unit.spm')}` : '--';
    case 'stride':
      return r.stride !== null ? `${fmtDecimal(r.stride, 2)} ${t('unit.m')}` : '--';
    case 'power':
      return r.power !== null ? `${Math.round(r.power)} ${t('unit.w')}` : '--';
    case 'hrv':
      return series.hrv?.[index] != null ? `${Math.round(series.hrv[index]!)} ms` : '--';
    case 'stress':
      return series.stress?.[index] != null ? String(Math.round(series.stress[index]!)) : '--';
  }
}

/** The only part of a chart that re-renders while scrubbing: a vertical line, dot, and optional floating pill. */
const Crosshair = memo(function Crosshair({ series, metric, geo, width, height, color, dot, stravaStyle, kind }: CrosshairProps) {
  const { store, palette, t } = useAnalysisContext();
  const index = useScrub(store);
  if (index === null || index >= geo.xs.length) return null;
  const x = geo.xs[index]!;
  const y = geo.ys[index];
  const r = stravaStyle ? readoutAt(series, index) : null;
  const pillText = stravaStyle ? pillTextColor(color) : '#FFFFFF';
  const pillLeft = clamp(x - TOOLTIP_WIDTH / 2, 4, Math.max(4, width - TOOLTIP_WIDTH - 4));
  const subLabel = r
    ? r.distM !== null
      ? `${fmtDecimal(r.distM / 1000, 2)} ${t('unit.km')}`
      : formatDuration(r.sec)
    : '';

  return (
    <>
      <Svg width={width} height={height} style={StyleSheet.absoluteFill} pointerEvents="none">
        <Line
          x1={x}
          x2={x}
          y1={geo.plot.top}
          y2={geo.plot.top + geo.plot.height}
          stroke={palette.text}
          strokeOpacity={stravaStyle ? 0.85 : 0.55}
          strokeWidth={stravaStyle ? 1.5 : 1}
        />
        {dot && y !== null && y !== undefined ? (
          <Circle cx={x} cy={y} r={4.5} fill={stravaStyle ? palette.surface : color} stroke={stravaStyle ? color : palette.surface} strokeWidth={2.5} />
        ) : null}
      </Svg>
      {stravaStyle ? (
        <View
          pointerEvents="none"
          style={[
            styles.tooltip,
            {
              left: pillLeft,
              width: TOOLTIP_WIDTH,
              backgroundColor: color,
              borderColor: palette.surface,
            },
          ]}
        >
          <Txt size={13} bold color={pillText} numberOfLines={1} fit>
            {formatScrubPrimary(series, index, metric, kind, t)}
          </Txt>
          <Txt size={10} color={pillText} numberOfLines={1} style={styles.tooltipSub}>
            {subLabel}
          </Txt>
        </View>
      ) : null}
    </>
  );
});

/** One metric over the shared axis. Static between re-layouts; the crosshair is a separate overlay. */
export const ChartPanel = memo(function ChartPanel({
  series,
  metric,
  width,
  height,
  compact = false,
  hrBounds,
  xLabel,
  markers,
  elevationOverlay = false,
  averageValue = null,
  stravaStyle = false,
  unitLabel,
  kind,
}: PanelProps) {
  const { palette } = useAnalysisContext();
  const gradientId = `hrz${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  const padTop = compact ? 4 : stravaStyle ? 34 : 12;
  const padBottom = compact ? 4 : 22;

  const geo = useMemo(
    () => chartGeometry(series, metric, { width, height, padX: PAD_X, padTop, padBottom, compact }),
    [series, metric, width, height, padTop, padBottom, compact],
  );
  const altGeo = useMemo(() => {
    if (!elevationOverlay || metric === 'alt' || !series.alt || !geo) return null;
    return chartGeometry(series, 'alt', { width, height, padX: PAD_X, padTop, padBottom, compact: true });
  }, [elevationOverlay, metric, series, geo, width, height, padTop, padBottom]);

  const color = metricColor(palette, metric);
  const stops = useMemo(
    () => (metric === 'hr' && hrBounds && geo && !stravaStyle ? hrGradientStops(hrBounds, hrZoneColors(palette, hrBounds.length - 1), geo.domain) : null),
    [metric, hrBounds, geo, palette, stravaStyle],
  );

  if (!geo) return null;
  const { plot } = geo;
  const bottom = plot.top + plot.height;
  const fontFamily = palette.fonts?.regular;
  const avgY =
    averageValue !== null && averageValue !== undefined && Number.isFinite(averageValue)
      ? yPosition(averageValue, geo.domain, plot.top, plot.height)
      : null;
  const areaOpacity = stravaStyle ? (metric === 'alt' ? (palette.isDark ? 0.55 : 0.42) : palette.isDark ? 0.54 : 0.34) : metric === 'alt' ? 0.35 : 0.16;

  return (
    <View style={{ width, height }}>
      <Svg width={width} height={height} style={StyleSheet.absoluteFill}>
        {stops ? (
          <Defs>
            <LinearGradient id={gradientId} gradientUnits="userSpaceOnUse" x1={0} y1={plot.top} x2={0} y2={bottom}>
              {stops.map((s, i) => (
                <Stop key={i} offset={s.offset} stopColor={s.color} />
              ))}
            </LinearGradient>
          </Defs>
        ) : null}
        {stravaStyle ? <Line x1={plot.left} x2={plot.left + plot.width} y1={plot.top} y2={plot.top} stroke={palette.grid} strokeWidth={1} /> : null}
        {stravaStyle
          ? geo.xTicks.map((tick) => (
              <Line key={`xg${tick.value}`} x1={tick.x} x2={tick.x} y1={plot.top} y2={bottom} stroke={palette.grid} strokeWidth={1} />
            ))
          : null}
        {geo.yTicks.map((tick) => (
          <Line key={`y${tick.value}`} x1={plot.left} x2={plot.left + plot.width} y1={tick.y} y2={tick.y} stroke={palette.grid} strokeWidth={1} />
        ))}
        <Line x1={plot.left} x2={plot.left + plot.width} y1={bottom} y2={bottom} stroke={palette.grid} strokeWidth={1} />
        {altGeo ? (
          <Path d={altGeo.area} fill={palette.elevationFill ?? palette.textMuted} fillOpacity={palette.elevationFill ? 1 : 0.16} />
        ) : null}
        <Path d={geo.area} fill={color} fillOpacity={areaOpacity} />
        <Path
          d={geo.line}
          fill="none"
          stroke={stops ? `url(#${gradientId})` : color}
          strokeWidth={compact ? 1.5 : stravaStyle ? 1.75 : 2}
          strokeLinejoin="round"
          strokeLinecap="round"
        />
        {avgY !== null ? (
          <Line
            x1={plot.left}
            x2={plot.left + plot.width}
            y1={avgY}
            y2={avgY}
            stroke={palette.text}
            strokeOpacity={0.65}
            strokeWidth={1.25}
            strokeDasharray="4 4"
          />
        ) : null}
        {markers
          ? markers.map((v, i) =>
              v === null || geo.xs[i] === undefined ? null : (
                <Circle key={`m${i}`} cx={geo.xs[i]} cy={yPosition(v, geo.domain, plot.top, plot.height)} r={2.5} fill={color} />
              ),
            )
          : null}
        {geo.yTicks.map((tick) => (
          <SvgText key={`yl${tick.value}`} x={plot.left + 3} y={tick.y - 3} fontSize={10} fill={palette.textMuted} fontFamily={fontFamily}>
            {formatYTick(metric, tick.value)}
          </SvgText>
        ))}
        {stravaStyle && unitLabel ? (
          <SvgText x={plot.left + 3} y={height - 6} fontSize={10} fill={palette.textMuted} fontFamily={fontFamily}>
            {unitLabel}
          </SvgText>
        ) : null}
        {geo.xTicks.map((tick) => (
          <SvgText
            key={`x${tick.value}`}
            x={Math.min(Math.max(tick.x, 34), width - 18)}
            y={height - 6}
            fontSize={10}
            fill={palette.textMuted}
            fontFamily={fontFamily}
            textAnchor="middle"
          >
            {xLabel ? xLabel(tick.value) : formatAxisTick(tick.value, geo.isDistance)}
          </SvgText>
        ))}
      </Svg>
      <Crosshair series={series} metric={metric} geo={geo} width={width} height={height} color={color} dot={!compact} stravaStyle={stravaStyle} kind={kind} />
    </View>
  );
});

interface ReadoutProps {
  series: AnalysisSeries;
  metric: ChartMetric;
  kind: SportKind;
}

interface ReadoutCell {
  key: ChartMetric | 'dist' | 'time';
  value: string;
  unit: string;
}

/** Values at the scrub index. Renders a hint while nothing is scrubbed. */
export const Readout = memo(function Readout({ series, metric, kind }: ReadoutProps) {
  const { store, palette, t } = useAnalysisContext();
  const index = useScrub(store);
  if (index === null) {
    return (
      <View style={styles.readoutIdle}>
        <Txt size={12} muted>
          {t('chart.hint')}
        </Txt>
      </View>
    );
  }
  const r = readoutAt(series, index);
  const cells: ReadoutCell[] = [];
  if (r.distM !== null) cells.push({ key: 'dist', value: fmtDecimal(r.distM / 1000, 2), unit: t('unit.km') });
  cells.push({ key: 'time', value: formatDuration(r.sec), unit: t('unit.time') });
  if (series.pace) {
    const speed = kind === 'ride';
    cells.push(
      speed
        ? { key: 'speed', value: r.speedKmh !== null ? fmtDecimal(r.speedKmh, 1) : '--', unit: t('unit.kmh') }
        : { key: 'pace', value: formatPace(r.pace), unit: t('unit.perKm') },
    );
  }
  if (series.hr) cells.push({ key: 'hr', value: r.hr !== null ? String(Math.round(r.hr)) : '--', unit: t('unit.bpm') });
  if (series.alt) cells.push({ key: 'alt', value: r.alt !== null ? String(Math.round(r.alt)) : '--', unit: t('unit.m') });
  if (series.cad) cells.push({ key: 'cad', value: r.cad !== null ? String(Math.round(r.cad)) : '--', unit: t(kind === 'ride' ? 'unit.rpm' : 'unit.spm') });
  if (isFootKind(kind) && (series.stride || (series.pace && series.cad))) {
    cells.push({ key: 'stride', value: r.stride !== null ? fmtDecimal(r.stride, 2) : '--', unit: t('unit.m') });
  }
  if (series.power) cells.push({ key: 'power', value: r.power !== null ? String(Math.round(r.power)) : '--', unit: t('unit.w') });
  return (
    <View
      style={styles.readoutRow}
      accessible
      accessibilityLiveRegion="polite"
      accessibilityLabel={cells.map((c) => `${c.value} ${c.unit}`).join(', ')}
    >
      {cells.map((cell) => (
        <View key={cell.key} style={styles.readoutCell}>
          <Txt size={14} bold fit numberOfLines={1} align="center" color={cell.key === metric ? metricColor(palette, metric) : undefined}>
            {cell.value}
          </Txt>
          <Txt size={10} muted numberOfLines={1} align="center">
            {cell.unit}
          </Txt>
        </View>
      ))}
    </View>
  );
});

const styles = StyleSheet.create({
  readoutRow: { flexDirection: 'row', alignItems: 'center', height: 46, gap: 2 },
  readoutCell: { flex: 1, minWidth: 0, alignItems: 'center' },
  readoutIdle: { height: 46, justifyContent: 'center' },
  tooltip: {
    position: 'absolute',
    top: 0,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderWidth: 1,
    alignItems: 'center',
  },
  tooltipSub: { opacity: 0.88 },
});
