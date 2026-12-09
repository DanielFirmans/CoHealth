import { memo } from 'react';
import { StyleSheet, View } from 'react-native';

import { Details } from '@/components/Details';
import { hrZoneName } from '@/features/hrzones/names';
import { fmtPercent } from '@/i18n';

import { formatDuration, formatPace, type PaceZoneKey, type WorkoutAnalysis } from '../types';
import { shares } from './chartMath';
import { useAnalysisContext } from './context';
import { Card, Note, Txt } from './primitives';
import type { AnalysisTextKey } from './text';

const ZONE_NAME: Record<PaceZoneKey, AnalysisTextKey> = {
  recovery: 'zone.recovery',
  endurance: 'zone.endurance',
  tempo: 'zone.tempo',
  threshold: 'zone.threshold',
  vo2: 'zone.vo2',
};

interface ZoneRowProps {
  n: number;
  name: string;
  range: string;
  sec: number;
  share: number;
  color: string;
  opacity: number;
}

/** Descending Strava-style horizontal zone bar: `Z5 | [bar] XX% | range + duration`. */
function ZoneRow({ n, name, range, sec, share, color, opacity }: ZoneRowProps) {
  const { t } = useAnalysisContext();
  const time = formatDuration(sec);
  const percent = Math.round(share * 100);
  const pctWidth = Math.max(0, Math.min(100, share * 100));
  return (
    <View
      style={styles.row}
      accessible
      accessibilityLabel={t('zones.a11yRow', { n, name, range, time, percent })}
    >
      <View style={styles.zoneCol}>
        <Txt size={13} bold>
          {`Z${n}`}
        </Txt>
      </View>
      <View style={styles.barWrap}>
        <View style={styles.barLine}>
          <View
            style={[
              styles.barPill,
              pctWidth > 0 ? { width: `${pctWidth * 0.78}%` } : { width: 8 },
              { backgroundColor: color, opacity },
            ]}
          />
          <Txt size={12} bold style={styles.pctText}>
            {fmtPercent(percent)}
          </Txt>
        </View>
      </View>
      <View style={styles.rightCol}>
        <Txt size={12} muted align="right" numberOfLines={1}>
          {range}
        </Txt>
        {sec > 0 ? (
          <Txt size={10} muted align="right">
            {time}
          </Txt>
        ) : null}
      </View>
    </View>
  );
}

function HrZonesCardImpl({ analysis }: { analysis: WorkoutAnalysis }) {
  const { palette, t } = useAnalysisContext();
  const zones = analysis.hrZones;
  if (!zones) return null;
  const fractions = shares(zones.sec);
  const total = zones.sec.length;
  const indices = Array.from({ length: total }, (_, idx) => total - 1 - idx);
  return (
    <Card title={t('section.hrZones')}>
      <Txt size={12} muted style={styles.lead}>
        {t(zones.source === 'age' ? 'zones.maxHrAge' : 'zones.maxHrSetting', { value: zones.maxHr })}
      </Txt>
      {indices.map((i) => (
        <ZoneRow
          key={i}
          n={i + 1}
          name={hrZoneName(zones.method ?? 'max', i + 1)}
          range={t('zones.hrRange', { from: zones.bounds[i]!, to: zones.bounds[i + 1]! })}
          sec={zones.sec[i] ?? 0}
          share={fractions[i] ?? 0}
          color={palette.hr}
          opacity={0.42 + ((i + 1) / Math.max(1, total)) * 0.58}
        />
      ))}
      {zones.belowSec > 0 ? (
        <Txt size={12} muted style={styles.below}>
          {t('zones.below', { time: formatDuration(zones.belowSec) })}
        </Txt>
      ) : null}
      <Details>{t('zones.hrNote')}</Details>
    </Card>
  );
}

function PaceZonesCardImpl({ analysis }: { analysis: WorkoutAnalysis }) {
  const { palette, t } = useAnalysisContext();
  const zones = analysis.paceZones;
  if (!zones) return null;
  const fractions = shares(zones.zones.map((z) => z.sec));
  const total = zones.zones.length;
  const indices = Array.from({ length: total }, (_, idx) => total - 1 - idx);
  return (
    <Card title={t('section.paceZones')}>
      <Txt size={12} muted style={styles.lead}>
        {t('zones.thresholdPace', { pace: formatPace(zones.thresholdSecKm) })}
      </Txt>
      {indices.map((i) => {
        const z = zones.zones[i]!;
        const range =
          z.fromSecKm === null
            ? t('zones.slowerThan', { pace: formatPace(z.toSecKm) })
            : z.toSecKm === null
              ? t('zones.fasterThan', { pace: formatPace(z.fromSecKm) })
              : t('zones.paceRange', { from: formatPace(z.fromSecKm), to: formatPace(z.toSecKm) });
        return (
          <ZoneRow
            key={z.key}
            n={i + 1}
            name={t(ZONE_NAME[z.key])}
            range={range}
            sec={z.sec}
            share={fractions[i] ?? 0}
            color={palette.pace}
            opacity={0.42 + ((i + 1) / Math.max(1, total)) * 0.58}
          />
        );
      })}
      <Note>{t('note.threshold')}</Note>
    </Card>
  );
}

export const HrZonesCard = memo(HrZonesCardImpl);
export const PaceZonesCard = memo(PaceZonesCardImpl);

const styles = StyleSheet.create({
  lead: { marginBottom: 12 },
  row: { flexDirection: 'row', alignItems: 'center', marginBottom: 12, gap: 8 },
  zoneCol: { width: 28 },
  barWrap: { flex: 1, minWidth: 0 },
  barLine: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  barPill: { height: 18, borderRadius: 5, minWidth: 8 },
  pctText: { flexShrink: 0 },
  rightCol: { minWidth: 84, alignItems: 'flex-end' },
  below: { marginBottom: 4 },
});
