import { Ionicons } from '@expo/vector-icons';
import { Stack, useNavigation, useRouter, useSegments } from 'expo-router';
import { StackActions } from 'expo-router/react-navigation';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { BackHandler, Pressable, StyleSheet } from 'react-native';

import { HeaderBackButton } from '@/components/HiddenTabHeader';
import { useStackOptions } from '@/components/navigation';
import { consumeReturnOriginFor } from '@/components/returnOrigin';
import { useColors } from '@/theme';

export const unstable_settings = { initialRouteName: 'index' };

export default function RoutesLayout() {
  const { t } = useTranslation('routes');
  const router = useRouter();
  const navigation = useNavigation();
  const segments = useSegments();
  const colors = useColors();
  const baseOptions = useStackOptions();

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      const segs = segments as string[];
      if (segs[0] !== 'routes') return false;
      const currentRoute = segs[1] ?? 'index';
      const origin = consumeReturnOriginFor(currentRoute, 'routes');
      if (!origin) return false;
      const state = navigation.getState?.();
      if (state && (state.index ?? 0) > 0) navigation.dispatch(StackActions.popToTop());
      router.navigate(origin);
      return true;
    });
    return () => sub.remove();
  }, [navigation, router, segments]);

  return (
    <Stack
      screenOptions={({ navigation: screenNav, route }) => ({
        ...baseOptions,
        headerLeft: ({ canGoBack, tintColor }) =>
          canGoBack ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Back"
              hitSlop={10}
              style={styles.backBtn}
              onPress={() => {
                const origin = consumeReturnOriginFor(route.name, 'routes');
                if (origin) {
                  screenNav.dispatch(StackActions.popToTop());
                  router.navigate(origin);
                } else if (screenNav.canGoBack()) {
                  screenNav.goBack();
                } else {
                  router.replace('/');
                }
              }}>
              <Ionicons name="arrow-back" size={22} color={tintColor ?? colors.foreground} />
            </Pressable>
          ) : null,
      })}>
      {/* The first screen of a hidden tab has no back button of its own. */}
      <Stack.Screen name="index" options={{ title: t('titles.library'), headerLeft: () => <HeaderBackButton /> }} />
      <Stack.Screen name="[id]" options={{ title: t('titles.detail') }} />
      <Stack.Screen name="import" options={{ title: t('titles.import') }} />
      <Stack.Screen name="draw" options={{ title: t('titles.draw') }} />
      {/* Full-screen map: its own floating back button, no header. */}
      <Stack.Screen name="loop" options={{ title: t('titles.loop'), headerShown: false }} />
    </Stack>
  );
}

const styles = StyleSheet.create({
  backBtn: { paddingRight: 16, paddingVertical: 6 },
});
