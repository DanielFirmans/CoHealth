import { memo, useCallback, useMemo, useState } from 'react';
import { Pressable, StyleSheet, View, type LayoutChangeEvent } from 'react-native';

import { fmtDecimal } from '@/i18n';

import { isFootKind } from '../sport';
import { stepLengthFromSpeed } from '../stride';
import { formatPace, type AnalysisSplit, type WorkoutAnalysis } from '../types';
import { fastestIndex, paceBarFractions, speedKmhFromPace, splitAtIndex, splitEndIndices, splitLabel } from './chartMath';
import { useAnalysisContext } from './context';
import { Card, MIN_HIT, Txt } from './primitives';
import { useScrubSelector } from './scrub';

const W_KM = 46;
const W_PACE = 44;
const W_GAP = 42;
const W_ELEV = 38;
const W_HR = 34;
const W_CAD = 36;
const W_STRIDE = 42;
/** Minimum room kept for the horizontal pace bar once fixed columns are placed. */
const MIN_BAR_ROOM = 36 + 16;
const ROW_PAD = 12;

interface Columns {
  gap: boolean;
  elev: boolean;
  hr: boolean;
  cad: boolean;
  stride: boolean;
}

interface RowProps {
  split: AnalysisSplit;
  index: number;
  fraction: number;
  fastest: boolean;
  active: boolean;
  speed: boolean;
  columns: Columns;
  tappable: boolean;
  onSelect: (index: number) => void;
}

const SplitRow = memo(function SplitRow({ split, index, fraction, fastest, active, speed, columns, tappable, onSelect }: RowProps) {
  const { palette, t } = useAnalysisContext();
  const kmh = speedKmhFromPace(split.paceSecKm);
  const valueText = speed ? (kmh !== null ? fmtDecimal(kmh, 1) : '--') : formatPace(split.paceSecKm);
  const gapText = columns.gap ? formatPace(split.gapSecKm ?? null) : null;
  const label = splitLabel(split);
  const stride = columns.stride ? stepLengthFromSpeed(split.paceSecKm !== null && split.paceSecKm > 0 ? 1000 / split.paceSecKm : null, split.cad) : null;
  const elev =
    split.gainM !== null || split.lossM !== null ? String(Math.round((split.gainM ?? 0) - (split.lossM ?? 0))) : '--';

  const body = (
    <>
      <View style={{ width: W_KM }}>
        <Txt size={13} bold={fastest} numberOfLines={1} fit>
          {label}
        </Txt>
      </View>
      <View style={{ width: W_PACE }}>
        <Txt size={13} bold={fastest} color={fastest ? palette.positive : undefined}>
          {valueText}
        </Txt>
      </View>
      {columns.gap ? (
        <View style={{ width: W_GAP }}>
          <Txt size={13} muted>
            {gapText}
          </Txt>
        </View>
      ) : null}
      <View style={styles.barCell}>
        <View style={[styles.barTrack, { backgroundColor: palette.surfaceAlt }]}>
          <View
            style={{
              width: `${Math.round(fraction * 100)}%`,
              height: 12,
              borderRadius: 6,
              backgroundColor: fastest ? palette.positive : palette.pace,
            }}
          />
        </View>
      </View>
      {columns.elev ? (
        <View style={{ width: W_ELEV }}>
          <Txt size={12} muted align="right" numberOfLines={1}>
            {elev}
          </Txt>
        </View>
      ) : null}
      {columns.hr ? (
        <View style={{ width: W_HR }}>
          <Txt size={12} align="right">
            {split.hr !== null ? Math.round(split.hr) : '--'}
          </Txt>
        </View>
      ) : null}
      {columns.cad ? (
        <View style={{ width: W_CAD }}>
          <Txt size={12} muted align="right">
            {split.cad !== null ? Math.round(split.cad) : '--'}
          </Txt>
        </View>
      ) : null}
      {columns.stride ? (
        <View style={{ width: W_STRIDE }}>
          <Txt size={12} muted align="right">
            {stride !== null ? fmtDecimal(stride, 2) : '--'}
          </Txt>
        </View>
      ) : null}
    </>
  );

  const style = [styles.row, active ? { backgroundColor: palette.surfaceAlt } : null];
  const a11yLabel = t(speed ? 'splits.a11yRowSpeed' : 'splits.a11yRowPace', { label, value: valueText });
  if (!tappable) {
    return (
      <View style={style} accessible accessibilityLabel={a11yLabel}>
        {body}
      </View>
    );
  }
  return (
    <Pressable
      onPress={() => onSelect(index)}
      accessibilityRole="button"
      accessibilityLabel={a11yLabel}
      accessibilityHint={t('splits.a11yHint')}
      accessibilityState={{ selected: active }}
      style={style}
    >
      {body}
    </Pressable>
  );
});

function SplitsCardImpl({ analysis }: { analysis: WorkoutAnalysis }) {
  const { palette, t, store } = useAnalysisContext();
  const { splits, series, sport } = analysis;
  const speed = sport.kind === 'ride';

  const ends = useMemo(() => (series ? splitEndIndices(series, splits) : []), [series, splits]);
  const fractions = useMemo(() => paceBarFractions(splits.map((s) => s.paceSecKm)), [splits]);
  const fastest = useMemo(() => fastestIndex(splits.map((s) => s.paceSecKm)), [splits]);
  const [width, setWidth] = useState(0);
  const onLayout = useCallback((e: LayoutChangeEvent) => {
    const w = Math.round(e.nativeEvent.layout.width);
    setWidth((prev) => (prev === w ? prev : w));
  }, []);

  const columns = useMemo<Columns>(() => {
    const gap = isFootKind(sport.kind) && splits.some((s) => s.gapSecKm !== null && s.gapSecKm !== undefined);
    const elev = splits.some((s) => s.gainM !== null || s.lossM !== null);
    const hr = splits.some((s) => s.hr !== null);
    const baseFixed = W_KM + W_PACE + (gap ? W_GAP : 0) + (elev ? W_ELEV : 0) + (hr ? W_HR : 0) + ROW_PAD;
    const wantsCad = splits.some((s) => s.cad !== null) && !gap;
    const cad = wantsCad && width > 0 && width - (baseFixed + W_CAD) >= MIN_BAR_ROOM;
    const wantsStride = isFootKind(sport.kind) && !gap && splits.some((s) => s.paceSecKm !== null && s.cad !== null);
    const stride = wantsStride && width > 0 && width - (baseFixed + (cad ? W_CAD : 0) + W_STRIDE) >= MIN_BAR_ROOM;
    return { gap, elev, hr, cad, stride };
  }, [splits, sport.kind, width]);

  const select = useCallback((i: number) => ends[i] !== undefined && store.set(ends[i]!), [ends, store]);
  const activeSplit = useScrubSelector(
    store,
    useCallback((index: number | null) => splitAtIndex(ends, index), [ends]),
  );

  if (splits.length === 0) return null;
  const tappable = ends.length === splits.length;
  return (
    <Card title={t('section.splits')}>
      <View style={styles.headRow} onLayout={onLayout}>
        <View style={{ width: W_KM }}>
          <Txt size={11} muted>
            {t('splits.km')}
          </Txt>
        </View>
        <View style={{ width: W_PACE }}>
          <Txt size={11} muted>
            {t(speed ? 'splits.speed' : 'splits.pace')}
          </Txt>
        </View>
        {columns.gap ? (
          <View style={{ width: W_GAP }}>
            <Txt size={11} muted>
              {t('splits.gap')}
            </Txt>
          </View>
        ) : null}
        <View style={styles.barCell} />
        {columns.elev ? (
          <View style={{ width: W_ELEV }}>
            <Txt size={11} muted align="right">
              {t('splits.elev')}
            </Txt>
          </View>
        ) : null}
        {columns.hr ? (
          <View style={{ width: W_HR }}>
            <Txt size={11} muted align="right">
              {t('splits.hr')}
            </Txt>
          </View>
        ) : null}
        {columns.cad ? (
          <View style={{ width: W_CAD }}>
            <Txt size={11} muted align="right">
              {t('splits.cad')}
            </Txt>
          </View>
        ) : null}
        {columns.stride ? (
          <View style={{ width: W_STRIDE }}>
            <Txt size={11} muted align="right">
              {t('splits.stride')}
            </Txt>
          </View>
        ) : null}
      </View>
      <View style={[styles.rule, { backgroundColor: palette.border }]} />
      {splits.map((split, i) => (
        <SplitRow
          key={split.n}
          split={split}
          index={i}
          fraction={fractions[i] ?? 0}
          fastest={i === fastest}
          active={i === activeSplit}
          speed={speed}
          columns={columns}
          tappable={tappable}
          onSelect={select}
        />
      ))}
    </Card>
  );
}

export const SplitsCard = memo(SplitsCardImpl);

const styles = StyleSheet.create({
  headRow: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 6, paddingBottom: 6 },
  rule: { height: StyleSheet.hairlineWidth, marginBottom: 2 },
  row: { flexDirection: 'row', alignItems: 'center', minHeight: MIN_HIT - 4, paddingHorizontal: 6, borderRadius: 8 },
  barCell: { flex: 1, minWidth: 28, paddingHorizontal: 6 },
  barTrack: { height: 12, borderRadius: 6, overflow: 'hidden' },
});
