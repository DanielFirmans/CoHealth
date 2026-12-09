import { memo } from 'react';
import { StyleSheet, View } from 'react-native';

import { fmtDecimal, fmtInt } from '@/i18n';

import { isFootKind } from '../sport';
import { formatDuration, formatPace, type WorkoutAnalysis } from '../types';
import { distanceParts, kcalPerHour } from './chartMath';
import { useAnalysisContext } from './context';
import { Card, Divider, Txt } from './primitives';

interface Cell {
  key: string;
  label: string;
  value: string;
  unit?: string;
  sub?: string;
}

function StatCell({ cell, big }: { cell: Cell; big: boolean }) {
  return (
    <View
      style={big ? styles.heroCell : styles.gridCell}
      accessible
      accessibilityLabel={`${cell.label} ${cell.value} ${cell.unit ?? ''} ${cell.sub ?? ''}`.trim()}
    >
      <Txt size={11} muted numberOfLines={1}>
        {cell.label}
      </Txt>
      <View style={styles.valueRow}>
        <Txt size={big ? 21 : 17} bold numberOfLines={1} fit>
          {cell.value}
        </Txt>
        {cell.unit ? (
          <Txt size={big ? 12 : 11} muted style={styles.unit}>
            {cell.unit}
          </Txt>
        ) : null}
      </View>
      {cell.sub ? (
        <Txt size={11} muted numberOfLines={1}>
          {cell.sub}
        </Txt>
      ) : null}
    </View>
  );
}

/** A figure the host adds to the grid that the analysis itself does not carry (the step count). */
export interface ExtraStat {
  key: string;
  label: string;
  value: string;
  unit?: string;
}

interface SummaryStripProps {
  analysis: WorkoutAnalysis;
  /** Cells added to the grid, before the cadence. */
  extra?: readonly ExtraStat[];
  /** False leaves out the fat and carbohydrate line, for a screen that shows the burn in its own section. */
  showFuel?: boolean;
}

function SummaryStripImpl({ analysis, extra = [], showFuel = true }: SummaryStripProps) {
  const { t } = useAnalysisContext();
  const { stats, sport, distanceM, elapsedSec, movingSec, elevation, calories } = analysis;

  const primary: Cell[] = [];
  if (distanceM !== null && distanceM > 0) {
    const d = distanceParts(distanceM);
    primary.push({ key: 'distance', label: t('summary.distance'), value: d.value, unit: t(d.unit === 'km' ? 'unit.km' : 'unit.m') });
  }
  if (elevation) {
    primary.push({
      key: 'elevGain',
      label: t('summary.elevationGain'),
      value: fmtInt(elevation.gainM),
      unit: t('unit.m'),
    });
  }
  const paused = elapsedSec > movingSec;
  primary.push({
    key: 'time',
    label: paused ? t('summary.elapsedTime') : t('summary.time'),
    value: formatDuration(elapsedSec),
    sub: paused ? `${t('summary.movingTime')} ${formatDuration(movingSec)}` : undefined,
  });
  if ((sport.kind === 'run' || sport.kind === 'walk') && stats.avgPaceSecKm !== null) {
    primary.push({ key: 'pace', label: t('summary.avgPace'), value: formatPace(stats.avgPaceSecKm), unit: t('unit.perKm') });
  } else if (sport.kind === 'ride' && stats.avgSpeedMs !== null && stats.avgSpeedMs > 0) {
    primary.push({ key: 'speed', label: t('summary.avgSpeed'), value: fmtDecimal(stats.avgSpeedMs * 3.6, 1), unit: t('unit.kmh') });
  }
  if ((sport.kind === 'run' || sport.kind === 'walk') && stats.avgGapSecKm != null) {
    primary.push({ key: 'gap', label: t('summary.avgGap'), value: formatPace(stats.avgGapSecKm), unit: t('unit.perKm') });
  }
  if (calories) {
    const perHour = kcalPerHour(calories.kcal, elapsedSec);
    primary.push({
      key: 'calories',
      label: t('summary.calories'),
      value: fmtInt(calories.kcal),
      unit: t('unit.kcal'),
      sub: perHour !== null ? `${fmtInt(perHour)} ${t('unit.kcalPerHour')}` : undefined,
    });
  }

  const secondary: Cell[] = [];
  if (stats.avgHr !== null) {
    secondary.push({
      key: 'hr',
      label: t('summary.heartRate'),
      value: String(Math.round(stats.avgHr)),
      unit: t('unit.bpm'),
      sub: stats.maxHr !== null ? t('summary.maxHr', { value: Math.round(stats.maxHr) }) : undefined,
    });
  }
  for (const stat of extra) secondary.push(stat);
  if (stats.avgCad !== null) {
    secondary.push({
      key: 'cad',
      label: t('summary.cadence'),
      value: String(Math.round(stats.avgCad)),
      unit: t(sport.kind === 'ride' ? 'unit.rpm' : 'unit.spm'),
      sub: stats.maxCad !== null ? t('summary.maxCadence', { value: Math.round(stats.maxCad) }) : undefined,
    });
  }
  if (stats.avgStrideM !== null && isFootKind(sport.kind)) {
    secondary.push({ key: 'stride', label: t('summary.stride'), value: fmtDecimal(stats.avgStrideM, 2), unit: t('unit.m') });
  }
  if (stats.avgPower !== null) {
    secondary.push({
      key: 'power',
      label: t('summary.power'),
      value: fmtInt(stats.avgPower),
      unit: t('unit.w'),
      sub: stats.normalizedPower !== null ? t('summary.normalizedPower', { value: fmtInt(stats.normalizedPower) }) : undefined,
    });
  }

  const fuel: string[] = [];
  if (showFuel && calories?.fatG != null) fuel.push(t('summary.fat', { value: Math.round(calories.fatG) }));
  if (showFuel && calories?.carbG != null) fuel.push(t('summary.carbs', { value: Math.round(calories.carbG) }));

  return (
    <Card a11yLabel={t('summary.a11y')}>
      <View style={styles.grid}>
        {primary.map((cell) => (
          <StatCell key={cell.key} cell={cell} big />
        ))}
      </View>
      {secondary.length > 0 ? (
        <>
          <Divider />
          <View style={styles.grid}>
            {secondary.map((cell) => (
              <StatCell key={cell.key} cell={cell} big={false} />
            ))}
          </View>
        </>
      ) : null}
      {fuel.length > 0 ? (
        <Txt size={12} muted style={styles.fuel}>
          {t('summary.fuelValue', { label: t('summary.fuel'), parts: fuel.join(', ') })}
        </Txt>
      ) : null}
    </Card>
  );
}

export const SummaryStrip = memo(SummaryStripImpl);

const styles = StyleSheet.create({
  heroCell: { width: '50%', paddingRight: 8, minWidth: 0 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 14 },
  gridCell: { width: '50%', paddingRight: 8, minWidth: 0 },
  valueRow: { flexDirection: 'row', alignItems: 'baseline', gap: 4 },
  unit: { flexShrink: 0 },
  fuel: { marginTop: 12 },
});
