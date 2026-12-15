import { Ionicons } from '@expo/vector-icons';
import { useRef, useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';

import { captureToFile, saveCardImage, shareCardImage } from '@/features/stickers/share/shareImage';
import { formatCount, formatDistance } from '@/format';
import { useTheme } from '@/theme';

import { CoHealthRingLogo, HwModal, HwPill, HwPrimaryButton, HwTripleRing } from './components';
import { formatHoursMins, HW, HW_RADIUS, HW_SPACE } from './tokens';

const ACCENT_SWATCHES = ['#F96928', '#3E9BFF', '#8B74FF', '#00C49A', '#FF3B6B', '#FFB800', '#FFFFFF'] as const;

export interface TodayShareStats {
  dateLabel: string;
  steps: number;
  stepGoal: number;
  distanceM: number;
  calories: number;
  calGoal: number;
  exerciseMin: number;
  exerciseGoal: number;
  heartBpm: number | null;
  sleepSec: number | null;
  spo2: number | null;
  weightKg: number | null;
}

/** Share Today's daily overview as either a solid AMOLED card or a transparent PNG sticker. */
export function HuaweiTodayShareModal({
  visible,
  stats,
  onClose,
}: {
  visible: boolean;
  stats: TodayShareStats;
  onClose: () => void;
}) {
  const { fonts } = useTheme();
  const cardRef = useRef<View>(null);
  const [transparent, setTransparent] = useState(false);
  const [accent, setAccent] = useState<string>(ACCENT_SWATCHES[0]);
  const [busy, setBusy] = useState<'share' | 'save' | null>(null);

  const doCapture = async (action: 'share' | 'save') => {
    if (!cardRef.current) return;
    setBusy(action);
    try {
      const uri = await captureToFile(cardRef.current, { width: 1080, height: 1350 });
      if (action === 'share') {
        await shareCardImage(uri, `CoHealth · ${stats.dateLabel}`);
      } else {
        await saveCardImage(uri, async () => {});
        Alert.alert('Saved', transparent ? 'Transparent sticker saved to gallery.' : 'Today card saved to gallery.');
      }
    } catch (e) {
      Alert.alert(action === 'share' ? 'Share failed' : 'Save failed', e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  };

  const statTiles = [
    { label: 'Heart', value: stats.heartBpm !== null ? `${stats.heartBpm} bpm` : '--' },
    { label: 'Sleep', value: stats.sleepSec !== null ? formatHoursMins(stats.sleepSec).label : '--' },
    { label: 'SpO₂', value: stats.spo2 !== null ? `${Math.round(stats.spo2)}%` : '--' },
    { label: 'Weight', value: stats.weightKg !== null ? `${stats.weightKg.toFixed(1)} kg` : '--' },
  ];

  return (
    <HwModal visible={visible} title="Share Today" onClose={onClose}>
      {/* Mode toggle: AMOLED Card vs Transparent Sticker */}
      <View style={styles.rowGap}>
        <HwPill label="AMOLED Card" active={!transparent} onPress={() => setTransparent(false)} />
        <HwPill label="Transparent Sticker" active={transparent} onPress={() => setTransparent(true)} />
      </View>

      {/* Accent color swatches */}
      <View style={styles.swatchRow}>
        {ACCENT_SWATCHES.map((hex) => {
          const active = accent === hex;
          return (
            <Pressable
              key={hex}
              accessibilityRole="button"
              accessibilityLabel={`Accent ${hex}`}
              onPress={() => setAccent(hex)}
              style={[
                styles.swatch,
                { backgroundColor: hex, borderColor: active ? '#FFFFFF' : 'rgba(255,255,255,0.2)', borderWidth: active ? 2.5 : 1 },
              ]}
            />
          );
        })}
      </View>

      {/* Preview backdrop (shows grid feel behind transparent sticker; NOT captured) */}
      <View style={[styles.previewFrame, transparent && styles.previewTransparentBackdrop]}>
        <View
          ref={cardRef}
          collapsable={false}
          style={[
            styles.canvas,
            transparent ? styles.canvasTransparent : styles.canvasSolid,
          ]}>
          <View style={styles.brandHead}>
            <View style={styles.brandLeft}>
              <CoHealthRingLogo size={24} />
              <Text style={[styles.brandText, { fontFamily: fonts.bold }]}>CoHealth</Text>
            </View>
            <Text numberOfLines={1} style={[styles.dateText, { fontFamily: fonts.medium }]}>
              {stats.dateLabel}
            </Text>
          </View>

          <View style={styles.heroRow}>
            <View style={styles.heroLeft}>
              <Text style={[styles.label, { fontFamily: fonts.medium, color: accent }]}>STEPS</Text>
              <Text style={[styles.bigNum, { fontFamily: fonts.numeral }]}>{formatCount(stats.steps)}</Text>
              <Text style={[styles.muted, { fontFamily: fonts.regular }]}>
                {formatDistance(stats.distanceM)} · {formatCount(stats.calories)} kcal · {stats.exerciseMin} min
              </Text>
            </View>
            <HwTripleRing
              size={92}
              rings={[
                { progress: stats.steps / Math.max(1, stats.stepGoal), color: accent },
                { progress: stats.calories / Math.max(1, stats.calGoal), color: HW.accentPink },
                { progress: stats.exerciseMin / Math.max(1, stats.exerciseGoal), color: HW.tertiary },
              ]}
            />
          </View>

          <View style={styles.grid}>
            {statTiles.map((item) => (
              <View
                key={item.label}
                style={[styles.cell, transparent ? styles.cellTransparent : styles.cellSolid]}>
                <Text style={[styles.cellLabel, { fontFamily: fonts.regular }]}>{item.label}</Text>
                <Text style={[styles.cellVal, { fontFamily: fonts.numeral, color: accent }]}>{item.value}</Text>
              </View>
            ))}
          </View>
        </View>
      </View>

      <View style={styles.actions}>
        <View style={styles.actionBtn}>
          <HwPrimaryButton
            label="Save PNG"
            icon="download-outline"
            secondary
            loading={busy === 'save'}
            onPress={() => void doCapture('save')}
          />
        </View>
        <View style={styles.actionBtn}>
          <HwPrimaryButton
            label="Share"
            icon="share-outline"
            loading={busy === 'share'}
            onPress={() => void doCapture('share')}
          />
        </View>
      </View>
    </HwModal>
  );
}

const styles = StyleSheet.create({
  rowGap: { flexDirection: 'row', gap: HW_SPACE.sm },
  swatchRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  swatch: { width: 26, height: 26, borderRadius: 13 },
  previewFrame: { borderRadius: HW_RADIUS.card, overflow: 'hidden' },
  previewTransparentBackdrop: {
    backgroundColor: '#1B222C',
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: 'rgba(255,255,255,0.22)',
  },
  canvas: { padding: HW_SPACE.xl, gap: HW_SPACE.lg, borderRadius: HW_RADIUS.card },
  canvasSolid: { backgroundColor: '#000000', borderWidth: 1, borderColor: HW.outlineVariant },
  canvasTransparent: { backgroundColor: 'transparent' },
  brandHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: HW_SPACE.sm },
  brandLeft: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  brandText: { color: '#FFFFFF', fontSize: 15, lineHeight: 20 },
  dateText: { color: 'rgba(255,255,255,0.72)', fontSize: 11, lineHeight: 15, flexShrink: 1 },
  heroRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: HW_SPACE.md },
  heroLeft: { flex: 1, gap: 3 },
  label: { fontSize: 11, lineHeight: 14, letterSpacing: 1 },
  bigNum: { color: '#FFFFFF', fontSize: 34, lineHeight: 38, fontVariant: ['tabular-nums'] },
  muted: { color: 'rgba(255,255,255,0.72)', fontSize: 11, lineHeight: 16 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: HW_SPACE.sm },
  cell: { width: '47%', flexGrow: 1, borderRadius: HW_RADIUS.md, padding: HW_SPACE.md, gap: 2 },
  cellSolid: { backgroundColor: '#1A1A1E' },
  cellTransparent: { backgroundColor: 'rgba(0,0,0,0.42)', borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(255,255,255,0.18)' },
  cellLabel: { color: 'rgba(255,255,255,0.7)', fontSize: 11, lineHeight: 14 },
  cellVal: { fontSize: 16, lineHeight: 21, fontVariant: ['tabular-nums'] },
  actions: { flexDirection: 'row', gap: HW_SPACE.md },
  actionBtn: { flex: 1 },
});
