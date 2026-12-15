import { Ionicons } from '@expo/vector-icons';
import { Stack, useNavigation, useRouter, useSegments } from 'expo-router';
import { StackActions } from 'expo-router/react-navigation';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { BackHandler, Pressable, StyleSheet } from 'react-native';

import { isIos } from '@/components/IosUnavailable';
import { useStackOptions } from '@/components/navigation';
import { consumeReturnOriginFor } from '@/components/returnOrigin';
import { useColors } from '@/theme';

export const unstable_settings = { initialRouteName: 'index' };

export default function SettingsLayout() {
  const { t } = useTranslation('settings');
  const { t: tg } = useTranslation('gear');
  const { t: tc } = useTranslation('cycling');
  const { t: tso } = useTranslation('social');
  const { t: tb } = useTranslation('bikecomp');
  const router = useRouter();
  const navigation = useNavigation();
  const segments = useSegments();
  const colors = useColors();
  const baseOptions = useStackOptions();

  // Android hardware / gesture back button: when leaving a settings screen that was opened
  // from Exercise or Devices, pop the settings stack cleanly and return directly to that origin tab.
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      const segs = segments as string[];
      if (segs[0] !== 'settings') return false;
      const currentRoute = segs[1];
      if (!currentRoute || currentRoute === 'index') return false;
      const origin = consumeReturnOriginFor(currentRoute, 'settings');
      if (!origin) return false;
      const state = navigation.getState?.();
      if (state && (state.index ?? 0) > 0) {
        navigation.dispatch(StackActions.popToTop());
      }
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
                const origin = consumeReturnOriginFor(route.name, 'settings');
                if (origin) {
                  screenNav.dispatch(StackActions.popToTop());
                  router.navigate(origin);
                } else if (screenNav.canGoBack()) {
                  screenNav.goBack();
                } else {
                  router.replace('/settings');
                }
              }}>
              <Ionicons name="arrow-back" size={22} color={tintColor ?? colors.foreground} />
            </Pressable>
          ) : null,
      })}>
      <Stack.Screen name="index" options={{ headerShown: false }} />
      <Stack.Screen name="akun" options={{ title: t('screens.akun') }} />
      <Stack.Screen name="import" options={{ title: t('screens.importAll') }} />
      <Stack.Screen name="sync" options={{ title: t('screens.sync') }} />
      <Stack.Screen name="notifications" options={{ title: t('screens.notifications') }} />
      <Stack.Screen name="quick-replies" options={{ title: t('screens.quickReplies') }} />
      <Stack.Screen name="notification-apps" options={{ title: t('screens.notificationApps') }} />
      <Stack.Screen name="weather" options={{ title: t('screens.weather') }} />
      <Stack.Screen name="safety" options={{ title: t('screens.safety') }} />
      <Stack.Screen name="health" options={{ title: isIos ? t('screens.healthIos') : t('screens.health') }} />
      <Stack.Screen name="sources" options={{ title: t('sources.title') }} />
      <Stack.Screen name="strava" options={{ title: t('screens.strava') }} />
      <Stack.Screen name="strava-login" options={{ title: t('screens.stravaLogin') }} />
      <Stack.Screen name="coros" options={{ title: t('screens.coros') }} />
      <Stack.Screen name="blocked" options={{ title: tso('moderation.blocked.title') }} />
      <Stack.Screen name="joyorogo" options={{ title: t('screens.joyorogo') }} />
      <Stack.Screen name="gear" options={{ title: t('screens.gear') }} />
      <Stack.Screen name="gear-edit" options={{ title: tg('edit.newTitle') }} />
      <Stack.Screen name="import-huawei" options={{ title: t('screens.importHuawei') }} />
      <Stack.Screen name="import-apple-health" options={{ title: t('screens.importAppleHealth') }} />
      <Stack.Screen name="import-fit" options={{ title: t('screens.importFit') }} />
      <Stack.Screen name="profile" options={{ title: t('screens.profile') }} />
      <Stack.Screen name="scale" options={{ title: t('screens.scale') }} />
      <Stack.Screen name="thermometer" options={{ title: t('screens.thermometer') }} />
      <Stack.Screen name="cycling" options={{ title: tc('settings.title') }} />
      <Stack.Screen name="hr-zones" options={{ title: t('screens.hrZones') }} />
      <Stack.Screen name="bikecomputer" options={{ title: tb('settings.title') }} />
      <Stack.Screen name="meals" options={{ title: t('screens.meals') }} />
      <Stack.Screen name="goals" options={{ title: t('screens.goals') }} />
      <Stack.Screen name="cycle" options={{ title: t('screens.cycle') }} />
      <Stack.Screen name="courses" options={{ title: t('screens.courses') }} />
      <Stack.Screen name="offline-maps" options={{ title: t('screens.offlineMapLab') }} />
      <Stack.Screen name="watch-music" options={{ title: t('screens.watchMusicLab') }} />
      <Stack.Screen name="advanced" options={{ title: t('screens.advanced') }} />
      <Stack.Screen name="log" options={{ title: t('screens.log') }} />
      <Stack.Screen name="about" options={{ headerShown: false }} />
      <Stack.Screen name="appearance" options={{ title: t('screens.appearance') }} />
      <Stack.Screen name="app-settings" options={{ headerShown: false }} />
      <Stack.Screen name="privacy" options={{ headerShown: false }} />
      <Stack.Screen name="health-monitoring" options={{ headerShown: false }} />
      <Stack.Screen name="connection-protection" options={{ headerShown: false }} />
    </Stack>
  );
}

const styles = StyleSheet.create({
  backBtn: { paddingRight: 16, paddingVertical: 6 },
});
