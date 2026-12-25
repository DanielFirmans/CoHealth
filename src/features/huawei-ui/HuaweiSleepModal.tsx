import { Ionicons } from '@expo/vector-icons';
import { useSQLiteContext } from 'expo-sqlite';
import { useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { appAlert } from '@/components/AppAlert';

import { captureToFile, saveCardImage, shareCardImage } from '@/features/stickers/share/shareImage';
import type { Night } from '@/features/sleep/nights';
import { formatClock, formatDuration } from '@/format';
import { fmtDate } from '@/i18n';
import { useWatch } from '@/state/WatchProvider';
import { useTheme } from '@/theme';

import { CoHealthRingLogo, HwCard, HwModal, HwPrimaryButton } from './components';
import { buildManualSleepSpan, insertManualSleep } from './manualSleep';
import { formatHoursMins, HW, HW_RADIUS, HW_SPACE } from './tokens';

/** Modal to manually record sleep start/end into `sleep_segments`. */
export function HuaweiManualSleepModal({
  visible,
  onClose,
  onSaved,
}: {
  visible: boolean;
  onClose: () => void;
  onSaved: () => void;
}) {
  const db = useSQLiteContext();
  const { dataChanged } = useWatch();
  const { fonts } = useTheme();
  const [bedClock, setBedClock] = useState('23:00');
  const [wakeClock, setWakeClock] = useState('06:30');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const parseClockPair = (raw: string): { h: number; m: number } | null => {
    const m = /^(\d{1,2})[:.](\d{2})$/.exec(raw.trim());
    if (!m) return null;
    const h = Number(m[1]);
    const min = Number(m[2]);
    if (!Number.isInteger(h) || !Number.isInteger(min) || h < 0 || h > 23 || min < 0 || min > 59) return null;
    return { h, m: min };
  };

  const bedParsed = parseClockPair(bedClock);
  const wakeParsed = parseClockPair(wakeClock);
  const previewSpan =
    bedParsed && wakeParsed
      ? buildManualSleepSpan({
          wakeDate: new Date(),
          bedHour: bedParsed.h,
          bedMinute: bedParsed.m,
          wakeHour: wakeParsed.h,
          wakeMinute: wakeParsed.m,
        })
      : null;

  const save = async () => {
    if (!previewSpan) {
      setError('Enter valid HH:MM times (e.g. 23:00 and 06:30).');
      return;
    }
    setError(null);
    setSaving(true);
    try {
      await insertManualSleep(db, previewSpan.startSec, previewSpan.endSec);
      dataChanged();
      onSaved();
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setSaving(false);
    }
  };

  return (
    <HwModal visible={visible} title="Manually record sleep time" onClose={onClose}>
      <Text style={[styles.hint, { fontFamily: fonts.regular }]}>
        If you didn't wear your watch last night, log when you went to bed and woke up.
      </Text>

      <HwCard style={styles.previewCard}>
        <Text style={[styles.muted, { fontFamily: fonts.regular }]}>Sleep duration</Text>
        <Text style={[styles.durationNum, { fontFamily: fonts.numeral }]}>
          {previewSpan ? formatHoursMins(previewSpan.durationMin * 60).label : '--'}
        </Text>
      </HwCard>

      <View style={styles.inputs}>
        <View style={styles.inputCol}>
          <Text style={[styles.label, { fontFamily: fonts.medium }]}>Bed time (HH:MM)</Text>
          <TextInput
            value={bedClock}
            onChangeText={setBedClock}
            placeholder="23:00"
            placeholderTextColor={HW.textMuted}
            keyboardType="numbers-and-punctuation"
            style={[styles.input, { fontFamily: fonts.numeral }]}
          />
        </View>
        <View style={styles.inputCol}>
          <Text style={[styles.label, { fontFamily: fonts.medium }]}>Woke up (HH:MM)</Text>
          <TextInput
            value={wakeClock}
            onChangeText={setWakeClock}
            placeholder="06:30"
            placeholderTextColor={HW.textMuted}
            keyboardType="numbers-and-punctuation"
            style={[styles.input, { fontFamily: fonts.numeral }]}
          />
        </View>
      </View>

      {error ? <Text style={styles.err}>{error}</Text> : null}

      <HwPrimaryButton label="Save Sleep Record" icon="checkmark" onPress={() => void save()} loading={saving} />
    </HwModal>
  );
}

const SLEEP_ACCENTS = ['#8B74FF', '#3E9BFF', '#F96928', '#00C49A', '#FF3B6B', '#FFB800', '#FFFFFF'] as const;

/** Stitch-aligned Sleep Preview share card rendered from real SQLite `Night` data. */
export function HuaweiSleepPreviewModal({
  visible,
  night,
  onClose,
}: {
  visible: boolean;
  night: Night | null;
  onClose: () => void;
}) {
  const { fonts } = useTheme();
  const cardRef = useRef<View>(null);
  const [busy, setBusy] = useState<'share' | 'save' | null>(null);
  const [accent, setAccent] = useState<string>(SLEEP_ACCENTS[0]);

  if (!night) return null;

  const totalSec = night.end - night.start;
  const eff = totalSec > 0 ? Math.round((night.asleepSeconds / totalSec) * 100) : 100;
  const deep = night.seconds.deep;
  const light = night.seconds.light;
  const rem = night.seconds.rem;

  const doShare = async () => {
    if (!cardRef.current) return;
    setBusy('share');
    try {
      const uri = await captureToFile(cardRef.current, { width: 1080, height: 1350 });
      await shareCardImage(uri, `Sleep ${formatDuration(night.asleepSeconds)}`);
    } catch (e) {
      appAlert('Share failed', e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  };

  const doSave = async () => {
    if (!cardRef.current) return;
    setBusy('save');
    try {
      const uri = await captureToFile(cardRef.current, { width: 1080, height: 1350 });
      await saveCardImage(uri, async () => {});
      appAlert('Saved', 'Sleep card saved to gallery.');
    } catch (e) {
      appAlert('Save failed', e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  };

  return (
    <HwModal visible={visible} title="Sleep Preview" onClose={onClose}>
      <View style={styles.swatchRow}>
        {SLEEP_ACCENTS.map((hex) => {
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
      <View ref={cardRef} collapsable={false} style={styles.shareCanvas}>
        <View style={styles.shareHead}>
          <View style={styles.brandRow}>
            <CoHealthRingLogo size={22} />
            <Text style={[styles.shareBrand, { fontFamily: fonts.bold }]}>CoHealth · Sleep</Text>
          </View>
          <Text style={[styles.muted, { fontFamily: fonts.medium }]}>{fmtDate(night.end, 'short')}</Text>
        </View>

        <View style={styles.shareMain}>
          <Text style={[styles.muted, { fontFamily: fonts.regular }]}>Sleep duration</Text>
          <Text style={[styles.shareBig, { fontFamily: fonts.numeral, color: accent }]}>
            {formatHoursMins(night.asleepSeconds).label}
          </Text>
          <Text style={[styles.muted, { fontFamily: fonts.medium }]}>
            Bed time {formatClock(night.start)} · Woke up {formatClock(night.end)}
          </Text>
        </View>

        <View style={styles.shareGrid}>
          <View style={styles.shareCell}>
            <Text style={[styles.muted, { fontFamily: fonts.regular }]}>Score</Text>
            <Text style={[styles.shareCellVal, { fontFamily: fonts.numeral, color: accent }]}>
              {night.score ? `${night.score.score}` : '--'}
            </Text>
          </View>
          <View style={styles.shareCell}>
            <Text style={[styles.muted, { fontFamily: fonts.regular }]}>Efficiency</Text>
            <Text style={[styles.shareCellVal, { fontFamily: fonts.numeral }]}>{eff}%</Text>
          </View>
          <View style={styles.shareCell}>
            <Text style={[styles.muted, { fontFamily: fonts.regular }]}>Deep</Text>
            <Text style={[styles.shareCellVal, { fontFamily: fonts.numeral }]}>
              {deep > 0 ? formatDuration(deep) : '--'}
            </Text>
          </View>
          <View style={styles.shareCell}>
            <Text style={[styles.muted, { fontFamily: fonts.regular }]}>REM / Light</Text>
            <Text style={[styles.shareCellVal, { fontFamily: fonts.numeral }]}>
              {rem > 0 ? formatDuration(rem) : light > 0 ? formatDuration(light) : '--'}
            </Text>
          </View>
        </View>
      </View>

      <View style={styles.shareActions}>
        <View style={styles.actionBtn}>
          <HwPrimaryButton
            label="Save"
            icon="download-outline"
            secondary
            loading={busy === 'save'}
            onPress={() => void doSave()}
          />
        </View>
        <View style={styles.actionBtn}>
          <HwPrimaryButton
            label="Share"
            icon="share-outline"
            loading={busy === 'share'}
            onPress={() => void doShare()}
          />
        </View>
      </View>
    </HwModal>
  );
}

/** Inline Sleep controls rendered on the Sleep screen when `uiMode === 'huawei'`. */
export function HuaweiSleepExtras({ night }: { night: Night | null }) {
  const { isHuawei } = useTheme();
  const [manualOpen, setManualOpen] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);

  if (!isHuawei) return null;

  return (
    <View style={styles.extrasRow}>
      {night ? (
        <View style={styles.actionBtn}>
          <HwPrimaryButton
            label="Sleep preview"
            icon="share-outline"
            onPress={() => setPreviewOpen(true)}
          />
        </View>
      ) : null}
      <View style={styles.actionBtn}>
        <HwPrimaryButton
          label="Record sleep"
          icon="moon-outline"
          secondary
          onPress={() => setManualOpen(true)}
        />
      </View>
      <HuaweiManualSleepModal
        visible={manualOpen}
        onClose={() => setManualOpen(false)}
        onSaved={() => {}}
      />
      <HuaweiSleepPreviewModal
        visible={previewOpen}
        night={night}
        onClose={() => setPreviewOpen(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  hint: { color: HW.textMuted, fontSize: 13, lineHeight: 18 },
  previewCard: { alignItems: 'center', paddingVertical: HW_SPACE.md },
  muted: { color: HW.textMuted, fontSize: 12, lineHeight: 16 },
  durationNum: { color: HW.secondary, fontSize: 28, lineHeight: 34, fontVariant: ['tabular-nums'] },
  inputs: { flexDirection: 'row', gap: HW_SPACE.md },
  inputCol: { flex: 1, gap: 6 },
  label: { color: HW.text, fontSize: 13, lineHeight: 18 },
  input: {
    backgroundColor: HW.surfaceCard,
    color: HW.text,
    borderRadius: HW_RADIUS.md,
    borderWidth: 1,
    borderColor: HW.outlineVariant,
    paddingHorizontal: HW_SPACE.md,
    paddingVertical: 12,
    fontSize: 20,
    textAlign: 'center',
  },
  err: { color: HW.error, fontSize: 13, lineHeight: 18 },
  shareCanvas: {
    backgroundColor: '#121216',
    borderRadius: HW_RADIUS.card,
    borderWidth: 1,
    borderColor: HW.outlineVariant,
    padding: HW_SPACE.xl,
    gap: HW_SPACE.lg,
  },
  shareHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  shareBrand: { color: HW.text, fontSize: 14, lineHeight: 18 },
  shareMain: { gap: 4 },
  shareBig: { color: HW.text, fontSize: 36, lineHeight: 42, fontVariant: ['tabular-nums'] },
  shareGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: HW_SPACE.md },
  shareCell: {
    width: '47%',
    backgroundColor: HW.surfaceCard,
    borderRadius: HW_RADIUS.md,
    padding: HW_SPACE.md,
    gap: 2,
  },
  shareCellVal: { color: HW.text, fontSize: 16, lineHeight: 22, fontVariant: ['tabular-nums'] },
  shareActions: { flexDirection: 'row', gap: HW_SPACE.md },
  extrasRow: { flexDirection: 'row', gap: HW_SPACE.md },
  actionBtn: { flex: 1 },
  swatchRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  swatch: { width: 26, height: 26, borderRadius: 13 },
});
