import { memo, useCallback, useMemo, useState } from 'react';
import { StyleSheet, View, type LayoutChangeEvent } from 'react-native';

import { fmtDecimal, fmtInt } from '@/i18n';

import { formatDuration, formatPace, type AnalysisSeries, type WorkoutAnalysis } from '../types';
import { type WorkoutMetric } from './chartMath';
import { ChartPanel } from './ChartPanel';
import { CHART_HEIGHT, ClearButton, useScrubGesture } from './ChartsCard';
import { useAnalysisContext } from './context';
import { METRIC_LABEL } from './MetricTabs';
import { Card, Txt } from './primitives';

interface StatRowItem {
  label: string;
  value: string;
}

const EMPTY_SERIES: AnalysisSeries = { stepSec: 1, n: 0, dist: null, hr: null, pace: null, alt: null, cad: null, power: null, track: null };

function unitOf(metric: WorkoutMetric, analysis: WorkoutAnalysis, t: ReturnType<typeof useAnalysisContext>['t']): string {
  switch (metric) {
    case 'pace':
    case 'gap':
      return t('unit.perKm');
    case 'speed':
      return t('unit.kmh');
    case 'hr':
      return t('unit.bpm');
    case 'alt':
      return t('unit.m');
    case 'cad':
      return t(analysis.sport.kind === 'ride' ? 'unit.rpm' : 'unit.spm');
    case 'stride':
      return t('unit.m');
    case 'power':
      return t('unit.w');
  }
}

function averageOf(metric: WorkoutMetric, analysis: WorkoutAnalysis): number | null {
  const { stats } = analysis;
  switch (metric) {
    case 'pace':
      return stats.avgPaceSecKm;
    case 'gap':
      return stats.avgGapSecKm ?? null;
    case 'speed':
      return stats.avgSpeedMs !== null ? stats.avgSpeedMs * 3.6 : null;
    case 'hr':
      return stats.avgHr;
    case 'cad':
      return stats.avgCad;
    case 'stride':
      return stats.avgStrideM;
    case 'power':
      return stats.avgPower;
    case 'alt':
      return null;
  }
}

function statRowsOf(metric: WorkoutMetric, analysis: WorkoutAnalysis, t: ReturnType<typeof useAnalysisContext>['t']): StatRowItem[] {
  const { stats, movingSec, elapsedSec, splits, elevation, sport } = analysis;
  const rows: StatRowItem[] = [];
  switch (metric) {
    case 'pace': {
      if (stats.avgPaceSecKm !== null) {
        rows.push({ label: t('summary.avgPace'), value: `${formatPace(stats.avgPaceSecKm)} ${t('unit.perKm')}` });
      }
      rows.push({ label: t('summary.movingTime'), value: formatDuration(movingSec) });
      rows.push({ label: t('summary.elapsedTime'), value: formatDuration(elapsedSec) });
      const splitPaces = splits.map((s) => s.paceSecKm).filter((p): p is number => p !== null && p > 0);
      const fastest = splitPaces.length > 0 ? Math.min(...splitPaces) : stats.bestPaceSecKm;
      if (fastest !== null) {
        rows.push({ label: t('summary.fastestSplit'), value: `${formatPace(fastest)} ${t('unit.perKm')}` });
      }
      break;
    }
    case 'gap': {
      if (stats.avgGapSecKm != null) {
        rows.push({ label: t('summary.avgGap'), value: `${formatPace(stats.avgGapSecKm)} ${t('unit.perKm')}` });
      }
      break;
    }
    case 'speed': {
      if (stats.avgSpeedMs !== null) {
        rows.push({ label: t('summary.avgSpeed'), value: `${fmtDecimal(stats.avgSpeedMs * 3.6, 1)} ${t('unit.kmh')}` });
      }
      rows.push({ label: t('summary.movingTime'), value: formatDuration(movingSec) });
      rows.push({ label: t('summary.elapsedTime'), value: formatDuration(elapsedSec) });
      break;
    }
    case 'hr': {
      if (stats.avgHr !== null) {
        rows.push({ label: t('summary.avgHr'), value: `${Math.round(stats.avgHr)} ${t('unit.bpm')}` });
      }
      if (stats.maxHr !== null) {
        rows.push({ label: t('summary.maxHrLabel'), value: `${Math.round(stats.maxHr)} ${t('unit.bpm')}` });
      }
      break;
    }
    case 'cad': {
      const unit = t(sport.kind === 'ride' ? 'unit.rpm' : 'unit.spm');
      if (stats.avgCad !== null) {
        rows.push({ label: t('summary.avgCadence'), value: `${Math.round(stats.avgCad)} ${unit}` });
      }
      if (stats.maxCad !== null) {
        rows.push({ label: t('summary.maxCadenceLabel'), value: `${Math.round(stats.maxCad)} ${unit}` });
      }
      break;
    }
    case 'alt': {
      if (elevation) {
        rows.push({ label: t('summary.elevationGain'), value: `${fmtInt(elevation.gainM)} ${t('unit.m')}` });
        rows.push({ label: t('summary.maxElevation'), value: `${fmtInt(elevation.maxM)} ${t('unit.m')}` });
        if (elevation.lossM > 0) {
          rows.push({ label: t('summary.elevationLoss'), value: `${fmtInt(elevation.lossM)} ${t('unit.m')}` });
        }
      }
      break;
    }
    case 'power': {
      if (stats.avgPower !== null) rows.push({ label: t('summary.power'), value: `${fmtInt(stats.avgPower)} ${t('unit.w')}` });
      if (stats.maxPower !== null) rows.push({ label: t('summary.maxPowerLabel'), value: `${fmtInt(stats.maxPower)} ${t('unit.w')}` });
      if (stats.normalizedPower !== null) rows.push({ label: 'NP', value: `${fmtInt(stats.normalizedPower)} ${t('unit.w')}` });
      break;
    }
    case 'stride': {
      if (stats.avgStrideM !== null) {
        rows.push({ label: t('summary.stride'), value: `${fmtDecimal(stats.avgStrideM, 2)} ${t('unit.m')}` });
      }
      break;
    }
  }
  return rows;
}

function MetricChartCardImpl({ analysis, metric }: { analysis: WorkoutAnalysis; metric: WorkoutMetric }) {
  const { palette, t, store, setScrubActive } = useAnalysisContext();
  const series = analysis.series;
  const [width, setWidth] = useState(0);
  const onLayout = useCallback((e: LayoutChangeEvent) => {
    const w = Math.round(e.nativeEvent.layout.width);
    setWidth((prev) => (prev === w ? prev : w));
  }, []);

  const handlers = useScrubGesture(store, setScrubActive, { series: series ?? EMPTY_SERIES, width });
  const statsRows = useMemo(() => statRowsOf(metric, analysis, t), [metric, analysis, t]);
  const avgVal = useMemo(() => averageOf(metric, analysis), [metric, analysis]);
  const unitLabel = useMemo(() => unitOf(metric, analysis, t), [metric, analysis, t]);

  if (!series) return null;

  return (
    <Card>
      <View style={styles.headerRow}>
        <Txt size={15} bold style={styles.title}>
          {t(METRIC_LABEL[metric])}
        </Txt>
        <ClearButton />
      </View>
      <View
        onLayout={onLayout}
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel={t('chart.a11y', { metric: t(METRIC_LABEL[metric]) })}
        {...handlers}
      >
        {width > 0 ? (
          <View pointerEvents="none" style={{ height: CHART_HEIGHT + 16 }}>
            <ChartPanel
              series={series}
              metric={metric}
              width={width}
              height={CHART_HEIGHT + 16}
              hrBounds={analysis.hrZones?.bounds ?? null}
              elevationOverlay={metric !== 'alt'}
              averageValue={avgVal}
              stravaStyle
              unitLabel={unitLabel}
              kind={analysis.sport.kind}
            />
          </View>
        ) : (
          <View style={{ height: CHART_HEIGHT + 16 }} />
        )}
      </View>
      {statsRows.length > 0 ? (
        <View style={styles.statsList}>
          {statsRows.map((row, idx) => (
            <View
              key={row.label}
              style={[
                styles.statRow,
                idx > 0 ? { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: palette.border } : null,
              ]}
            >
              <Txt size={13} muted>
                {row.label}
              </Txt>
              <Txt size={14} bold>
                {row.value}
              </Txt>
            </View>
          ))}
        </View>
      ) : null}
    </Card>
  );
}

export const MetricChartCard = memo(MetricChartCardImpl);

const styles = StyleSheet.create({
  headerRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 6, minHeight: 28 },
  title: { flex: 1 },
  statsList: { marginTop: 10 },
  statRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 10, gap: 12 },
});
