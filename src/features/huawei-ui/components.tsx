import { Ionicons } from '@expo/vector-icons';
import { useNavigation, useRouter, useSegments } from 'expo-router';
import { StackActions } from 'expo-router/react-navigation';
import { Fragment, type ReactNode } from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Defs, LinearGradient, Stop } from 'react-native-svg';

import type { IconName } from '@/components/IconChip';
import { PressableScale } from '@/components/PressableScale';
import { consumeReturnOriginFor } from '@/components/returnOrigin';
import { SportIcon, type SportIconName } from '@/components/SportIcon';
import { useTheme } from '@/theme';

import { HW, HW_RADIUS, HW_SPACE, useHwColors } from './tokens';

interface HwScreenProps {
  children: ReactNode;
  refreshing?: boolean;
  onRefresh?: () => void;
  refreshEnabled?: boolean;
  padBottom?: number;
  contentStyle?: StyleProp<ViewStyle>;
}

/** HD CoHealth Ring Logo sourced verbatim from Stitch `HD Ring Logo (Code)` SVG. */
export function CoHealthRingLogo({ size = 48 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 512 512" fill="none">
      <Defs>
        <LinearGradient id="cohealthRingGrad" x1="15%" y1="85%" x2="85%" y2="15%">
          <Stop offset="0%" stopColor="#FFB238" />
          <Stop offset="45%" stopColor="#FF6E3B" />
          <Stop offset="100%" stopColor="#FF3A52" />
        </LinearGradient>
      </Defs>
      <Circle cx="256" cy="256" r="136" stroke="url(#cohealthRingGrad)" strokeWidth="66" />
    </Svg>
  );
}

/** AMOLED black scrollable screen container with safe top inset and bottom clearance for the 4-tab bar. */
export function HwScreen({
  children,
  refreshing = false,
  onRefresh,
  refreshEnabled = false,
  padBottom = 28,
  contentStyle,
}: HwScreenProps) {
  const insets = useSafeAreaInsets();
  const hw = useHwColors();
  return (
    <View style={[styles.screen, { backgroundColor: hw.surface, paddingTop: Math.max(insets.top, 8) }]}>
      <ScrollView
        style={styles.screenScroll}
        contentContainerStyle={[
          styles.screenContent,
          { paddingTop: 4, paddingBottom: Math.max(insets.bottom, 16) + padBottom + 68 },
          contentStyle,
        ]}
        showsVerticalScrollIndicator={false}
        refreshControl={
          onRefresh && refreshEnabled ? (
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              tintColor={hw.primary}
              colors={[hw.primary]}
              progressBackgroundColor={hw.surfaceCard}
            />
          ) : undefined
        }>
        {children}
      </ScrollView>
    </View>
  );
}

interface HwHeaderProps {
  title: string;
  back?: boolean;
  onBack?: () => void;
  right?: ReactNode;
}

/** Stitch-style top bar (`headline-sm` / `headline-lg` + optional circular back button + trailing actions). */
export function HwHeader({ title, back = false, onBack, right }: HwHeaderProps) {
  const router = useRouter();
  const navigation = useNavigation();
  const segments = useSegments();
  const { fonts } = useTheme();
  const hw = useHwColors();
  const handleBack =
    onBack ??
    (() => {
      const state = navigation.getState?.();
      const segs = segments as string[];
      const group = segs[0];
      const currentName = state?.routes?.[state.index ?? 0]?.name ?? segs[1] ?? 'index';
      const origin = consumeReturnOriginFor(currentName, group);
      if (origin) {
        if (state && (state.index ?? 0) > 0) {
          navigation.dispatch(StackActions.popToTop());
        }
        router.navigate(origin);
        return;
      }
      if (router.canGoBack()) router.back();
      else router.replace('/');
    });

  return (
    <View style={styles.header}>
      <View style={styles.headerLeft}>
        {back ? (
          <PressableScale
            accessibilityRole="button"
            accessibilityLabel="Back"
            onPress={handleBack}
            style={[styles.backBtn, { backgroundColor: hw.surfaceCard }]}>
            <Ionicons name="chevron-back" size={20} color={hw.text} />
          </PressableScale>
        ) : null}
        <Text
          numberOfLines={1}
          style={[
            back ? styles.headerTitleSub : styles.headerTitleMain,
            { color: hw.text, fontFamily: fonts.headline },
          ]}>
          {title}
        </Text>
      </View>
      {right ? <View style={styles.headerRight}>{right}</View> : null}
    </View>
  );
}

/** Stitch rounded surface-container card (`#1F1F1F`, radius 20). */
export function HwCard({
  children,
  style,
  onPress,
  accessibilityLabel,
}: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  onPress?: () => void;
  accessibilityLabel?: string;
}) {
  const hw = useHwColors();
  if (onPress) {
    return (
      <PressableScale
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel}
        onPress={onPress}
        scaleTo={0.985}
        style={[styles.card, { backgroundColor: hw.surfaceCard }, style]}>
        {children}
      </PressableScale>
    );
  }
  return <View style={[styles.card, { backgroundColor: hw.surfaceCard }, style]}>{children}</View>;
}

/** Section heading above a grouped card list. */
export function HwSectionTitle({ title, right }: { title: string; right?: ReactNode }) {
  const { fonts } = useTheme();
  const hw = useHwColors();
  return (
    <View style={styles.sectionHeader}>
      <Text style={[styles.sectionTitle, { color: hw.textMuted, fontFamily: fonts.bold }]}>{title}</Text>
      {right}
    </View>
  );
}

interface HwRowProps {
  icon?: IconName;
  sportIcon?: SportIconName;
  iconColor?: string;
  title: string;
  subtitle?: string | null;
  value?: string | null;
  valueColor?: string;
  onPress?: () => void;
  first?: boolean;
  right?: ReactNode;
}

/** Clean list row inside a grouped `HwCard` with optional leading icon, subtitle, trailing value, and chevron. */
export function HwListRow({
  icon,
  sportIcon,
  iconColor = HW.textMuted,
  title,
  subtitle,
  value,
  valueColor = HW.textMuted,
  onPress,
  first = false,
  right,
}: HwRowProps) {
  const { fonts } = useTheme();
  const hw = useHwColors();
  const resolvedIconColor = iconColor === HW.textMuted ? hw.textMuted : iconColor;
  const resolvedValueColor = valueColor === HW.textMuted ? hw.textMuted : valueColor;
  const content = (
    <View style={[styles.row, !first && [styles.rowDivider, { borderTopColor: hw.outlineVariant }]]}>
      {sportIcon ? (
        <View style={styles.rowIconWrap}>
          <SportIcon name={sportIcon} size={20} color={resolvedIconColor} />
        </View>
      ) : icon ? (
        <Ionicons name={icon} size={20} color={resolvedIconColor} style={styles.rowIcon} />
      ) : null}
      <View style={styles.rowText}>
        <Text numberOfLines={1} style={[styles.rowTitle, { color: hw.text, fontFamily: fonts.medium }]}>
          {title}
        </Text>
        {subtitle ? (
          <Text numberOfLines={2} style={[styles.rowSub, { color: hw.textMuted, fontFamily: fonts.regular }]}>
            {subtitle}
          </Text>
        ) : null}
      </View>
      {value ? (
        <Text numberOfLines={1} style={[styles.rowValue, { color: resolvedValueColor, fontFamily: fonts.medium }]}>
          {value}
        </Text>
      ) : null}
      {right}
      {onPress && !right ? <Ionicons name="chevron-forward" size={18} color={hw.textMuted} /> : null}
    </View>
  );
  if (onPress) {
    return (
      <PressableScale accessibilityRole="button" accessibilityLabel={title} onPress={onPress} scaleTo={0.99}>
        {content}
      </PressableScale>
    );
  }
  return content;
}

/** Toggle row inside a grouped `HwCard`. */
export function HwToggleRow({
  icon,
  iconColor = HW.textMuted,
  title,
  subtitle,
  value,
  onValueChange,
  disabled = false,
  first = false,
}: {
  icon?: IconName;
  iconColor?: string;
  title: string;
  subtitle?: string | null;
  value: boolean;
  onValueChange: (next: boolean) => void;
  disabled?: boolean;
  first?: boolean;
}) {
  return (
    <HwListRow
      icon={icon}
      iconColor={iconColor}
      title={title}
      subtitle={subtitle}
      first={first}
      right={
        <Switch
          accessibilityLabel={title}
          value={value}
          onValueChange={onValueChange}
          disabled={disabled}
          trackColor={{ false: HW.surfaceHighest, true: HW.primary }}
          thumbColor={value ? '#FFFFFF' : '#D0D0D0'}
        />
      }
    />
  );
}

/** Small rounded status/filter pill. */
export function HwPill({
  label,
  active = false,
  color = HW.primary,
  onPress,
}: {
  label: string;
  active?: boolean;
  color?: string;
  onPress?: () => void;
}) {
  const { fonts } = useTheme();
  const hw = useHwColors();
  const body = (
    <View
      style={[
        styles.pill,
        { backgroundColor: active ? color : hw.surfaceHigh },
      ]}>
      <Text
        numberOfLines={1}
        style={[
          styles.pillText,
          { color: active ? hw.onPrimary : hw.text, fontFamily: fonts.bold },
        ]}>
        {label}
      </Text>
    </View>
  );
  if (onPress) {
    return (
      <PressableScale accessibilityRole="button" accessibilityLabel={label} onPress={onPress} scaleTo={0.96}>
        {body}
      </PressableScale>
    );
  }
  return body;
}

/** Full-width orange primary action button matching Stitch. */
export function HwPrimaryButton({
  label,
  icon,
  onPress,
  disabled = false,
  loading = false,
  secondary = false,
}: {
  label: string;
  icon?: IconName;
  onPress: () => void;
  disabled?: boolean;
  loading?: boolean;
  secondary?: boolean;
}) {
  const { fonts } = useTheme();
  const hw = useHwColors();
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      disabled={disabled || loading}
      scaleTo={0.98}
      style={[
        styles.btn,
        { backgroundColor: secondary ? hw.surfaceHigh : hw.primary },
        (disabled || loading) && styles.btnDisabled,
      ]}>
      {loading ? (
        <ActivityIndicator size="small" color={secondary ? hw.text : hw.onPrimary} />
      ) : icon ? (
        <Ionicons name={icon} size={18} color={secondary ? hw.text : hw.onPrimary} />
      ) : null}
      <Text
        numberOfLines={1}
        style={[
          styles.btnText,
          { color: secondary ? hw.text : hw.onPrimary, fontFamily: fonts.bold },
        ]}>
        {label}
      </Text>
    </PressableScale>
  );
}

/** Concentric triple ring widget (Steps/Move, Exercise, Stand) used on Huawei Today hero. */
export function HwTripleRing({
  size = 112,
  rings,
}: {
  size?: number;
  rings: readonly { progress: number; color: string }[];
}) {
  const hw = useHwColors();
  const center = size / 2;
  const stroke = 9;
  const gap = 12;
  return (
    <Svg width={size} height={size}>
      {rings.map((ring, idx) => {
        const r = Math.max(8, center - stroke / 2 - idx * gap);
        const circ = 2 * Math.PI * r;
        const pct = Math.min(1, Math.max(0.02, ring.progress));
        return (
          <Fragment key={idx}>
            <Circle
              cx={center}
              cy={center}
              r={r}
              stroke={hw.surfaceHighest}
              strokeWidth={stroke}
              fill="none"
            />
            <Circle
              cx={center}
              cy={center}
              r={r}
              stroke={ring.color}
              strokeWidth={stroke}
              strokeDasharray={`${circ * pct} ${circ}`}
              strokeLinecap="round"
              transform={`rotate(-90 ${center} ${center})`}
              fill="none"
            />
          </Fragment>
        );
      })}
    </Svg>
  );
}

/** Lightweight horizontal bar chart for Weekly / Monthly Reports & SpO2. */
export function HwBarStrip({
  bars,
  color = HW.primary,
  height = 84,
}: {
  bars: readonly { label: string; value: number; highlight?: boolean }[];
  color?: string;
  height?: number;
}) {
  const { fonts } = useTheme();
  const max = Math.max(1, ...bars.map((b) => b.value));
  return (
    <View style={styles.barWrap}>
      <View style={[styles.barPlot, { height }]}>
        {bars.map((b, i) => {
          const pct = b.value > 0 ? Math.max(0.08, b.value / max) : 0.04;
          return (
            <View key={`${b.label}-${i}`} style={styles.barCol}>
              <View
                style={[
                  styles.barFill,
                  {
                    height: Math.round(height * pct),
                    backgroundColor: b.value > 0 ? (b.highlight ? color : `${color}B8`) : HW.surfaceHighest,
                  },
                ]}
              />
            </View>
          );
        })}
      </View>
      <View style={styles.barLabels}>
        {bars.map((b, i) => (
          <Text key={`${b.label}-${i}`} numberOfLines={1} style={[styles.barLabel, { fontFamily: fonts.regular }]}>
            {b.label}
          </Text>
        ))}
      </View>
    </View>
  );
}

/** Clean bottom sheet / modal wrapper matching AMOLED surfaces. */
export function HwModal({
  visible,
  title,
  onClose,
  children,
}: {
  visible: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const { fonts } = useTheme();
  const hw = useHwColors();
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.modalBackdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <View style={[styles.modalSheet, { backgroundColor: hw.surfaceLow, borderColor: hw.outlineVariant }]}>
          <View style={styles.modalHead}>
            <Text style={[styles.modalTitle, { color: hw.text, fontFamily: fonts.bold }]}>{title}</Text>
            <PressableScale accessibilityRole="button" accessibilityLabel="Close" onPress={onClose} style={[styles.backBtn, { backgroundColor: hw.surfaceCard }]}>
              <Ionicons name="close" size={20} color={hw.text} />
            </PressableScale>
          </View>
          {children}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: HW.surface },
  screenScroll: { flex: 1 },
  screenContent: { paddingHorizontal: HW_SPACE.lg, gap: HW_SPACE.md },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: HW_SPACE.sm,
    gap: HW_SPACE.md,
  },
  headerLeft: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: HW_SPACE.md },
  backBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: HW.surfaceCard,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitleMain: { color: HW.text, fontSize: 28, lineHeight: 34, letterSpacing: -0.3 },
  headerTitleSub: { color: HW.text, fontSize: 19, lineHeight: 24, flex: 1 },
  headerRight: { flexDirection: 'row', alignItems: 'center', gap: HW_SPACE.sm },
  card: {
    backgroundColor: HW.surfaceCard,
    borderRadius: HW_RADIUS.card,
    padding: HW_SPACE.lg,
    gap: HW_SPACE.sm,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: HW_SPACE.xs,
    marginTop: HW_SPACE.xs,
  },
  sectionTitle: { color: HW.text, fontSize: 16, lineHeight: 22 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: HW_SPACE.md,
    gap: HW_SPACE.md,
    minHeight: 48,
  },
  rowDivider: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: HW.outlineVariant,
  },
  rowIcon: { width: 22, textAlign: 'center' },
  rowIconWrap: { width: 22, alignItems: 'center' },
  rowText: { flex: 1, gap: 2 },
  rowTitle: { color: HW.text, fontSize: 15, lineHeight: 20 },
  rowSub: { color: HW.textMuted, fontSize: 12, lineHeight: 16 },
  rowValue: { fontSize: 13, lineHeight: 18, maxWidth: 130 },
  pill: {
    borderRadius: HW_RADIUS.pill,
    paddingHorizontal: 14,
    paddingVertical: 7,
  },
  pillText: { fontSize: 12, lineHeight: 16 },
  btn: {
    minHeight: 48,
    borderRadius: HW_RADIUS.pill,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: HW_SPACE.sm,
    paddingHorizontal: HW_SPACE.xl,
  },
  btnPrimary: { backgroundColor: HW.primary },
  btnSecondary: { backgroundColor: HW.surfaceHigh },
  btnDisabled: { opacity: 0.45 },
  btnText: { fontSize: 15, lineHeight: 20 },
  barWrap: { gap: 6 },
  barPlot: { flexDirection: 'row', alignItems: 'flex-end', gap: 6 },
  barCol: { flex: 1, alignItems: 'center', justifyContent: 'flex-end' },
  barFill: { width: '100%', maxWidth: 16, borderRadius: 4 },
  barLabels: { flexDirection: 'row', gap: 6 },
  barLabel: { flex: 1, textAlign: 'center', color: HW.textMuted, fontSize: 10, lineHeight: 13 },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.72)',
    justifyContent: 'flex-end',
  },
  modalSheet: {
    backgroundColor: HW.surfaceLow,
    borderTopLeftRadius: HW_RADIUS.xl,
    borderTopRightRadius: HW_RADIUS.xl,
    borderTopWidth: 1,
    borderColor: HW.outlineVariant,
    padding: HW_SPACE.xl,
    gap: HW_SPACE.md,
    maxHeight: '88%',
  },
  modalHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  modalTitle: { color: HW.text, fontSize: 18, lineHeight: 24 },
});
