import { Ionicons } from '@expo/vector-icons';
import { Pressable, StyleSheet, Switch, Text, View } from 'react-native';

import { HwCard, HwHeader, HwPrimaryButton, HwScreen } from '@/features/huawei-ui/components';
import {
  isDefaultTodayCards,
  TODAY_CARD_LABELS,
  useTodayCards,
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

/** AMOLED card customizer for the `Today` tab: toggle visibility and reorder every Today card. */
export function HomeCardsScreen() {
  const { fonts } = useTheme();
  const { prefs, setHidden, move, reset } = useTodayCards();

  return (
    <HwScreen>
      <HwHeader title="Edit cards" back />
      <Text style={[styles.lead, { fontFamily: fonts.regular }]}>
        Choose which cards appear on Today and arrange their order.
      </Text>

      <HwCard style={styles.listCard}>
        {prefs.order.map((id, i) => {
          const shown = !prefs.hidden.includes(id);
          const name = TODAY_CARD_LABELS[id];
          return (
            <View key={id} style={[styles.row, i > 0 && styles.divider]}>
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
  listCard: { paddingVertical: 4, gap: 0 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 54 },
  divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: HW.outlineVariant },
  name: { flex: 1, fontSize: 15, lineHeight: 20, marginRight: HW_SPACE.xs },
  move: { width: 38, height: 40, alignItems: 'center', justifyContent: 'center' },
  moveDisabled: { opacity: 0.28 },
});
