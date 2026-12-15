import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { PressableScale } from '@/components/PressableScale';
import { HW } from '@/features/huawei-ui/tokens';
import { useTheme } from '@/theme';

import { MAP_MODES, type MapMode } from './mapModeStore';

interface MapFloatingControlsProps {
  mode: MapMode;
  onMode: (mode: MapMode) => void;
  pitch3d: boolean;
  onToggle3d: () => void;
  onRecenter: () => void;
  bottomOffset?: number;
}

/**
 * Strava-style vertical stack of 3 circular map controls on the right edge:
 * 1) Map layers switcher (`White`, `Dark`, `Satellite`, `Hybrid`)
 * 2) `2D` / `3D` camera pitch toggle
 * 3) GPS recenter button
 */
export function MapFloatingControls({
  mode,
  onMode,
  pitch3d,
  onToggle3d,
  onRecenter,
  bottomOffset = 16,
}: MapFloatingControlsProps) {
  const { fonts } = useTheme();
  const [layersOpen, setLayersOpen] = useState(false);

  return (
    <View pointerEvents="box-none" style={[styles.wrap, { bottom: bottomOffset }]}>
      {layersOpen ? (
        <View style={styles.menu}>
          {MAP_MODES.map((item) => {
            const active = item.id === mode;
            return (
              <PressableScale
                key={item.id}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                onPress={() => {
                  onMode(item.id);
                  setLayersOpen(false);
                }}
                style={[styles.menuItem, active && styles.menuItemActive]}>
                <Text
                  style={[
                    styles.menuText,
                    { color: active ? HW.onPrimary : HW.text, fontFamily: active ? fonts.bold : fonts.medium },
                  ]}>
                  {item.label}
                </Text>
              </PressableScale>
            );
          })}
        </View>
      ) : null}

      <View style={styles.col}>
        <PressableScale
          accessibilityRole="button"
          accessibilityLabel="Map style"
          onPress={() => setLayersOpen((v) => !v)}
          style={[styles.fab, layersOpen && styles.fabActive]}>
          <Ionicons name="layers-outline" size={20} color={layersOpen ? HW.onPrimary : '#FFFFFF'} />
        </PressableScale>

        <PressableScale
          accessibilityRole="button"
          accessibilityLabel={pitch3d ? 'Switch to 2D map' : 'Switch to 3D map'}
          onPress={onToggle3d}
          style={[styles.fab, pitch3d && styles.fabActive]}>
          <Text
            style={[
              styles.dimText,
              { color: pitch3d ? HW.onPrimary : '#FFFFFF', fontFamily: fonts.bold },
            ]}>
            {pitch3d ? '3D' : '2D'}
          </Text>
        </PressableScale>

        <PressableScale
          accessibilityRole="button"
          accessibilityLabel="Recenter GPS"
          onPress={onRecenter}
          style={styles.fab}>
          <Ionicons name="locate" size={20} color="#FFFFFF" />
        </PressableScale>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    position: 'absolute',
    right: 12,
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 8,
  },
  col: { gap: 8 },
  fab: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: 'rgba(18,18,22,0.88)',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255,255,255,0.18)',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.35,
    shadowRadius: 6,
    elevation: 5,
  },
  fabActive: {
    backgroundColor: HW.primary,
    borderColor: HW.primary,
  },
  dimText: { fontSize: 12, lineHeight: 15, letterSpacing: 0.3 },
  menu: {
    backgroundColor: 'rgba(18,18,22,0.94)',
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255,255,255,0.18)',
    padding: 6,
    gap: 4,
  },
  menuItem: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 10,
  },
  menuItemActive: {
    backgroundColor: HW.primary,
  },
  menuText: { fontSize: 13, lineHeight: 17 },
});
