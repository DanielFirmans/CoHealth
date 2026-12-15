import { Ionicons } from '@expo/vector-icons';
import { useCallback, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { Details } from '@/components/Details';
import { Field } from '@/components/Input';
import { Section } from '@/components/Screen';
import { Segmented } from '@/components/Segmented';
import { LoadingState, Notice } from '@/components/States';
import { SwitchRow } from '@/components/SwitchRow';
import { HW, HW_RADIUS } from '@/features/huawei-ui/tokens';
import { useNativeRefresh } from '@/features/settings/useNativeRefresh';
import { errorMessage } from '@/format';
import { fmtDay } from '@/i18n';
import { spacing, useTheme } from '@/theme';
import { HuaweiWear, type CycleOverview, type CycleSwitches } from '@/wear';

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;

/** `YYYY-MM-DD` plus `offset` days, computed on the calendar date so daylight saving never shifts it. */
function shiftDay(day: string, offset: number): string {
  const [y, m, d] = day.split('-').map(Number);
  const shifted = new Date(Date.UTC(y, m - 1, d + offset));
  return shifted.toISOString().slice(0, 10);
}

/** Whole days from `a` to `b` (both `YYYY-MM-DD`). */
function daysBetween(a: string, b: string): number {
  const [ay, am, ad] = a.split('-').map(Number);
  const [by, bm, bd] = b.split('-').map(Number);
  return Math.round((Date.UTC(by, bm - 1, bd) - Date.UTC(ay, am - 1, ad)) / 86_400_000);
}

function formatDay(day: string): string {
  return fmtDay(day, 'short');
}

function isoDate(y: number, m: number, d: number): string {
  return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

const SWITCH_ROWS = ['periodStart', 'periodEnd', 'fertileStart', 'fertileEnd', 'easyPregnancy'] as const satisfies readonly (keyof CycleSwitches)[];

/**
 * Stitch-aligned `Cycle Calendar` (`node_13494891740844977772`):
 * - Month navigator (`MM/YY`), `Period Day X` & `Cycle XX days total` header
 * - Interactive `Sun–Sat` monthly calendar grid with Period / Predicted / Fertile / Ovulation markers & legend
 * - Tap any date to log Period started/ended, Flow (3 drops), Cramps (3 bolts), plus watch sync switches.
 */
export function CycleScreen() {
  const { t } = useTranslation(['today', 'common']);
  const { fonts } = useTheme();
  const [cycle, setCycle] = useState<CycleOverview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [selectedDay, setSelectedDay] = useState<string | null>(null);
  const [viewMonth, setViewMonth] = useState<{ y: number; m: number }>(() => {
    const now = new Date();
    return { y: now.getFullYear(), m: now.getMonth() + 1 };
  });
  const [pastStart, setPastStart] = useState('');
  const [pastEnd, setPastEnd] = useState('');

  const load = useCallback(async () => {
    try {
      const data = await HuaweiWear.getCycle();
      setCycle(data);
      setSelectedDay((prev) => prev ?? data.today);
    } catch (e) {
      setError(errorMessage(e));
    }
  }, []);
  useNativeRefresh(() => void load());

  const run = async (action: () => Promise<void>) => {
    setError(null);
    setBusy(true);
    try {
      await action();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
      await load();
    }
  };

  const markerSets = useMemo(() => {
    const period = new Set<string>();
    const predicted = new Set<string>();
    const fertile = new Set<string>();
    const ovulation = new Set<string>();
    if (!cycle) return { period, predicted, fertile, ovulation };

    for (const p of cycle.periods) {
      const end = p.end ?? cycle.today;
      const len = Math.max(0, Math.min(20, daysBetween(p.start, end)));
      for (let i = 0; i <= len; i++) period.add(shiftDay(p.start, i));
    }
    for (const pred of cycle.predictions) {
      const pLen = Math.max(0, Math.min(14, daysBetween(pred.start, pred.end)));
      for (let i = 0; i <= pLen; i++) predicted.add(shiftDay(pred.start, i));
      const fLen = Math.max(0, Math.min(14, daysBetween(pred.fertileStart, pred.fertileEnd)));
      for (let i = 0; i <= fLen; i++) fertile.add(shiftDay(pred.fertileStart, i));
      // Typical ovulation falls 1 day before fertile window ends.
      ovulation.add(shiftDay(pred.fertileEnd, -1));
    }
    return { period, predicted, fertile, ovulation };
  }, [cycle]);

  const monthCells = useMemo(() => {
    const firstDow = new Date(Date.UTC(viewMonth.y, viewMonth.m - 1, 1)).getUTCDay();
    const daysInMonth = new Date(Date.UTC(viewMonth.y, viewMonth.m, 0)).getUTCDate();
    const cells: ({ day: number; iso: string } | null)[] = [];
    for (let i = 0; i < firstDow; i++) cells.push(null);
    for (let d = 1; d <= daysInMonth; d++) cells.push({ day: d, iso: isoDate(viewMonth.y, viewMonth.m, d) });
    while (cells.length % 7 !== 0) cells.push(null);
    return cells;
  }, [viewMonth]);

  if (!cycle) {
    return error ? <Notice tone="danger">{error}</Notice> : <LoadingState label={t('cycle.loading')} />;
  }

  const selected = selectedDay ?? cycle.today;
  const logged = cycle.days.find((d) => d.day === selected);
  const flow = logged?.flow ?? 0;
  const cramps = logged?.cramps ?? 0;
  const levels = [
    { value: 0, label: t('cycle.level.none') },
    { value: 1, label: t('cycle.level.light') },
    { value: 2, label: t('cycle.level.medium') },
    { value: 3, label: t('cycle.level.heavy') },
  ];
  const crampLevels = [
    { value: 0, label: t('cycle.cramp.none') },
    { value: 1, label: t('cycle.cramp.mild') },
    { value: 2, label: t('cycle.cramp.medium') },
    { value: 3, label: t('cycle.cramp.strong') },
  ];

  const ongoing = cycle.periods.find((p) => p.end === null || p.end >= cycle.today);
  const periodDayNum = ongoing ? Math.max(1, daysBetween(ongoing.start, cycle.today) + 1) : null;
  const next = cycle.predictions[0];
  const untilNext = next ? daysBetween(cycle.today, next.start) : null;
  const periods = [...cycle.periods].reverse().slice(0, 6);

  const stepMonth = (delta: number) => {
    setViewMonth((prev) => {
      const dt = new Date(Date.UTC(prev.y, prev.m - 1 + delta, 1));
      return { y: dt.getUTCFullYear(), m: dt.getUTCMonth() + 1 };
    });
  };

  const setSwitch = (key: keyof CycleSwitches, value: boolean) =>
    run(() => HuaweiWear.setCycleSwitches({ ...cycle.switches, [key]: value }));

  return (
    <>
      {error ? <Notice tone="danger">{error}</Notice> : null}

      {/* Stitch-style Summary + Month Calendar Card */}
      <View style={styles.calCard}>
        <View style={styles.monthBar}>
          <Pressable onPress={() => stepMonth(-1)} style={styles.monthBtn} hitSlop={10}>
            <Ionicons name="chevron-back" size={18} color={HW.text} />
          </Pressable>
          <Text style={[styles.monthLabel, { fontFamily: fonts.bold }]}>
            {String(viewMonth.m).padStart(2, '0')}/{String(viewMonth.y).slice(-2)}
          </Text>
          <Pressable onPress={() => stepMonth(1)} style={styles.monthBtn} hitSlop={10}>
            <Ionicons name="chevron-forward" size={18} color={HW.text} />
          </Pressable>
        </View>

        <View style={styles.summaryRow}>
          <View style={styles.summaryCol}>
            <Text style={[styles.summaryLbl, { fontFamily: fonts.regular }]}>
              {periodDayNum ? 'Period' : 'Next period'}
            </Text>
            <Text style={[styles.summaryVal, { fontFamily: fonts.bold }]}>
              {periodDayNum
                ? `Day ${periodDayNum}`
                : untilNext !== null
                  ? untilNext > 0
                    ? `In ${untilNext} days`
                    : untilNext === 0
                      ? 'Due today'
                      : `${Math.abs(untilNext)} d late`
                  : 'Not logged'}
            </Text>
          </View>
          <View style={styles.summaryCol}>
            <Text style={[styles.summaryLbl, { fontFamily: fonts.regular }]}>Cycle</Text>
            <Text style={[styles.summaryVal, { fontFamily: fonts.bold }]}>
              {cycle.averageCycleDays} days total
            </Text>
          </View>
        </View>

        <View style={styles.dowRow}>
          {WEEKDAYS.map((w) => (
            <Text key={w} style={[styles.dowText, { fontFamily: fonts.medium }]}>
              {w}
            </Text>
          ))}
        </View>

        <View style={styles.daysGrid}>
          {monthCells.map((cell, idx) => {
            if (!cell) return <View key={`e-${idx}`} style={styles.dayCell} />;
            const isSelected = cell.iso === selected;
            const isToday = cell.iso === cycle.today;
            const isPeriod = markerSets.period.has(cell.iso);
            const isPred = !isPeriod && markerSets.predicted.has(cell.iso);
            const isFertile = !isPeriod && !isPred && markerSets.fertile.has(cell.iso);
            const isOvu = markerSets.ovulation.has(cell.iso);

            return (
              <Pressable
                key={cell.iso}
                onPress={() => setSelectedDay(cell.iso)}
                style={[
                  styles.dayCell,
                  isPeriod && styles.dayPeriod,
                  isPred && styles.dayPredicted,
                  isFertile && styles.dayFertile,
                  isSelected && styles.daySelected,
                ]}>
                <Text
                  style={[
                    styles.dayNum,
                    {
                      fontFamily: isSelected || isToday ? fonts.bold : fonts.medium,
                      color: isPeriod ? '#FFFFFF' : isFertile ? '#38BDF8' : isPred ? '#F472B6' : HW.text,
                    },
                  ]}>
                  {cell.day}
                </Text>
                {isOvu ? <View style={styles.ovuDot} /> : isToday ? <View style={styles.todayDot} /> : null}
              </Pressable>
            );
          })}
        </View>

        {/* Legend */}
        <View style={styles.legendRow}>
          <View style={styles.legendItem}>
            <View style={[styles.legDot, { backgroundColor: '#EC4899' }]} />
            <Text style={[styles.legText, { fontFamily: fonts.regular }]}>Period</Text>
          </View>
          <View style={styles.legendItem}>
            <View style={[styles.legDot, { borderWidth: 1.5, borderColor: '#F472B6', backgroundColor: 'transparent' }]} />
            <Text style={[styles.legText, { fontFamily: fonts.regular }]}>Predicted</Text>
          </View>
          <View style={styles.legendItem}>
            <View style={[styles.legDot, { backgroundColor: '#38BDF8' }]} />
            <Text style={[styles.legText, { fontFamily: fonts.regular }]}>Fertile</Text>
          </View>
          <View style={styles.legendItem}>
            <View style={[styles.legDot, { backgroundColor: '#FACC15' }]} />
            <Text style={[styles.legText, { fontFamily: fonts.regular }]}>Ovulation</Text>
          </View>
        </View>
      </View>

      {/* Daily Log for Selected Calendar Date */}
      <Section title={`Log · ${selected === cycle.today ? 'Today' : formatDay(selected)}`} icon="water" tint="heart">
        {cycle.periodOngoing ? (
          <Button
            label={selected === cycle.today ? t('cycle.log.endedToday') : t('cycle.log.endedOn', { date: formatDay(selected) })}
            variant="primary"
            icon="checkmark"
            disabled={busy}
            onPress={() => run(() => HuaweiWear.endPeriod(selected))}
          />
        ) : (
          <Button
            label={selected === cycle.today ? t('cycle.log.startedToday') : t('cycle.log.startedOn', { date: formatDay(selected) })}
            variant="primary"
            icon="water"
            disabled={busy}
            onPress={() => run(() => HuaweiWear.startPeriod(selected))}
          />
        )}
        <AppText variant="label" muted>
          {t('cycle.log.flowOn', { date: formatDay(selected) })}
        </AppText>
        <Segmented
          options={levels}
          value={flow}
          disabled={busy}
          onChange={(value) => run(() => HuaweiWear.logCycleDay(selected, value, cramps))}
        />
        <AppText variant="label" muted>
          {t('cycle.log.cramps')}
        </AppText>
        <Segmented
          options={crampLevels}
          value={cramps}
          disabled={busy}
          onChange={(value) => run(() => HuaweiWear.logCycleDay(selected, flow, value))}
        />
      </Section>

      {/* Past Periods */}
      <Section title={t('cycle.periods.title')} icon="list">
        {periods.length === 0 ? (
          <AppText variant="caption" muted>
            {t('cycle.periods.none')}
          </AppText>
        ) : (
          periods.map((p) => (
            <View key={p.start} style={styles.periodRow}>
              <View style={styles.periodText}>
                <AppText variant="bodyStrong">
                  {p.end
                    ? t('cycle.periods.range', { start: formatDay(p.start), end: formatDay(p.end) })
                    : t('cycle.periods.ongoing', { start: formatDay(p.start) })}
                </AppText>
                {p.end ? (
                  <AppText variant="caption" muted>
                    {t('cycle.periods.length', { count: daysBetween(p.start, p.end) + 1 })}
                  </AppText>
                ) : null}
              </View>
              <Button
                label={t('common:actions.delete')}
                variant="destructive"
                disabled={busy}
                onPress={() => run(() => HuaweiWear.deletePeriod(p.start))}
              />
            </View>
          ))
        )}
        <AppText variant="label" muted>
          {t('cycle.periods.addEarlier')}
        </AppText>
        <View style={styles.dates}>
          <View style={styles.date}>
            <Field
              label={t('cycle.periods.firstDay')}
              placeholder="YYYY-MM-DD"
              value={pastStart}
              onChangeText={setPastStart}
              autoCapitalize="none"
            />
          </View>
          <View style={styles.date}>
            <Field
              label={t('cycle.periods.lastDay')}
              placeholder="YYYY-MM-DD"
              value={pastEnd}
              onChangeText={setPastEnd}
              autoCapitalize="none"
            />
          </View>
        </View>
        <Button
          label={t('cycle.periods.add')}
          icon="add"
          disabled={busy || pastStart.length !== 10 || pastEnd.length !== 10}
          onPress={() =>
            run(async () => {
              await HuaweiWear.addPeriod(pastStart, pastEnd);
              setPastStart('');
              setPastEnd('');
            })
          }
        />
      </Section>

      {/* Watch Calendar Sync */}
      <Section title={t('cycle.watch.title')} icon="watch">
        <SwitchRow
          icon="calendar"
          label={t('cycle.watch.calendar')}
          hint={cycle.watchSupported ? undefined : t('cycle.watch.unavailable', { note: cycle.watchNote })}
          value={cycle.enabled}
          disabled={busy}
          onValueChange={(enabled) => run(() => HuaweiWear.setCycleEnabled(enabled))}
        />
        {cycle.enabled ? (
          <>
            <SwitchRow
              icon="notifications"
              label={t('cycle.watch.reminders')}
              value={cycle.switches.master}
              disabled={busy}
              onValueChange={(value) => setSwitch('master', value)}
            />
            {SWITCH_ROWS.filter((key) => key !== 'easyPregnancy' || cycle.easyPregnancySwitch).map((key) => (
              <SwitchRow
                key={key}
                label={t(`cycle.watch.${key}`)}
                value={cycle.switches[key]}
                disabled={busy || !cycle.switches.master}
                onValueChange={(value) => setSwitch(key, value)}
              />
            ))}
          </>
        ) : null}
        <Details>{t(cycle.watchSupported ? 'cycle.watch.detailsSupported' : 'cycle.watch.detailsPending')}</Details>
      </Section>
    </>
  );
}

const styles = StyleSheet.create({
  calCard: {
    backgroundColor: HW.surfaceCard,
    borderRadius: HW_RADIUS.card,
    padding: 16,
    gap: 12,
  },
  monthBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  monthBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: HW.surfaceHigh,
    alignItems: 'center',
    justifyContent: 'center',
  },
  monthLabel: { color: HW.text, fontSize: 16 },
  summaryRow: {
    flexDirection: 'row',
    backgroundColor: HW.surfaceLow,
    borderRadius: HW_RADIUS.md,
    padding: 12,
    gap: 12,
  },
  summaryCol: { flex: 1, gap: 2 },
  summaryLbl: { color: HW.textMuted, fontSize: 11 },
  summaryVal: { color: HW.text, fontSize: 16 },
  dowRow: { flexDirection: 'row' },
  dowText: { flex: 1, textAlign: 'center', color: HW.textMuted, fontSize: 11 },
  daysGrid: { flexDirection: 'row', flexWrap: 'wrap' },
  dayCell: {
    width: '14.28%',
    aspectRatio: 1,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 999,
  },
  dayPeriod: { backgroundColor: '#EC4899' },
  dayPredicted: { borderWidth: 1.5, borderStyle: 'dashed', borderColor: '#F472B6' },
  dayFertile: { backgroundColor: 'rgba(56,189,248,0.16)' },
  daySelected: { borderWidth: 2, borderColor: '#FFFFFF' },
  dayNum: { fontSize: 13 },
  ovuDot: { width: 5, height: 5, borderRadius: 2.5, backgroundColor: '#FACC15', marginTop: 1 },
  todayDot: { width: 4, height: 4, borderRadius: 2, backgroundColor: HW.primary, marginTop: 1 },
  legendRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, paddingTop: 4 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  legDot: { width: 8, height: 8, borderRadius: 4 },
  legText: { color: HW.textMuted, fontSize: 11 },
  periodRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  periodText: { flex: 1, gap: 2 },
  dates: { flexDirection: 'row', gap: spacing.md },
  date: { flex: 1 },
});
