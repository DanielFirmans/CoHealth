import { useTranslation } from 'react-i18next';
import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { KeyValue } from '@/components/KeyValue';
import { PressableScale } from '@/components/PressableScale';
import { SwitchRow } from '@/components/SwitchRow';
import { MANUAL_SPORTS, SPORT_ROWS, type ManualSport } from '@/features/workouts/manual';
import { sportLabel } from '@/features/workouts/sportLabel';
import { formatElapsed } from '@/features/workouts/summary';
import { fmtDistance, fmtInt } from '@/i18n';
import { overlay, spacing, useTheme } from '@/theme';

import type { LiveStats } from '../recorder';

interface FinishDialogProps {
  visible: boolean;
  live: LiveStats | null;
  sport?: ManualSport;
  onSport?: (sport: ManualSport) => void;
  stravaAvailable: boolean;
  strava: boolean;
  onStrava: (on: boolean) => void;
  busy: boolean;
  onSave: () => void;
  onResume: () => void;
  onDiscard: () => void;
}

/** Finish modal: lets the user choose the workout sport type before saving, resume, or discard. */
export function FinishDialog({
  visible,
  live,
  sport,
  onSport,
  stravaAvailable,
  strava,
  onStrava,
  busy,
  onSave,
  onResume,
  onDiscard,
}: FinishDialogProps) {
  const { t } = useTranslation(['workouts', 'common']);
  const { colors, radius } = useTheme();
  const close = busy ? () => {} : onResume;

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={close} statusBarTranslucent>
      <Pressable style={styles.scrim} onPress={close} accessibilityLabel={t('record.finish.resume')}>
        <Pressable
          accessibilityViewIsModal
          style={[styles.card, { backgroundColor: colors.card, borderColor: colors.hairline, borderRadius: radius.card }]}
          onPress={() => {}}>
          <AppText variant="heading" accessibilityRole="header">
            {t('record.finish.title')}
          </AppText>
          {live ? (
            <View style={styles.summary}>
              <KeyValue icon="time-outline" label={t('record.finish.time')} value={formatElapsed(live.movingSec)} />
              <KeyValue icon="trail-sign-outline" label={t('record.finish.distance')} value={fmtDistance(live.distanceM)} />
              <KeyValue icon="flame-outline" label={t('record.finish.calories')} value={t('common:units.kcal', { value: fmtInt(live.calories) })} />
            </View>
          ) : null}

          {sport && onSport ? (
            <View style={styles.sportBlock}>
              <AppText variant="label" muted>
                Workout type
              </AppText>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.sportChips}>
                {MANUAL_SPORTS.map((id) => {
                  const active = sport === id;
                  return (
                    <PressableScale
                      key={id}
                      accessibilityRole="button"
                      accessibilityState={{ selected: active }}
                      disabled={busy}
                      onPress={() => onSport(id)}
                      style={[
                        styles.chip,
                        {
                          backgroundColor: active ? colors.primary : colors.muted,
                          borderColor: active ? colors.primary : colors.hairline,
                        },
                      ]}>
                      <AppText variant="caption" color={active ? colors.primaryForeground : colors.foreground}>
                        {sportLabel(SPORT_ROWS[id].name)}
                      </AppText>
                    </PressableScale>
                  );
                })}
              </ScrollView>
            </View>
          ) : null}

          {stravaAvailable ? (
            <SwitchRow icon="share-social-outline" label={t('record.finish.strava')} hint={t('record.finish.stravaHint')} value={strava} onValueChange={onStrava} disabled={busy} />
          ) : null}
          <View style={styles.actions}>
            <Button label={t('record.finish.save')} variant="primary" icon="checkmark" loading={busy} onPress={onSave} />
            <Button label={t('record.finish.resume')} icon="play" disabled={busy} onPress={onResume} />
            <Button label={t('record.finish.discard')} variant="destructive" icon="trash-outline" disabled={busy} onPress={onDiscard} />
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  scrim: { flex: 1, backgroundColor: overlay.scrim, justifyContent: 'center', padding: spacing.lg },
  card: { borderWidth: StyleSheet.hairlineWidth, padding: spacing.lg, gap: spacing.md },
  summary: { gap: spacing.xs },
  sportBlock: { gap: spacing.xs },
  sportChips: { gap: spacing.xs },
  chip: {
    paddingHorizontal: spacing.md,
    paddingVertical: 8,
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
  },
  actions: { gap: spacing.sm, paddingTop: spacing.sm },
});
