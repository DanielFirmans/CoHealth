import { Ionicons } from '@expo/vector-icons';
import { Pressable, StyleSheet, Switch, Text, View } from 'react-native';

import { HwCard, HwHeader, HwPrimaryButton, HwScreen } from '@/features/huawei-ui/components';
import {
  getCardSize,
  isDefaultTodayCards,
  TODAY_CARD_LABELS,
  useTodayCards,
  type CardHeight,
  type CardSpan,
} from '@/features/huawei-ui/todayCardsStore';
import { HW, HW_SPACE } from '@/features/huawei-ui/tokens';
import { useTheme } from '@/theme';

function MoveButton({
  direction,
  label,
  disabled,
  onPress,
}: {
  direction: 'up' | 'down';
  label: string;
  disabled: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={[styles.move, disabled && styles.moveDisabled]}>
      <Ionicons name={direction === 'up' ? 'chevron-up' : 'chevron-down'} size={20} color={HW.text} />
    </Pressable>
  );
}

const SPANS: readonly { id: CardSpan; label: string }[] = [
  { id: 'half', label: '1/2' },
  { id: 'full', label: 'Full' },
];

const HEIGHTS: readonly { id: CardHeight; label: string }[] = [
  { id: 'compact', label: 'S' },
  { id: 'standard', label: 'M' },
  { id: 'tall', label: 'L' },
];

/** AMOLED card customizer for the `Today` tab: toggle visibility, reorder, and customize width (`1/2` / `Full`) & height (`S`/`M`/`L`). */
export function HomeCardsScreen() {
  const { fonts } = useTheme();
  const { prefs, setHidden, move, setSize, reset } = useTodayCards();

  return (
    <HwScreen>
      <HwHeader title="Edit cards" back />
      <Text style={[styles.lead, { fontFamily: fonts.regular }]}>
        Choose which cards appear on Today, arrange their order, and customize each card&apos;s width (1/2 or Full) and height (S / M / L).
      </Text>

      <HwCard style={styles.listCard}>
        {prefs.order.map((id, i) => {
          const shown = !prefs.hidden.includes(id);
          const name = TODAY_CARD_LABELS[id];
          const size = getCardSize(prefs, id);
          return (
            <View key={id} style={[styles.itemWrap, i > 0 && styles.divider]}>
              <View style={styles.row}>
                <Text
                  numberOfLines={1}
                  style={[styles.name, { fontFamily: fonts.medium, color: shown ? HW.text : HW.textMuted }]}>
                  {name}
                </Text>
                <MoveButton direction="up" label={`Move ${name} up`} disabled={i === 0} onPress={() => move(id, -1)} />
                <MoveButton
                  direction="down"
                  label={`Move ${name} down`}
                  disabled={i === prefs.order.length - 1}
                  onPress={() => move(id, 1)}
                />
                <Switch
                  accessibilityLabel={name}
                  value={shown}
                  onValueChange={(value) => setHidden(id, !value)}
                  trackColor={{ false: HW.surfaceHighest, true: HW.primary }}
                  thumbColor={shown ? '#FFFFFF' : '#D0D0D0'}
                />
              </View>

              {shown ? (
                <View style={styles.sizeRow}>
                  <View style={styles.segGroup}>
                    {SPANS.map((s) => {
                      const active = size.span === s.id;
                      return (
                        <Pressable
                          key={s.id}
                          onPress={() => setSize(id, { span: s.id })}
                          style={[styles.sizePill, active && styles.sizePillActive]}>
                          <Text
                            style={[
                              styles.sizeText,
                              { color: active ? HW.onPrimary : HW.textMuted, fontFamily: active ? fonts.bold : fonts.medium },
                            ]}>
                            {s.label}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                  <View style={styles.segGroup}>
                    {HEIGHTS.map((h) => {
                      const active = size.height === h.id;
                      return (
                        <Pressable
                          key={h.id}
                          onPress={() => setSize(id, { height: h.id })}
                          style={[styles.sizePill, active && styles.sizePillActive]}>
                          <Text
                            style={[
                              styles.sizeText,
                              { color: active ? HW.onPrimary : HW.textMuted, fontFamily: active ? fonts.bold : fonts.medium },
                            ]}>
                            {h.label}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                </View>
              ) : null}
            </View>
          );
        })}
      </HwCard>

      {isDefaultTodayCards(prefs) ? null : (
        <HwPrimaryButton label="Reset to default" icon="refresh" secondary onPress={reset} />
      )}
    </HwScreen>
  );
}

const styles = StyleSheet.create({
  lead: { color: HW.textMuted, fontSize: 13, lineHeight: 19, paddingHorizontal: 4 },
  listCard: { paddingVertical: 6, gap: 0 },
  itemWrap: { paddingVertical: 6, gap: 6 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 44 },
  divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: HW.outlineVariant },
  name: { flex: 1, fontSize: 15, lineHeight: 20, marginRight: HW_SPACE.xs },
  move: { width: 38, height: 38, alignItems: 'center', justifyContent: 'center' },
  moveDisabled: { opacity: 0.28 },
  sizeRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingBottom: 4, gap: 8 },
  segGroup: {
    flexDirection: 'row',
    backgroundColor: HW.surfaceHigh,
    borderRadius: 999,
    padding: 3,
    gap: 2,
  },
  sizePill: {
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: 999,
  },
  sizePillActive: { backgroundColor: HW.primary },
  sizeText: { fontSize: 11, lineHeight: 14 },
});
