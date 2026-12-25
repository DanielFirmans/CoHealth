import { Ionicons } from '@expo/vector-icons';
import { Stack, useNavigation, useRouter, useSegments } from 'expo-router';
import { StackActions } from 'expo-router/react-navigation';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { BackHandler, Pressable, StyleSheet } from 'react-native';

import { useStackOptions } from '@/components/navigation';
import { consumeReturnOriginFor } from '@/components/returnOrigin';
import { useColors } from '@/theme';

export const unstable_settings = { initialRouteName: 'index' };

export default function WorkoutsLayout() {
  const { t } = useTranslation('workouts');
  const router = useRouter();
  const navigation = useNavigation();
  const segments = useSegments();
  const colors = useColors();
  const baseOptions = useStackOptions();

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      const segs = segments as string[];
      if (segs[0] !== 'workouts') return false;
      const currentRoute = segs[1] ?? 'index';
      const origin = consumeReturnOriginFor(currentRoute, 'workouts');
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
          canGoBack || route.name !== 'index' ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Back"
              hitSlop={10}
              style={styles.backBtn}
              onPress={() => {
                const origin = consumeReturnOriginFor(route.name, 'workouts');
                if (origin) {
                  if (screenNav.canGoBack()) screenNav.dispatch(StackActions.popToTop());
                  router.navigate(origin);
                } else if (screenNav.canGoBack()) {
                  screenNav.goBack();
                } else {
                  router.replace('/workouts');
                }
              }}>
              <Ionicons name="arrow-back" size={22} color={tintColor ?? colors.foreground} />
            </Pressable>
          ) : null,
      })}>
      <Stack.Screen name="index" options={{ headerShown: false }} />
      <Stack.Screen name="manual" options={{ title: t('manual.title') }} />
      <Stack.Screen name="record" options={{ headerShown: false, title: t('record.title') }} />
      <Stack.Screen name="strava-upload" options={{ title: t('strava.manual.title', { ns: 'sharing' }) }} />
      <Stack.Screen name="coros-upload" options={{ title: t('coros.manual.title', { ns: 'sharing' }) }} />
      <Stack.Screen name="records" options={{ headerShown: false }} />
      <Stack.Screen name="[id]" options={{ title: t('detail.title') }} />
    </Stack>
  );
}

const styles = StyleSheet.create({
  backBtn: { paddingRight: 16, paddingVertical: 6 },
});
