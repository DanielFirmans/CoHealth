import { memo, useCallback, useMemo, useState } from 'react';
import { PanResponder, StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import Svg, { Line, Path, Rect, Text as SvgText } from 'react-native-svg';

import { fmtDecimal } from '@/i18n';

import { formatPace, type AnalysisSplit, type WorkoutAnalysis } from '../types';
import { chartGeometry, clamp, niceTicks, paceBarFractions, speedKmhFromPace, splitEndIndices, yPosition, type Domain } from './chartMath';
import { useAnalysisContext } from './context';
import { Card } from './primitives';

const CHART_HEIGHT = 176;
const PAD_LEFT = 40;
const PAD_RIGHT = 8;
const PAD_TOP = 12;
const PAD_BOTTOM = 16;
const MAX_BARS = 44;

interface BarItem {
  value: number;
  fraction: number;
  endIndex: number;
}

function binSplits(splits: readonly AnalysisSplit[], ends: readonly number[], speed: boolean): BarItem[] {
  const raw = splits.map((s, idx) => {
    const val = speed ? speedKmhFromPace(s.paceSecKm) : s.paceSecKm;
    return { val, endIndex: ends[idx] ?? idx };
  });
  const groupSize = raw.length > MAX_BARS ? Math.ceil(raw.length / MAX_BARS) : 1;
  const grouped: { val: number | null; endIndex: number }[] = [];
  for (let i = 0; i < raw.length; i += groupSize) {
    const slice = raw.slice(i, i + groupSize);
    const valid = slice.map((x) => x.val).filter((v): v is number => v !== null && v > 0);
    const avg = valid.length > 0 ? valid.reduce((a, b) => a + b, 0) / valid.length : null;
    grouped.push({ val: avg, endIndex: slice[slice.length - 1]!.endIndex });
  }
  const pacesForFrac = grouped.map((g) => (g.val === null ? null : speed ? 3600 / g.val : g.val));
  const fracs = paceBarFractions(pacesForFrac);
  return grouped.map((g, i) => ({
    value: g.val ?? 0,
    fraction: g.val !== null ? (fracs[i] ?? 0.3) : 0,
    endIndex: g.endIndex,
  }));
}

function WorkoutAnalysisChartImpl({ analysis }: { analysis: WorkoutAnalysis }) {
  const { palette, t, store } = useAnalysisContext();
  const { splits, series, sport, stats } = analysis;
  const speed = sport.kind === 'ride';
  const [width, setWidth] = useState(0);

  const onLayout = useCallback((e: LayoutChangeEvent) => {
    const w = Math.round(e.nativeEvent.layout.width);
    setWidth((prev) => (prev === w ? prev : w));
  }, []);

  const ends = useMemo(() => (series ? splitEndIndices(series, splits) : []), [series, splits]);
  const bars = useMemo(() => binSplits(splits, ends, speed), [splits, ends, speed]);
  const validValues = useMemo(() => bars.map((b) => b.value).filter((v) => v > 0), [bars]);

  const domain = useMemo<Domain | null>(() => {
    if (validValues.length === 0) return null;
    const min = Math.min(...validValues);
    const max = Math.max(...validValues);
    const span = Math.max(max - min, speed ? 4 : 20);
    const pad = span * 0.14;
    return {
      min: Math.max(0, min - pad),
      max: max + pad,
      invert: !speed,
    };
  }, [validValues, speed]);

  const plotWidth = Math.max(1, width - PAD_LEFT - PAD_RIGHT);
  const plotHeight = Math.max(1, CHART_HEIGHT - PAD_TOP - PAD_BOTTOM);

  const altGeo = useMemo(() => {
    if (!series?.alt || width <= 0) return null;
    return chartGeometry(series, 'alt', {
      width: width - PAD_LEFT + PAD_RIGHT,
      height: CHART_HEIGHT,
      padX: PAD_RIGHT,
      padTop: PAD_TOP,
      padBottom: PAD_BOTTOM,
      compact: true,
    });
  }, [series, width]);

  const selectAtX = useCallback(
    (x: number) => {
      if (bars.length === 0 || plotWidth <= 0) return;
      const ratio = clamp((x - PAD_LEFT) / plotWidth, 0, 0.9999);
      const barIdx = Math.floor(ratio * bars.length);
      const target = bars[barIdx];
      if (target && series) store.set(clamp(target.endIndex, 0, series.n - 1));
    },
    [bars, plotWidth, series, store],
  );

  const responder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onPanResponderGrant: (e) => selectAtX(e.nativeEvent.locationX),
      }),
    [selectAtX],
  );

  if (splits.length < 2 || validValues.length === 0 || !domain) return null;
  if (sport.kind !== 'run' && sport.kind !== 'walk' && sport.kind !== 'ride') return null;

  const yTicks = niceTicks(domain.min, domain.max, 4, speed ? undefined : [15, 30, 60, 120, 300]);
  const avgVal = speed ? (stats.avgSpeedMs !== null ? stats.avgSpeedMs * 3.6 : null) : stats.avgPaceSecKm;
  const avgY = avgVal !== null && Number.isFinite(avgVal) ? yPosition(avgVal, domain, PAD_TOP, plotHeight) : null;
  const bottom = PAD_TOP + plotHeight;
  const slotW = plotWidth / bars.length;
  const barW = Math.max(2, slotW * 0.66);
  const barGap = (slotW - barW) / 2;
  const fontFamily = palette.fonts?.regular;

  return (
    <Card title={t('section.workoutAnalysis')}>
      <View onLayout={onLayout} style={styles.wrap} {...responder.panHandlers}>
        {width > 0 ? (
          <Svg width={width} height={CHART_HEIGHT}>
            {yTicks.map((tick) => {
              const y = yPosition(tick, domain, PAD_TOP, plotHeight);
              return (
                <Line key={`g${tick}`} x1={PAD_LEFT} x2={PAD_LEFT + plotWidth} y1={y} y2={y} stroke={palette.grid} strokeWidth={1} />
              );
            })}
            <Line x1={PAD_LEFT} x2={PAD_LEFT + plotWidth} y1={bottom} y2={bottom} stroke={palette.grid} strokeWidth={1} />
            {altGeo ? (
              <Path
                d={altGeo.area}
                transform={`translate(${PAD_LEFT - PAD_RIGHT}, 0)`}
                fill={palette.elevationFill ?? palette.textMuted}
                fillOpacity={palette.elevationFill ? 1 : 0.16}
              />
            ) : null}
            {bars.map((bar, i) => {
              if (bar.value <= 0) return null;
              const topY = yPosition(bar.value, domain, PAD_TOP, plotHeight);
              const h = Math.max(4, bottom - topY);
              const x = PAD_LEFT + i * slotW + barGap;
              const opacity = 0.42 + bar.fraction * 0.56;
              return (
                <Rect
                  key={i}
                  x={x}
                  y={topY}
                  width={barW}
                  height={h}
                  rx={Math.min(3, barW / 2)}
                  fill={palette.pace}
                  fillOpacity={opacity}
                />
              );
            })}
            {avgY !== null ? (
              <Line
                x1={PAD_LEFT}
                x2={PAD_LEFT + plotWidth}
                y1={avgY}
                y2={avgY}
                stroke={palette.text}
                strokeOpacity={0.7}
                strokeWidth={1.25}
                strokeDasharray="4 4"
              />
            ) : null}
            {yTicks.map((tick) => {
              const y = yPosition(tick, domain, PAD_TOP, plotHeight);
              return (
                <SvgText
                  key={`t${tick}`}
                  x={PAD_LEFT - 6}
                  y={y + 3}
                  fontSize={10}
                  fill={palette.textMuted}
                  fontFamily={fontFamily}
                  textAnchor="end"
                >
                  {speed ? fmtDecimal(tick, 0) : formatPace(tick)}
                </SvgText>
              );
            })}
            <SvgText x={PAD_LEFT - 6} y={CHART_HEIGHT - 4} fontSize={9} fill={palette.textMuted} fontFamily={fontFamily} textAnchor="end">
              {t(speed ? 'unit.kmh' : 'unit.perKm')}
            </SvgText>
          </Svg>
        ) : (
          <View style={{ height: CHART_HEIGHT }} />
        )}
      </View>
    </Card>
  );
}

export const WorkoutAnalysisChart = memo(WorkoutAnalysisChartImpl);

const styles = StyleSheet.create({
  wrap: { width: '100%' },
});
