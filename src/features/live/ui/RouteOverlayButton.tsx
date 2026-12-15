import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Modal, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText } from '@/components/AppText';
import { PressableScale } from '@/components/PressableScale';
import { formatRouteDistance } from '@/features/routes/routeModel';
import { spacing, useTheme } from '@/theme';

import { OVERLAY_ROUTE_COLORS, type OverlayRoute } from '../overlayRoute';

/** A button naming the route drawn on the live map (or asking to choose one); it opens the list of saved routes and "no route". */
export function RouteOverlayButton({ overlay, onManageRoutes }: { overlay: OverlayRoute; onManageRoutes?: () => void }) {
  const { t } = useTranslation('sharing');
  const { colors, radius } = useTheme();
  const [picking, setPicking] = useState(false);
  const chosen = overlay.selected?.route ?? null;

  return (
    <>
      <PressableScale
        accessibilityRole="button"
        accessibilityLabel={chosen ? t('live.route.chosen', { name: chosen.name }) : t('live.route.choose')}
        onPress={() => setPicking(true)}
        scaleTo={0.96}
        style={[styles.button, { backgroundColor: colors.muted, borderRadius: radius.control }]}>
        <Ionicons name="trail-sign" size={18} color={chosen ? overlay.color : colors.foreground} />
        <AppText variant="label" numberOfLines={1} style={styles.label}>
          {chosen ? chosen.name : t('live.route.choose')}
        </AppText>
      </PressableScale>
      <RoutePicker visible={picking} overlay={overlay} onClose={() => setPicking(false)} onManageRoutes={onManageRoutes} />
    </>
  );
}

export interface RoutePickerProps {
  visible: boolean;
  overlay: OverlayRoute;
  onClose: () => void;
  onManageRoutes?: () => void;
}

/** The saved routes to draw on the live map, custom route line color palette, and "no route". */
export function RoutePicker({ visible, overlay, onClose, onManageRoutes }: RoutePickerProps) {
  const { t } = useTranslation('sharing');
  const { colors, radius } = useTheme();
  const insets = useSafeAreaInsets();
  const selectedId = overlay.selected?.route.id ?? null;

  const choose = (id: string | null) => {
    overlay.select(id);
    onClose();
  };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <View style={[styles.sheet, { backgroundColor: colors.background, paddingTop: insets.top }]}>
        <View style={styles.sheetHeader}>
          <AppText variant="heading" accessibilityRole="header" style={styles.sheetTitle}>
            {t('live.route.title')}
          </AppText>
          <PressableScale
            accessibilityRole="button"
            accessibilityLabel={t('live.fields.close')}
            onPress={onClose}
            style={[styles.close, { backgroundColor: colors.muted, borderRadius: radius.control }]}>
            <Ionicons name="close" size={24} color={colors.foreground} />
          </PressableScale>
        </View>
        <ScrollView contentContainerStyle={{ paddingHorizontal: spacing.lg, paddingBottom: insets.bottom + spacing.xl, gap: spacing.sm }}>
          <View style={[styles.colorCard, { backgroundColor: colors.muted, borderRadius: radius.control }]}>
            <AppText variant="caption" muted>
              Route overlay line color
            </AppText>
            <View style={styles.swatchRow}>
              {OVERLAY_ROUTE_COLORS.map((swatch) => {
                const active = overlay.color.toLowerCase() === swatch.hex.toLowerCase();
                return (
                  <PressableScale
                    key={swatch.id}
                    accessibilityRole="radio"
                    accessibilityLabel={swatch.label}
                    accessibilityState={{ selected: active }}
                    onPress={() => overlay.setColor(swatch.hex)}
                    style={[
                      styles.swatch,
                      { backgroundColor: swatch.hex, borderColor: active ? '#FFFFFF' : 'rgba(255,255,255,0.22)' },
                      active && styles.swatchActive,
                    ]}>
                    {active ? (
                      <Ionicons
                        name="checkmark"
                        size={16}
                        color={swatch.hex === '#FFFFFF' || swatch.hex === '#FACC15' || swatch.hex === '#00E5FF' ? '#000000' : '#FFFFFF'}
                      />
                    ) : null}
                  </PressableScale>
                );
              })}
            </View>
          </View>

          <PickRow label={t('live.route.none')} selected={selectedId === null} onPress={() => choose(null)} />
          {overlay.routes.map((route) => (
            <PickRow
              key={route.id}
              label={route.name}
              detail={formatRouteDistance(route.distanceM)}
              selected={route.id === selectedId}
              accentColor={overlay.color}
              onPress={() => choose(route.id)}
            />
          ))}
          {overlay.routes.length === 0 ? (
            <AppText variant="caption" muted>
              {t('live.route.empty')}
            </AppText>
          ) : null}

          {onManageRoutes ? (
            <PressableScale
              accessibilityRole="button"
              onPress={() => {
                onClose();
                onManageRoutes();
              }}
              style={[styles.manageBtn, { backgroundColor: colors.muted, borderRadius: radius.control }]}>
              <Ionicons name="add-circle-outline" size={20} color={colors.primary} />
              <AppText variant="bodyStrong" color={colors.primary}>
                Import or draw new route
              </AppText>
            </PressableScale>
          ) : null}
        </ScrollView>
      </View>
    </Modal>
  );
}

function PickRow({
  label,
  detail,
  selected,
  accentColor,
  onPress,
}: {
  label: string;
  detail?: string;
  selected: boolean;
  accentColor?: string;
  onPress: () => void;
}) {
  const { colors, radius } = useTheme();
  return (
    <PressableScale
      accessibilityRole="radio"
      accessibilityState={{ selected }}
      scaleTo={0.98}
      onPress={onPress}
      style={[styles.row, { backgroundColor: selected ? colors.muted : 'transparent', borderRadius: radius.control }]}>
      <View style={styles.rowText}>
        <AppText variant="bodyStrong" numberOfLines={1}>
          {label}
        </AppText>
        {detail ? (
          <AppText variant="caption" muted>
            {detail}
          </AppText>
        ) : null}
      </View>
      {selected ? <Ionicons name="checkmark" size={22} color={accentColor ?? colors.primary} /> : null}
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  button: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, minHeight: 44, paddingHorizontal: spacing.md, maxWidth: '55%' },
  label: { flexShrink: 1 },
  sheet: { flex: 1 },
  sheetHeader: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingHorizontal: spacing.lg, paddingVertical: spacing.sm },
  sheetTitle: { flex: 1 },
  close: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  colorCard: { padding: spacing.md, gap: spacing.sm, marginBottom: spacing.xs },
  swatchRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  swatch: {
    width: 34,
    height: 34,
    borderRadius: 17,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  swatchActive: { transform: [{ scale: 1.08 }], borderWidth: 3 },
  row: { minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingHorizontal: spacing.md, paddingVertical: spacing.sm },
  rowText: { flex: 1, gap: 1 },
  manageBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    minHeight: 48,
    marginTop: spacing.sm,
  },
});
