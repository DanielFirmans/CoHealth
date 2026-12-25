import type { BottomTabBarProps } from 'expo-router/js-tabs';
import { CommonActions, StackActions } from 'expo-router/react-navigation';
import { useEffect, useState } from 'react';
import { Keyboard, Platform, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { PressableScale } from '@/components/PressableScale';
import { clearReturnOrigin } from '@/components/returnOrigin';
import { useTheme } from '@/theme';

/** True while the Android keyboard is up. */
function useAndroidKeyboardOpen(): boolean {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (Platform.OS !== 'android') return;
    const show = Keyboard.addListener('keyboardDidShow', () => setOpen(true));
    const hide = Keyboard.addListener('keyboardDidHide', () => setOpen(false));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);
  return open;
}

export interface CenterAction {
  label: string;
  onPress: () => void;
}

/**
 * Docked AMOLED 4-tab bottom bar (`Today`, `Exercise`, `Devices`, `Me`).
 * Tapping any tab always resets its nested stack back to its root screen (`index`)
 * so tapping `Me` never lands stuck on a previously pushed settings sub-screen.
 */
export function FloatingTabBar({ state, descriptors, navigation, insets }: BottomTabBarProps & { center?: CenterAction }) {
  const { colors } = useTheme();
  const keyboardOpen = useAndroidKeyboardOpen();

  const focusedRoute = state.routes[state.index];
  const hiddenByRoute = StyleSheet.flatten(descriptors[focusedRoute.key].options.tabBarStyle as StyleProp<ViewStyle>)?.display === 'none';
  if (hiddenByRoute || keyboardOpen) return null;

  const visible = state.routes.filter(
    (route) => StyleSheet.flatten(descriptors[route.key].options.tabBarItemStyle as StyleProp<ViewStyle>)?.display !== 'none',
  );

  return (
    <View
      accessibilityRole="tablist"
      style={[
        styles.bar,
        {
          backgroundColor: colors.muted,
          borderTopColor: colors.hairline,
          paddingBottom: Math.max(insets.bottom, 8),
        },
      ]}>
      {visible.map((route) => {
        const { options } = descriptors[route.key];
        const focused = route.name === focusedRoute.name;
        const color = focused ? colors.primary : colors.mutedForeground;
        const title = options.title ?? route.name;
        const label = options.tabBarLabel;

        const onPress = () => {
          clearReturnOrigin();
          const event = navigation.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
          if (event.defaultPrevented) return;

          // Always unwind any nested stack (e.g. `/settings/goals` or an anchored `/workouts/[id]`) back to the tab's root `index`.
          const nested = route.state as { key?: string; index?: number; routes?: { name: string }[] } | undefined;
          const rootName = nested?.routes?.[0]?.name;
          if (nested?.key && rootName && rootName !== 'index') {
            navigation.dispatch({ ...CommonActions.reset({ index: 0, routes: [{ name: 'index' }] }), target: nested.key });
          } else if (nested?.key && typeof nested.index === 'number' && nested.index > 0) {
            navigation.dispatch({ ...StackActions.popToTop(), target: nested.key });
          }
          if (route.key !== focusedRoute.key) {
            navigation.dispatch({ ...CommonActions.navigate(route.name), target: state.key });
          }
        };

        const onLongPress = () => navigation.emit({ type: 'tabLongPress', target: route.key });

        return (
          <PressableScale
            key={route.key}
            accessibilityRole="tab"
            accessibilityState={{ selected: focused }}
            accessibilityLabel={options.tabBarAccessibilityLabel}
            testID={options.tabBarButtonTestID}
            onPress={onPress}
            onLongPress={onLongPress}
            scaleTo={0.96}
            style={styles.item}>
            {options.tabBarIcon ? <View style={styles.icon}>{options.tabBarIcon({ focused, color, size: 22 })}</View> : null}
            {typeof label === 'function' ? label({ focused, color, position: 'below-icon', children: title }) : null}
          </PressableScale>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: 8,
    paddingHorizontal: 8,
  },
  item: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
    minHeight: 48,
  },
  icon: {
    height: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
