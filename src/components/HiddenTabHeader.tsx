import { Ionicons } from '@expo/vector-icons';
import { Tabs, useNavigation, useRouter, useSegments } from 'expo-router';
import { StackActions } from 'expo-router/react-navigation';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Platform, Pressable, StyleSheet, View } from 'react-native';

import { consumeReturnOriginFor } from '@/components/returnOrigin';
import { HIT, spacing, useTheme } from '@/theme';

/**
 * Back arrow (or Today when there is no history) for a header that has none of its own. On iOS it copies the native back
 * item: a chevron in a square box with no side margin, so the system's round glass background is a circle like the pushed
 * screens' back button instead of a stretched capsule.
 */
export function HeaderBackButton({ onBack }: { onBack?: () => void } = {}) {
  const router = useRouter();
  const navigation = useNavigation();
  const segments = useSegments();
  const { t } = useTranslation('common');
  const { colors } = useTheme();
  const goBack = () => {
    if (onBack) {
      onBack();
      return;
    }
    const segs = segments as string[];
    const group = segs[0];
    const routeName = segs[1] ?? 'index';
    const origin = consumeReturnOriginFor(routeName, group);
    if (origin) {
      const state = navigation.getState?.();
      if (state && (state.index ?? 0) > 0) {
        navigation.dispatch(StackActions.popToTop());
      }
      router.navigate(origin);
      return;
    }
    if (router.canGoBack()) router.back();
    else router.replace('/');
  };
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t('actions.back')}
      hitSlop={8}
      onPress={goBack}
      style={Platform.OS === 'ios' ? styles.backIos : styles.back}>
      <Ionicons name={Platform.OS === 'ios' ? 'chevron-back' : 'arrow-back'} size={24} color={colors.foreground} />
    </Pressable>
  );
}

/**
 * Header for a screen pushed from Today. These routes are hidden tabs, and a tab header has no back
 * button of its own, so this draws one (back, or Today when there is no history). `right` is an optional action at the far end.
 */
export function HiddenTabHeader({ title, right, onBack }: { title: string; right?: ReactNode; onBack?: () => void }) {
  const { colors, fonts } = useTheme();
  return (
    <Tabs.Screen
      options={{
        headerShown: true,
        title,
        headerLeft: () => <HeaderBackButton onBack={onBack} />,
        headerRight: right === undefined ? undefined : () => <View style={styles.right}>{right}</View>,
        headerStyle: { backgroundColor: colors.background },
        headerTintColor: colors.foreground,
        headerShadowVisible: false,
        headerTitleStyle: { fontFamily: fonts.bold, fontSize: 18, color: colors.foreground },
      }}
    />
  );
}

const styles = StyleSheet.create({
  back: { width: HIT, height: HIT, alignItems: 'center', justifyContent: 'center', marginLeft: spacing.xs },
  backIos: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  right: { marginRight: spacing.lg },
});
