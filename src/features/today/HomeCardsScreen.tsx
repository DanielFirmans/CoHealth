import { Ionicons } from '@expo/vector-icons';
import { Fragment, useMemo, useRef, useState } from 'react';
import { Animated, PanResponder, Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { HwCard, HwHeader, HwPrimaryButton } from '@/features/huawei-ui/components';
import {
  CARD_HEIGHT_MAX_PX,
  CARD_HEIGHT_MIN_PX,
  clampCardHeightPx,
  getCardSize,
  isDefaultTodayCards,
  resolveCardHeightPx,
  TODAY_CARD_LABELS,
  TODAY_CARD_META,
  useTodayCards,
  type CardHeight,
  type CardSpan,
  type TodayCardId,
  type TodayCardPrefs,
} from '@/features/huawei-ui/todayCardsStore';
import { HW, HW_RADIUS, HW_SPACE, useHwColors } from '@/features/huawei-ui/tokens';
import { useTheme } from '@/theme';

const SPANS: readonly { id: CardSpan; label: string }[] = [
  { id: 'half', label: '1/2' },
  { id: 'full', label: 'Full' },
];

const HEIGHTS: readonly { id: CardHeight; label: string }[] = [
  { id: 'compact', label: 'S' },
  { id: 'standard', label: 'M' },
  { id: 'tall', label: 'L' },
];

const HEIGHT_STEP_PX = 16;

function buildPreviewRows(prefs: TodayCardPrefs): TodayCardId[][] {
  const visible = prefs.order.filter((id) => !prefs.hidden.includes(id));
  const rows: TodayCardId[][] = [];
  let i = 0;
  while (i < visible.length) {
    const id = visible[i]!;
    const span = getCardSize(prefs, id).span;
    if (span === 'full') {
      rows.push([id]);
      i += 1;
      continue;
    }
    const next = visible[i + 1];
    if (next && getCardSize(prefs, next).span === 'half') {
      rows.push([id, next]);
      i += 2;
    } else {
      rows.push([id]);
      i += 1;
    }
  }
  return rows;
}

/** Adaptive mini preview of the exact `Today` 2-column grid layout with each card's icon & size. */
function LayoutPreview({ prefs }: { prefs: TodayCardPrefs }) {
  const { fonts } = useTheme();
  const hw = useHwColors();
  const rows = useMemo(() => buildPreviewRows(prefs), [prefs]);

  if (rows.length === 0) {
    return (
      <HwCard style={styles.previewCard}>
        <Text style={[styles.previewEmpty, { color: hw.textMuted, fontFamily: fonts.regular }]}>All cards are hidden</Text>
      </HwCard>
    );
  }

  return (
    <HwCard style={styles.previewCard}>
      <Text style={[styles.previewLabel, { color: hw.textMuted, fontFamily: fonts.bold }]}>LIVE PREVIEW</Text>
      <View style={styles.previewGrid}>
        {rows.map((row, ri) => (
          <View key={`p-${ri}`} style={styles.previewRow}>
            {row.map((id) => {
              const meta = TODAY_CARD_META[id];
              const size = getCardSize(prefs, id);
              const px = resolveCardHeightPx(size);
              const miniH = Math.max(30, Math.round(px * 0.34));
              return (
                <Fragment key={id}>
                  <View
                    style={[
                      styles.previewTile,
                      { backgroundColor: hw.surfaceHigh, borderColor: hw.outlineVariant, minHeight: miniH },
                      size.span === 'half' ? styles.previewHalf : styles.previewFull,
                    ]}>
                    <Ionicons
                      name={meta.icon as keyof typeof Ionicons.glyphMap}
                      size={miniH >= 48 ? 16 : 13}
                      color={meta.color}
                    />
                    <Text numberOfLines={1} style={[styles.previewTileText, { color: hw.text, fontFamily: fonts.medium }]}>
                      {meta.short}
                    </Text>
                    {miniH >= 46 ? (
                      <Text style={[styles.previewPx, { color: hw.textMuted, fontFamily: fonts.numeral }]}>{px}dp</Text>
                    ) : null}
                  </View>
                </Fragment>
              );
            })}
            {row.length === 1 && getCardSize(prefs, row[0]!).span === 'half' ? <View style={styles.previewHalf} /> : null}
          </View>
        ))}
      </View>
    </HwCard>
  );
}

/**
 * AMOLED flexible card customizer for `Today`:
 * - Live 2-column mini preview mirroring actual order, width, height & adaptive icons
 * - Drag-and-drop reorder via `≡` handle (`PanResponder` + `Animated`, locks scroll while dragging)
 * - Width presets (`1/2` / `Full`), quick height presets (`S` / `M` / `L`), plus free `− / +` px adjustment
 */
export function HomeCardsScreen() {
  const insets = useSafeAreaInsets();
  const { fonts } = useTheme();
  const hw = useHwColors();
  const { prefs, setHidden, move, moveTo, setSize, reset } = useTodayCards();

  const [dragId, setDragId] = useState<TodayCardId | null>(null);
  const dragY = useRef(new Animated.Value(0)).current;
  const rowHeightsRef = useRef<Partial<Record<TodayCardId, number>>>({});
  const orderRef = useRef(prefs.order);
  orderRef.current = prefs.order;
  const dragStartIdxRef = useRef(0);
  const dragCurrentIdxRef = useRef(0);

  const responders = useMemo(() => {
    const map: Partial<Record<TodayCardId, ReturnType<typeof PanResponder.create>>> = {};
    for (const id of prefs.order) {
      map[id] = PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: () => true,
        onPanResponderTerminationRequest: () => false,
        onPanResponderGrant: () => {
          const idx = orderRef.current.indexOf(id);
          dragStartIdxRef.current = idx;
          dragCurrentIdxRef.current = idx;
          dragY.setValue(0);
          setDragId(id);
        },
        onPanResponderMove: (_evt, gs) => {
          dragY.setValue(gs.dy);
          const order = orderRef.current;
          const curIdx = dragCurrentIdxRef.current;
          const curH = rowHeightsRef.current[id] ?? 76;
          // Shift anchor offset relative to the row's current visual slot.
          const offsetFromStart = order
            .slice(Math.min(dragStartIdxRef.current, curIdx), Math.max(dragStartIdxRef.current, curIdx))
            .reduce((sum, rid) => sum + (rowHeightsRef.current[rid] ?? curH), 0);
          const signedShift = curIdx >= dragStartIdxRef.current ? offsetFromStart : -offsetFromStart;
          const localDy = gs.dy - signedShift;
          const threshold = curH * 0.55;
          if (localDy > threshold && curIdx < order.length - 1) {
            dragCurrentIdxRef.current = curIdx + 1;
            moveTo(id, curIdx + 1);
          } else if (localDy < -threshold && curIdx > 0) {
            dragCurrentIdxRef.current = curIdx - 1;
            moveTo(id, curIdx - 1);
          }
        },
        onPanResponderRelease: () => {
          dragY.setValue(0);
          setDragId(null);
        },
        onPanResponderTerminate: () => {
          dragY.setValue(0);
          setDragId(null);
        },
      });
    }
    return map;
    // Recreate responders only when order membership changes (order length is fixed).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [moveTo, dragY]);

  return (
    <View style={[styles.screen, { backgroundColor: hw.surface }]}>
      <ScrollView
        scrollEnabled={dragId === null}
        contentContainerStyle={[
          styles.content,
          { paddingTop: Math.max(insets.top, 12) + 8, paddingBottom: Math.max(insets.bottom, 16) + 24 },
        ]}
        showsVerticalScrollIndicator={false}>
        <HwHeader title="Edit cards" back />
        <Text style={[styles.lead, { color: hw.textMuted, fontFamily: fonts.regular }]}>
          Drag the handle to reorder cards freely, switch width (1/2 or Full), or fine-tune each card&apos;s height.
        </Text>

        <LayoutPreview prefs={prefs} />

        <HwCard style={styles.listCard}>
          {prefs.order.map((id, i) => {
            const shown = !prefs.hidden.includes(id);
            const name = TODAY_CARD_LABELS[id];
            const meta = TODAY_CARD_META[id];
            const size = getCardSize(prefs, id);
            const px = resolveCardHeightPx(size);
            const dragging = dragId === id;
            const dragOffset = dragging
              ? dragY.interpolate({
                  inputRange: [-400, 400],
                  outputRange: [-18, 18],
                  extrapolate: 'clamp',
                })
              : 0;
            return (
              <Animated.View
                key={id}
                onLayout={(e) => {
                  rowHeightsRef.current[id] = e.nativeEvent.layout.height;
                }}
                accessibilityActions={[
                  { name: 'moveUp', label: `Move ${name} up` },
                  { name: 'moveDown', label: `Move ${name} down` },
                ]}
                onAccessibilityAction={(e) => {
                  if (e.nativeEvent.actionName === 'moveUp') move(id, -1);
                  if (e.nativeEvent.actionName === 'moveDown') move(id, 1);
                }}
                style={[
                  styles.itemWrap,
                  i > 0 && !dragging && [styles.divider, { borderTopColor: hw.outlineVariant }],
                  dragging && [styles.itemDragging, { backgroundColor: hw.surfaceHigh, borderColor: hw.primary }],
                  dragging && { transform: [{ translateY: dragOffset }, { scale: 1.015 }] },
                ]}>
                <View style={styles.row}>
                  <View
                    accessibilityLabel={`Drag to reorder ${name}`}
                    hitSlop={8}
                    style={styles.dragHandle}
                    {...(responders[id]?.panHandlers ?? {})}>
                    <Ionicons name="reorder-three" size={24} color={dragging ? hw.primary : hw.textMuted} />
                  </View>
                  <View style={[styles.iconBadge, { backgroundColor: `${meta.color}20`, opacity: shown ? 1 : 0.45 }]}>
                    <Ionicons name={meta.icon as keyof typeof Ionicons.glyphMap} size={16} color={meta.color} />
                  </View>
                  <Text
                    numberOfLines={1}
                    style={[styles.name, { fontFamily: fonts.medium, color: shown ? hw.text : hw.textMuted }]}>
                    {name}
                  </Text>
                  <Switch
                    accessibilityLabel={name}
                    value={shown}
                    onValueChange={(value) => setHidden(id, !value)}
                    trackColor={{ false: hw.surfaceHighest, true: hw.primary }}
                    thumbColor={shown ? '#FFFFFF' : '#D0D0D0'}
                  />
                </View>

                {shown ? (
                  <View style={styles.sizeRow}>
                    <View style={[styles.segGroup, { backgroundColor: hw.surfaceHigh }]}>
                      {SPANS.map((s) => {
                        const active = size.span === s.id;
                        return (
                          <Pressable
                            key={s.id}
                            onPress={() => setSize(id, { span: s.id })}
                            style={[styles.sizePill, active && { backgroundColor: hw.primary }]}>
                            <Text
                              style={[
                                styles.sizeText,
                                { color: active ? hw.onPrimary : hw.textMuted, fontFamily: active ? fonts.bold : fonts.medium },
                              ]}>
                              {s.label}
                            </Text>
                          </Pressable>
                        );
                      })}
                    </View>

                    <View style={[styles.segGroup, { backgroundColor: hw.surfaceHigh }]}>
                      {HEIGHTS.map((h) => {
                        const active = size.heightPx === undefined && size.height === h.id;
                        return (
                          <Pressable
                            key={h.id}
                            onPress={() => setSize(id, { height: h.id })}
                            style={[styles.sizePill, active && { backgroundColor: hw.primary }]}>
                            <Text
                              style={[
                                styles.sizeText,
                                { color: active ? hw.onPrimary : hw.textMuted, fontFamily: active ? fonts.bold : fonts.medium },
                              ]}>
                              {h.label}
                            </Text>
                          </Pressable>
                        );
                      })}
                    </View>

                    <View style={[styles.pxGroup, { backgroundColor: hw.surfaceHigh }]}>
                      <Pressable
                        accessibilityLabel={`Decrease ${name} height`}
                        disabled={px <= CARD_HEIGHT_MIN_PX}
                        onPress={() => setSize(id, { heightPx: clampCardHeightPx(px - HEIGHT_STEP_PX) })}
                        style={[styles.pxBtn, { backgroundColor: hw.surfaceHighest }, px <= CARD_HEIGHT_MIN_PX && styles.pxBtnDisabled]}>
                        <Ionicons name="remove" size={14} color={hw.text} />
                      </Pressable>
                      <Text style={[styles.pxVal, { color: hw.text, fontFamily: fonts.numeral }]}>{px}</Text>
                      <Pressable
                        accessibilityLabel={`Increase ${name} height`}
                        disabled={px >= CARD_HEIGHT_MAX_PX}
                        onPress={() => setSize(id, { heightPx: clampCardHeightPx(px + HEIGHT_STEP_PX) })}
                        style={[styles.pxBtn, { backgroundColor: hw.surfaceHighest }, px >= CARD_HEIGHT_MAX_PX && styles.pxBtnDisabled]}>
                        <Ionicons name="add" size={14} color={hw.text} />
                      </Pressable>
                    </View>
                  </View>
                ) : null}
              </Animated.View>
            );
          })}
        </HwCard>

        {isDefaultTodayCards(prefs) ? null : (
          <HwPrimaryButton label="Reset to default" icon="refresh" secondary onPress={reset} />
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: HW.surface },
  content: { paddingHorizontal: HW_SPACE.md, gap: HW_SPACE.md },
  lead: { color: HW.textMuted, fontSize: 13, lineHeight: 19, paddingHorizontal: 4 },
  previewCard: { gap: 8, paddingVertical: 12 },
  previewLabel: { color: HW.textMuted, fontSize: 10, letterSpacing: 1 },
  previewEmpty: { color: HW.textMuted, fontSize: 13, textAlign: 'center', paddingVertical: 10 },
  previewGrid: { gap: 6 },
  previewRow: { flexDirection: 'row', gap: 6 },
  previewTile: {
    backgroundColor: HW.surfaceHigh,
    borderRadius: HW_RADIUS.sm,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: HW.outlineVariant,
    paddingHorizontal: 8,
    paddingVertical: 6,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  previewHalf: { flex: 1 },
  previewFull: { flex: 1 },
  previewTileText: { color: HW.text, fontSize: 10 },
  previewPx: { color: HW.textMuted, fontSize: 9 },
  listCard: { paddingVertical: 6, gap: 0 },
  itemWrap: { paddingVertical: 7, gap: 7, borderRadius: 12 },
  itemDragging: {
    backgroundColor: HW.surfaceHigh,
    borderWidth: 1,
    borderColor: HW.primary,
    paddingHorizontal: 6,
    zIndex: 10,
    elevation: 6,
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 42 },
  divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: HW.outlineVariant },
  dragHandle: { width: 32, height: 36, alignItems: 'center', justifyContent: 'center' },
  iconBadge: { width: 28, height: 28, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  name: { flex: 1, fontSize: 14, lineHeight: 19 },
  sizeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: 3,
    paddingLeft: 4,
    gap: 6,
    flexWrap: 'wrap',
  },
  segGroup: {
    flexDirection: 'row',
    backgroundColor: HW.surfaceHigh,
    borderRadius: 999,
    padding: 2,
    gap: 2,
  },
  sizePill: { paddingHorizontal: 9, paddingVertical: 5, borderRadius: 999 },
  sizePillActive: { backgroundColor: HW.primary },
  sizeText: { fontSize: 11, lineHeight: 14 },
  pxGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: HW.surfaceHigh,
    borderRadius: 999,
    paddingHorizontal: 3,
    paddingVertical: 2,
    gap: 4,
  },
  pxBtn: { width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: HW.surfaceHighest },
  pxBtnDisabled: { opacity: 0.3 },
  pxVal: { color: HW.text, fontSize: 11, minWidth: 24, textAlign: 'center' },
});
