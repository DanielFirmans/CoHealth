import { memo, useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import type { RouteDetail } from '../route';
import type { WorkoutAnalysis } from '../types';
import { BestEffortsCard } from './BestEffortsCard';
import { availableMetrics } from './chartMath';
import { ComparisonCard } from './ComparisonCard';
import { AnalysisContext, type AnalysisContextValue } from './context';
import { EffortCard, LoadCard } from './EffortLoadCards';
import { LapsCard } from './LapsCard';
import { MapSection } from './MapSection';
import { MetricChartCard } from './MetricChartCard';
import { Card, Txt } from './primitives';
import { createScrubStore } from './scrub';
import { SplitsCard } from './SplitsCard';
import { SummaryStrip, type ExtraStat } from './SummaryStrip';
import type { AnalysisT } from './text';
import type { AnalysisMapTheme, AnalysisPalette } from './theme';
import { WorkoutAnalysisChart } from './WorkoutAnalysisChart';
import { HrZonesCard, PaceZonesCard } from './ZonesCards';

export interface WorkoutAnalysisViewProps {
  analysis: WorkoutAnalysis;
  /** Memoize `palette` and `t`: a new identity re-renders every card. */
  palette: AnalysisPalette;
  t: AnalysisT;
  mapTheme: AnalysisMapTheme;
  /** True while a chart or map gesture owns the touch; lock the parent ScrollView's scrolling. */
  onScrubActive?: (active: boolean) => void;
  /** Cells for the summary grid that the analysis does not carry (the step count). */
  extraStats?: readonly ExtraStat[];
  /** The host shows the fat and carbohydrate burn itself: leave the fuel line out of the summary. */
  omitFuel?: boolean;
  /** The host shows the watch's training effect, recovery time and load itself: leave them out of the load card. */
  omitLoadExtras?: boolean;
  /** The route at the recording's resolution, for the map (phone only, `analyzeWorkoutWithDetail`); without it the map draws the analysis' own track. */
  route?: RouteDetail | null;
}

/**
 * Strava-style vertical stack of cards (12 px apart) strictly reflecting the workout's actual recorded data
 * and following the app's light/dark/glass theme. One shared scrub index ties every chart, map marker, and split row.
 */
function WorkoutAnalysisViewImpl({ analysis, palette, t, mapTheme, onScrubActive, extraStats, omitFuel = false, omitLoadExtras = false, route }: WorkoutAnalysisViewProps) {
  const [store] = useState(createScrubStore);
  const onActiveRef = useRef(onScrubActive);
  useLayoutEffect(() => {
    onActiveRef.current = onScrubActive;
  });
  const setScrubActive = useCallback((active: boolean) => onActiveRef.current?.(active), []);
  const value = useMemo<AnalysisContextValue>(() => ({ palette, t, store, setScrubActive }), [palette, t, store, setScrubActive]);

  const series = analysis.series;
  const hasSeries = series !== null && series.n >= 2;
  const hasTrack = hasSeries && series.track !== null && series.track.some((p) => p !== null);
  const metrics = useMemo(() => (series && hasSeries ? availableMetrics(series, analysis.sport.kind) : []), [series, hasSeries, analysis.sport.kind]);
  const hasMetric = (m: (typeof metrics)[number]) => metrics.includes(m);

  return (
    <AnalysisContext.Provider value={value}>
      <View style={styles.stack}>
        <SummaryStrip analysis={analysis} extra={extraStats} showFuel={!omitFuel} />
        {hasTrack ? <MapSection analysis={analysis} mapTheme={mapTheme} route={route} /> : null}
        <BestEffortsCard analysis={analysis} />
        <WorkoutAnalysisChart analysis={analysis} />
        <SplitsCard analysis={analysis} />
        {hasSeries ? (
          <>
            {hasMetric('pace') ? <MetricChartCard analysis={analysis} metric="pace" /> : null}
            {hasMetric('speed') ? <MetricChartCard analysis={analysis} metric="speed" /> : null}
            {hasMetric('gap') ? <MetricChartCard analysis={analysis} metric="gap" /> : null}
            <PaceZonesCard analysis={analysis} />
            {hasMetric('hr') ? <MetricChartCard analysis={analysis} metric="hr" /> : null}
            <HrZonesCard analysis={analysis} />
            {hasMetric('cad') ? <MetricChartCard analysis={analysis} metric="cad" /> : null}
            {hasMetric('alt') ? <MetricChartCard analysis={analysis} metric="alt" /> : null}
            {hasMetric('power') ? <MetricChartCard analysis={analysis} metric="power" /> : null}
            {hasMetric('stride') ? <MetricChartCard analysis={analysis} metric="stride" /> : null}
          </>
        ) : (
          <>
            <Card>
              <Txt size={13} muted>
                {t('empty.noSeries')}
              </Txt>
            </Card>
            <HrZonesCard analysis={analysis} />
            <PaceZonesCard analysis={analysis} />
          </>
        )}
        <EffortCard analysis={analysis} />
        <LoadCard analysis={analysis} showExtras={!omitLoadExtras} />
        <LapsCard analysis={analysis} />
        <ComparisonCard analysis={analysis} />
      </View>
    </AnalysisContext.Provider>
  );
}

export const WorkoutAnalysisView = memo(WorkoutAnalysisViewImpl);

const styles = StyleSheet.create({
  stack: { gap: 12 },
});
