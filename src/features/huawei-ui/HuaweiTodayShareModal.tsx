import { Ionicons } from '@expo/vector-icons';
import { Directory, File, Paths } from 'expo-file-system';
import { useRef, useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { appAlert } from '@/components/AppAlert';

import { PressableScale } from '@/components/PressableScale';
import { shareVideoFile } from '@/features/replay/shareVideo';
import { pickStickerPhoto, pickStickerVideo, type PickedVideo } from '@/features/stickers/photo';
import { captureToFile, saveCardImage, shareCardImage } from '@/features/stickers/share/shareImage';
import { formatCount, formatDistance } from '@/format';
import { useTheme } from '@/theme';

import ReplayEncoder from '../../../modules/replay-encoder';
import { CoHealthRingLogo, HwModal, HwPill, HwPrimaryButton, HwTripleRing } from './components';
import { formatHoursMins, HW, HW_RADIUS, HW_SPACE, useHwColors } from './tokens';

const ACCENT_SWATCHES = ['#F96928', '#3E9BFF', '#8B74FF', '#00C49A', '#FF3B6B', '#FFB800', '#FFFFFF'] as const;

type TodayTemplateId =
  | 'amoled'
  | 'bento'
  | 'poster'
  | 'minimalbar'
  | 'sticker_rings'
  | 'sticker_stack'
  | 'sticker_pills'
  | 'sticker_strip';

type BgMode = 'black' | 'transparent' | 'photo' | 'video';

type TodayStatKey = 'steps' | 'distance' | 'calories' | 'exercise' | 'stand' | 'heart' | 'sleep' | 'spo2' | 'weight';

const TEMPLATES: readonly { id: TodayTemplateId; label: string; kind: 'card' | 'sticker' }[] = [
  { id: 'amoled', label: 'AMOLED Card', kind: 'card' },
  { id: 'bento', label: 'Bento Pro', kind: 'card' },
  { id: 'poster', label: 'Story Poster', kind: 'card' },
  { id: 'minimalbar', label: 'Minimal HUD', kind: 'card' },
  { id: 'sticker_rings', label: 'Rings Sticker', kind: 'sticker' },
  { id: 'sticker_stack', label: 'Stack Sticker', kind: 'sticker' },
  { id: 'sticker_pills', label: 'Pills Sticker', kind: 'sticker' },
  { id: 'sticker_strip', label: 'Strip Sticker', kind: 'sticker' },
];

const STAT_OPTIONS: readonly { key: TodayStatKey; label: string }[] = [
  { key: 'steps', label: 'Steps' },
  { key: 'distance', label: 'Distance' },
  { key: 'calories', label: 'Move' },
  { key: 'exercise', label: 'Exercise' },
  { key: 'stand', label: 'Stand' },
  { key: 'heart', label: 'Heart' },
  { key: 'sleep', label: 'Sleep' },
  { key: 'spo2', label: 'SpO₂' },
  { key: 'weight', label: 'Weight' },
];

export interface TodayShareStats {
  dateLabel: string;
  steps: number;
  stepGoal: number;
  distanceM: number;
  calories: number;
  calGoal: number;
  exerciseMin: number;
  exerciseGoal: number;
  standHours?: number;
  standGoal?: number;
  heartBpm: number | null;
  sleepSec: number | null;
  spo2: number | null;
  weightKg: number | null;
}

/**
 * Rich Share Today studio:
 * - 8 templates (4 Cards/Media + 4 Transparent Stickers)
 * - Custom Background: AMOLED Black, Transparent PNG, Custom Photo, or Custom Video (with MP4 export)
 * - Custom Stat Toggles (choose exactly which daily stats appear) + Accent Color Swatches
 */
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
  const hw = useHwColors();
  const cardRef = useRef<View>(null);
  const overlayOnlyRef = useRef<View>(null);

  const [tpl, setTpl] = useState<TodayTemplateId>('amoled');
  const [bgMode, setBgMode] = useState<BgMode>('black');
  const [photoUri, setPhotoUri] = useState<string | null>(null);
  const [video, setVideo] = useState<PickedVideo | null>(null);
  const [accent, setAccent] = useState<string>(ACCENT_SWATCHES[0]);
  const [selectedStats, setSelectedStats] = useState<TodayStatKey[]>([
    'steps',
    'calories',
    'exercise',
    'stand',
    'heart',
    'sleep',
    'spo2',
    'weight',
  ]);
  const [busy, setBusy] = useState<'share' | 'save' | 'media' | 'video' | null>(null);

  const standHours = stats.standHours ?? 0;
  const standGoal = stats.standGoal ?? 12;

  const isStickerTemplate = tpl.startsWith('sticker_');
  const transparent = bgMode === 'transparent';

  const selectTemplate = (next: TodayTemplateId) => {
    setTpl(next);
    if (next.startsWith('sticker_') && bgMode === 'black') {
      setBgMode('transparent');
    } else if (!next.startsWith('sticker_') && bgMode === 'transparent') {
      setBgMode('black');
    }
  };

  const toggleStat = (key: TodayStatKey) => {
    setSelectedStats((prev) => {
      if (prev.includes(key)) {
        if (prev.length <= 1) return prev;
        return prev.filter((k) => k !== key);
      }
      return [...prev, key];
    });
  };

  const pickPhoto = async () => {
    setBusy('media');
    try {
      const picked = await pickStickerPhoto('library');
      if (picked) {
        setPhotoUri(picked.uri);
        setVideo(null);
        setBgMode('photo');
      }
    } catch (e) {
      appAlert('Photo error', e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  };

  const pickVideo = async () => {
    setBusy('media');
    try {
      const picked = await pickStickerVideo();
      if (picked) {
        setVideo(picked);
        setPhotoUri(null);
        setBgMode('video');
      }
    } catch (e) {
      appAlert('Video error', e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  };

  const doCapture = async (action: 'share' | 'save') => {
    if (bgMode === 'video' && video && overlayOnlyRef.current) {
      setBusy('video');
      try {
        const overlayPng = await captureToFile(overlayOnlyRef.current, { width: 720, height: 1280 });
        const dir = new Directory(Paths.cache, 'today-video');
        if (!dir.exists) dir.create({ intermediates: true, idempotent: true });
        const outFile = new File(dir, `cohealth-today-${Date.now()}.mp4`);
        const encoded = await ReplayEncoder.compositeVideoOverlay(
          video.uri,
          overlayPng,
          outFile.uri,
          720,
          1280,
          15,
          15_000,
        );
        await shareVideoFile(encoded.uri, `CoHealth · ${stats.dateLabel}`);
      } catch (e) {
        appAlert('Video export failed', e instanceof Error ? e.message : String(e));
      } finally {
        setBusy(null);
      }
      return;
    }

    if (!cardRef.current) return;
    setBusy(action);
    try {
      const dims = tpl === 'poster' || bgMode === 'photo' ? { width: 1080, height: 1920 } : { width: 1080, height: 1350 };
      const uri = await captureToFile(cardRef.current, dims);
      if (action === 'share') {
        await shareCardImage(uri, `CoHealth · ${stats.dateLabel}`);
      } else {
        await saveCardImage(uri, async () => {});
        appAlert('Saved', transparent ? 'Transparent sticker saved to gallery.' : 'Today card saved to gallery.');
      }
    } catch (e) {
      appAlert(action === 'share' ? 'Share failed' : 'Save failed', e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  };

  const statValues: Record<TodayStatKey, { label: string; value: string; icon: keyof typeof Ionicons.glyphMap; color: string }> = {
    steps: { label: 'Steps', value: formatCount(stats.steps), icon: 'footsteps', color: accent },
    distance: { label: 'Distance', value: formatDistance(stats.distanceM), icon: 'navigate', color: HW.accentSky },
    calories: { label: 'Move', value: `${formatCount(stats.calories)} kcal`, icon: 'flame', color: HW.accentPink },
    exercise: { label: 'Exercise', value: `${stats.exerciseMin} min`, icon: 'flash', color: HW.accentYellow },
    stand: { label: 'Stand', value: `${standHours}/${standGoal} h`, icon: 'body', color: HW.accentSky },
    heart: { label: 'Heart', value: stats.heartBpm !== null ? `${stats.heartBpm} bpm` : '--', icon: 'heart', color: HW.accentPink },
    sleep: { label: 'Sleep', value: stats.sleepSec !== null ? formatHoursMins(stats.sleepSec).label : '--', icon: 'moon', color: HW.secondary },
    spo2: { label: 'SpO₂', value: stats.spo2 !== null ? `${Math.round(stats.spo2)}%` : '--', icon: 'water', color: HW.accentSky },
    weight: { label: 'Weight', value: stats.weightKg !== null ? `${stats.weightKg.toFixed(1)} kg` : '--', icon: 'scale-outline', color: HW.tertiary },
  };

  const activeItems = selectedStats.map((k) => ({ key: k, ...statValues[k] }));
  const ringsSpec = [
    { progress: stats.calories / Math.max(1, stats.calGoal), color: HW.accentPink },
    { progress: stats.exerciseMin / Math.max(1, stats.exerciseGoal), color: HW.accentYellow },
    { progress: standHours / Math.max(1, standGoal), color: HW.accentSky },
  ];

  const hasMediaBg = (bgMode === 'photo' && photoUri) || (bgMode === 'video' && video);
  const cellBg = transparent || hasMediaBg ? styles.cellGlass : styles.cellSolid;

  const renderOverlayContent = () => {
    if (tpl === 'sticker_rings') {
      return (
        <View style={styles.stickerRingsWrap}>
          <View style={styles.brandHead}>
            <View style={styles.brandLeft}>
              <CoHealthRingLogo size={22} />
              <Text style={[styles.brandText, { fontFamily: fonts.bold }]}>CoHealth</Text>
            </View>
            <Text style={[styles.dateText, { fontFamily: fonts.medium }]}>{stats.dateLabel}</Text>
          </View>
          <View style={styles.centerBlock}>
            <HwTripleRing size={118} rings={ringsSpec} />
            {selectedStats.includes('steps') ? (
              <Text style={[styles.heroGiant, { fontFamily: fonts.numeral }]}>
                {formatCount(stats.steps)} <Text style={styles.heroUnit}>steps</Text>
              </Text>
            ) : null}
          </View>
          <View style={styles.inlineRow}>
            {activeItems
              .filter((x) => x.key !== 'steps')
              .slice(0, 4)
              .map((item) => (
                <View key={item.key} style={styles.inlineStat}>
                  <Text style={[styles.inlineVal, { fontFamily: fonts.numeral, color: accent }]}>{item.value}</Text>
                  <Text style={[styles.inlineLbl, { fontFamily: fonts.regular }]}>{item.label}</Text>
                </View>
              ))}
          </View>
        </View>
      );
    }

    if (tpl === 'sticker_stack') {
      return (
        <View style={styles.stackWrap}>
          {activeItems.slice(0, 5).map((item, idx) => (
            <View key={item.key} style={styles.stackRow}>
              <Text style={[styles.stackLbl, { fontFamily: fonts.medium }]}>{item.label.toUpperCase()}</Text>
              <Text
                style={[
                  idx === 0 ? styles.stackHero : styles.stackVal,
                  { fontFamily: fonts.numeral, color: idx === 0 ? accent : '#FFFFFF' },
                ]}>
                {item.value}
              </Text>
            </View>
          ))}
          <View style={[styles.brandLeft, { marginTop: 8 }]}>
            <CoHealthRingLogo size={20} />
            <Text style={[styles.brandText, { fontFamily: fonts.bold }]}>CoHealth</Text>
            <Text style={[styles.dateText, { fontFamily: fonts.regular }]}>· {stats.dateLabel}</Text>
          </View>
        </View>
      );
    }

    if (tpl === 'sticker_pills') {
      return (
        <View style={styles.pillsWrap}>
          <View style={styles.pillBrand}>
            <CoHealthRingLogo size={18} />
            <Text style={[styles.brandSmall, { fontFamily: fonts.bold }]}>CoHealth · {stats.dateLabel}</Text>
          </View>
          <View style={styles.pillGrid}>
            {activeItems.map((item) => (
              <View key={item.key} style={styles.statPill}>
                <Ionicons name={item.icon} size={14} color={item.color} />
                <Text style={[styles.pillVal, { fontFamily: fonts.numeral }]}>{item.value}</Text>
                <Text style={[styles.pillLbl, { fontFamily: fonts.regular }]}>{item.label}</Text>
              </View>
            ))}
          </View>
        </View>
      );
    }

    if (tpl === 'sticker_strip' || tpl === 'minimalbar') {
      return (
        <View style={[styles.hudWrap, tpl === 'minimalbar' && styles.hudBottomSpace]}>
          <View style={styles.hudGlassBar}>
            <View style={styles.brandHead}>
              <View style={styles.brandLeft}>
                <CoHealthRingLogo size={18} />
                <Text style={[styles.brandSmall, { fontFamily: fonts.bold }]}>CoHealth</Text>
              </View>
              <Text style={[styles.dateText, { fontFamily: fonts.regular }]}>{stats.dateLabel}</Text>
            </View>
            <View style={styles.inlineRow}>
              {activeItems.slice(0, 4).map((item) => (
                <View key={item.key} style={styles.inlineStat}>
                  <Text style={[styles.inlineVal, { fontFamily: fonts.numeral, color: accent }]}>{item.value}</Text>
                  <Text style={[styles.inlineLbl, { fontFamily: fonts.regular }]}>{item.label}</Text>
                </View>
              ))}
            </View>
          </View>
        </View>
      );
    }

    if (tpl === 'poster') {
      return (
        <View style={styles.posterWrap}>
          <View style={styles.brandHead}>
            <View style={styles.brandLeft}>
              <CoHealthRingLogo size={24} />
              <Text style={[styles.brandText, { fontFamily: fonts.bold }]}>CoHealth</Text>
            </View>
            <Text style={[styles.dateText, { fontFamily: fonts.medium }]}>{stats.dateLabel}</Text>
          </View>
          <View style={styles.posterHeroBlock}>
            <Text style={[styles.label, { fontFamily: fonts.bold, color: accent }]}>DAILY SUMMARY</Text>
            <Text style={[styles.posterHero, { fontFamily: fonts.numeral }]}>{formatCount(stats.steps)}</Text>
            <Text style={[styles.muted, { fontFamily: fonts.medium }]}>
              STEPS · {formatDistance(stats.distanceM)}
            </Text>
          </View>
          <View style={styles.grid}>
            {activeItems
              .filter((x) => x.key !== 'steps')
              .slice(0, 4)
              .map((item) => (
                <View key={item.key} style={[styles.cell, cellBg]}>
                  <View style={styles.cellHead}>
                    <Ionicons name={item.icon} size={13} color={item.color} />
                    <Text style={[styles.cellLabel, { fontFamily: fonts.regular }]}>{item.label}</Text>
                  </View>
                  <Text style={[styles.cellVal, { fontFamily: fonts.numeral, color: '#FFFFFF' }]}>{item.value}</Text>
                </View>
              ))}
          </View>
        </View>
      );
    }

    if (tpl === 'bento') {
      return (
        <View style={styles.bentoWrap}>
          <View style={styles.brandHead}>
            <View style={styles.brandLeft}>
              <CoHealthRingLogo size={22} />
              <Text style={[styles.brandText, { fontFamily: fonts.bold }]}>CoHealth</Text>
            </View>
            <Text style={[styles.dateText, { fontFamily: fonts.medium }]}>{stats.dateLabel}</Text>
          </View>
          <View style={styles.bentoTop}>
            <View style={[styles.bentoRingBox, cellBg]}>
              <HwTripleRing size={82} rings={ringsSpec} />
            </View>
            <View style={[styles.bentoHeroBox, cellBg]}>
              <Text style={[styles.label, { fontFamily: fonts.bold, color: accent }]}>STEPS</Text>
              <Text style={[styles.bigNum, { fontFamily: fonts.numeral }]}>{formatCount(stats.steps)}</Text>
              <Text style={[styles.muted, { fontFamily: fonts.regular }]}>{formatDistance(stats.distanceM)}</Text>
            </View>
          </View>
          <View style={styles.grid}>
            {activeItems
              .filter((x) => x.key !== 'steps' && x.key !== 'distance')
              .slice(0, 6)
              .map((item) => (
                <View key={item.key} style={[styles.cell, cellBg]}>
                  <View style={styles.cellHead}>
                    <Ionicons name={item.icon} size={13} color={item.color} />
                    <Text style={[styles.cellLabel, { fontFamily: fonts.regular }]}>{item.label}</Text>
                  </View>
                  <Text style={[styles.cellVal, { fontFamily: fonts.numeral, color: accent }]}>{item.value}</Text>
                </View>
              ))}
          </View>
        </View>
      );
    }

    // Default: 'amoled'
    return (
      <View style={styles.bentoWrap}>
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
              {formatDistance(stats.distanceM)} · {formatCount(stats.calories)} kcal · {standHours}h stand
            </Text>
          </View>
          <HwTripleRing size={92} rings={ringsSpec} />
        </View>
        <View style={styles.grid}>
          {activeItems
            .filter((x) => x.key !== 'steps')
            .slice(0, 6)
            .map((item) => (
              <View key={item.key} style={[styles.cell, cellBg]}>
                <Text style={[styles.cellLabel, { fontFamily: fonts.regular }]}>{item.label}</Text>
                <Text style={[styles.cellVal, { fontFamily: fonts.numeral, color: accent }]}>{item.value}</Text>
              </View>
            ))}
        </View>
      </View>
    );
  };

  return (
    <HwModal visible={visible} title="Share Today" onClose={onClose}>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.modalScroll}>
        {/* Template Picker (Cards + Stickers) */}
        <Text style={[styles.sectionLbl, { fontFamily: fonts.bold }]}>Templates (Cards & Stickers)</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.hRow}>
          {TEMPLATES.map((item) => (
            <HwPill
              key={item.id}
              label={item.kind === 'sticker' ? `✦ ${item.label}` : item.label}
              active={tpl === item.id}
              onPress={() => selectTemplate(item.id)}
            />
          ))}
        </ScrollView>

        {/* Background Mode: Black / Transparent / Photo / Video */}
        <Text style={[styles.sectionLbl, { fontFamily: fonts.bold }]}>Background</Text>
        <View style={styles.bgRow}>
          <HwPill label="Black" active={bgMode === 'black'} onPress={() => setBgMode('black')} />
          <HwPill label="Transparent" active={bgMode === 'transparent'} onPress={() => setBgMode('transparent')} />
          <HwPill label={photoUri ? 'Photo ✓' : 'Photo'} active={bgMode === 'photo'} onPress={() => void pickPhoto()} />
          <HwPill label={video ? 'Video ✓' : 'Video'} active={bgMode === 'video'} onPress={() => void pickVideo()} />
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

        {/* Live Preview Canvas: backdrop stays outside `cardRef` so Android never clips transparent children or captures the backdrop */}
        <View style={styles.previewFrame}>
          {transparent ? <View pointerEvents="none" style={styles.previewTransparentBackdrop} /> : null}
          <View
            ref={cardRef}
            collapsable={false}
            style={[
              styles.canvas,
              tpl === 'poster' || hasMediaBg ? styles.canvasTall : null,
              transparent ? styles.canvasTransparent : styles.canvasSolid,
            ]}>
            {bgMode === 'photo' && photoUri ? (
              <Image source={{ uri: photoUri }} style={StyleSheet.absoluteFill} resizeMode="cover" />
            ) : null}
            {bgMode === 'video' && video ? (
              <Image source={{ uri: video.poster.uri }} style={StyleSheet.absoluteFill} resizeMode="cover" />
            ) : null}
            {hasMediaBg ? <View style={styles.mediaScrim} /> : null}
            <View key={`${tpl}-${bgMode}`} ref={overlayOnlyRef} collapsable={false} style={styles.overlayWrap}>
              {renderOverlayContent()}
            </View>
          </View>
          {bgMode === 'video' && video ? (
            <View style={styles.videoTag}>
              <Ionicons name="videocam" size={12} color="#FFFFFF" />
              <Text style={[styles.videoTagText, { fontFamily: fonts.bold }]}>
                VIDEO · {Math.round(video.durationMs / 1000)}s
              </Text>
            </View>
          ) : null}
        </View>

        {/* Custom Stat Toggles */}
        <Text style={[styles.sectionLbl, { fontFamily: fonts.bold }]}>Display Stats (tap to toggle)</Text>
        <View style={styles.chipGrid}>
          {STAT_OPTIONS.map((opt) => {
            const on = selectedStats.includes(opt.key);
            return (
              <PressableScale
                key={opt.key}
                onPress={() => toggleStat(opt.key)}
                style={[styles.statToggle, { backgroundColor: on ? hw.primary : hw.surfaceHigh }]}>
                <Text
                  style={[
                    styles.statToggleText,
                    { color: on ? hw.onPrimary : hw.text, fontFamily: on ? fonts.bold : fonts.medium },
                  ]}>
                  {opt.label}
                </Text>
              </PressableScale>
            );
          })}
        </View>

        {/* Actions */}
        <View style={styles.actions}>
          {bgMode === 'video' && video ? (
            <View style={styles.actionBtn}>
              <HwPrimaryButton
                label={busy === 'video' ? 'Exporting MP4…' : 'Export & Share Video (MP4)'}
                icon="videocam-outline"
                loading={busy === 'video'}
                onPress={() => void doCapture('share')}
              />
            </View>
          ) : (
            <>
              <View style={styles.actionBtn}>
                <HwPrimaryButton
                  label={isStickerTemplate || transparent ? 'Save Sticker' : 'Save PNG'}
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
            </>
          )}
        </View>
      </ScrollView>
    </HwModal>
  );
}

const styles = StyleSheet.create({
  modalScroll: { gap: 12, paddingBottom: 8 },
  sectionLbl: { color: HW.textMuted, fontSize: 12, letterSpacing: 0.3 },
  hRow: { gap: 8, paddingVertical: 2 },
  bgRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  swatchRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  swatch: { width: 26, height: 26, borderRadius: 13 },
  previewFrame: { borderRadius: HW_RADIUS.card, position: 'relative' },
  previewTransparentBackdrop: {
    ...StyleSheet.absoluteFill,
    borderRadius: HW_RADIUS.card,
    backgroundColor: '#1B222C',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.22)',
  },
  canvas: { borderRadius: HW_RADIUS.card, minHeight: 240, position: 'relative', zIndex: 1 },
  canvasTall: { minHeight: 360 },
  canvasSolid: { backgroundColor: '#000000', borderWidth: 1, borderColor: HW.outlineVariant, overflow: 'hidden' },
  canvasTransparent: { backgroundColor: 'transparent' },
  posterHeroBlock: { justifyContent: 'center', gap: 6, paddingVertical: 20 },
  mediaScrim: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: 'rgba(0,0,0,0.34)' },
  overlayWrap: { padding: HW_SPACE.lg, justifyContent: 'space-between', minHeight: 240 },
  videoTag: {
    position: 'absolute',
    top: 10,
    right: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(0,0,0,0.72)',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 999,
  },
  videoTagText: { color: '#FFFFFF', fontSize: 10 },
  bentoWrap: { gap: HW_SPACE.md },
  bentoTop: { flexDirection: 'row', gap: HW_SPACE.sm },
  bentoRingBox: { width: 104, alignItems: 'center', justifyContent: 'center', borderRadius: HW_RADIUS.md, padding: 10 },
  bentoHeroBox: { flex: 1, justifyContent: 'center', borderRadius: HW_RADIUS.md, padding: 14, gap: 2 },
  brandHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: HW_SPACE.sm },
  brandLeft: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  brandText: { color: '#FFFFFF', fontSize: 15, lineHeight: 20 },
  brandSmall: { color: '#FFFFFF', fontSize: 12, lineHeight: 16 },
  dateText: { color: 'rgba(255,255,255,0.75)', fontSize: 11, lineHeight: 15, flexShrink: 1 },
  heroRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: HW_SPACE.md },
  heroLeft: { flex: 1, gap: 3 },
  label: { fontSize: 11, lineHeight: 14, letterSpacing: 1 },
  bigNum: { color: '#FFFFFF', fontSize: 34, lineHeight: 38, fontVariant: ['tabular-nums'] },
  posterHero: { color: '#FFFFFF', fontSize: 54, lineHeight: 58, fontVariant: ['tabular-nums'] },
  muted: { color: 'rgba(255,255,255,0.74)', fontSize: 11, lineHeight: 16 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: HW_SPACE.sm },
  cell: { width: '47%', flexGrow: 1, borderRadius: HW_RADIUS.md, padding: HW_SPACE.md, gap: 3 },
  cellHead: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  cellSolid: { backgroundColor: '#1A1A1E' },
  cellGlass: { backgroundColor: 'rgba(0,0,0,0.48)', borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(255,255,255,0.18)' },
  cellLabel: { color: 'rgba(255,255,255,0.72)', fontSize: 11, lineHeight: 14 },
  cellVal: { fontSize: 16, lineHeight: 21, fontVariant: ['tabular-nums'] },
  stickerRingsWrap: { gap: 14, alignItems: 'stretch' },
  centerBlock: { alignItems: 'center', gap: 8, paddingVertical: 6 },
  heroGiant: { color: '#FFFFFF', fontSize: 32, lineHeight: 36, fontVariant: ['tabular-nums'] },
  heroUnit: { fontSize: 14, color: 'rgba(255,255,255,0.75)' },
  inlineRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 8 },
  inlineStat: { flex: 1, alignItems: 'center', gap: 2 },
  inlineVal: { fontSize: 15, lineHeight: 19, fontVariant: ['tabular-nums'] },
  inlineLbl: { color: 'rgba(255,255,255,0.72)', fontSize: 10 },
  stackWrap: { gap: 10, paddingVertical: 6 },
  stackRow: { gap: 1 },
  stackLbl: { color: 'rgba(255,255,255,0.7)', fontSize: 10, letterSpacing: 1.2 },
  stackHero: { fontSize: 40, lineHeight: 44, fontVariant: ['tabular-nums'] },
  stackVal: { fontSize: 24, lineHeight: 28, fontVariant: ['tabular-nums'] },
  pillsWrap: { gap: 10, paddingVertical: 4 },
  pillBrand: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(0,0,0,0.56)',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
  },
  pillGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  statPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(0,0,0,0.58)',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255,255,255,0.2)',
    paddingHorizontal: 11,
    paddingVertical: 8,
    borderRadius: 999,
  },
  pillVal: { color: '#FFFFFF', fontSize: 13 },
  pillLbl: { color: 'rgba(255,255,255,0.68)', fontSize: 11 },
  hudWrap: { justifyContent: 'flex-end', minHeight: 160 },
  hudBottomSpace: { minHeight: 260 },
  hudGlassBar: {
    backgroundColor: 'rgba(12,12,16,0.78)',
    borderRadius: 18,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255,255,255,0.18)',
    padding: 14,
    gap: 10,
  },
  posterWrap: { justifyContent: 'space-between', minHeight: 320, gap: 16 },
  chipGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  statToggle: {
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: HW.surfaceHigh,
  },
  statToggleOn: { backgroundColor: HW.primary },
  statToggleText: { fontSize: 12 },
  actions: { flexDirection: 'row', gap: HW_SPACE.md, marginTop: 4 },
  actionBtn: { flex: 1 },
});
