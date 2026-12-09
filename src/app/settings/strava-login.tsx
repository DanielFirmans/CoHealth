import { useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { BackHandler, Platform, StyleSheet, View } from 'react-native';

import { StravaUploadWebView, type StravaUploadWebRef } from '../../../modules/strava-upload-web';
import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { ButtonRow } from '@/components/ButtonRow';
import { Notice } from '@/components/States';
import { useFloatingTabBarFootprint } from '@/components/useFloatingTabBarFootprint';
import { setManualReminder } from '@/features/strava/manualReminder';
import { isStravaLoggedInUrl, STRAVA_LOGIN_URL } from '@/features/strava/manualUpload';
import { useStrava } from '@/state/StravaProvider';
import { spacing, useTheme } from '@/theme';

/**
 * In-app Strava browser login screen. Cookies persist in the native WebView store so free Strava accounts can upload
 * workout .fit files directly inside CoHealth without needing a Strava API Client ID or Strava Premium.
 */
export default function StravaLoginScreen() {
  const { t } = useTranslation('settings');
  const { t: ts } = useTranslation('sharing');
  const { colors } = useTheme();
  const db = useSQLiteContext();
  const router = useRouter();
  const strava = useStrava();
  const bottom = useFloatingTabBarFootprint();

  const web = useRef<StravaUploadWebRef>(null);
  const marked = useRef(false);
  const [canGoBack, setCanGoBack] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [loggedIn, setLoggedIn] = useState(false);

  useEffect(() => {
    if (Platform.OS !== 'android' || !canGoBack) return undefined;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      web.current?.goBack().catch(() => {});
      return true;
    });
    return () => subscription.remove();
  }, [canGoBack]);

  const markConnectedOnce = () => {
    setLoggedIn(true);
    if (marked.current) return;
    marked.current = true;
    void strava.markWebConnected().catch(() => {});
    void setManualReminder(db, true).catch(() => {});
  };

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <View style={styles.top}>
        <AppText variant="caption" muted>
          {t('strava.loginBanner')}
        </AppText>
        {loggedIn || strava.webConnectedAt !== null ? (
          <Notice icon="checkmark-circle">{t('strava.loginSuccess')}</Notice>
        ) : null}
        {loadError !== null ? (
          <Notice
            tone="danger"
            action={{
              label: ts('strava.manual.retry'),
              onPress: () => {
                setLoadError(null);
                web.current?.reload().catch(() => {});
              },
            }}>
            {ts('strava.manual.loadError', { error: loadError })}
          </Notice>
        ) : null}
      </View>

      <StravaUploadWebView
        ref={web}
        style={[styles.web, { borderColor: colors.hairline }]}
        sourceUrl={STRAVA_LOGIN_URL}
        onNavigation={(event) => {
          setCanGoBack(event.nativeEvent.canGoBack);
          if (event.nativeEvent.loading) setLoadError(null);
          if (isStravaLoggedInUrl(event.nativeEvent.url)) {
            markConnectedOnce();
          }
        }}
        onLoadError={(event) => setLoadError(event.nativeEvent.description)}
      />

      <View style={[styles.bottom, { paddingBottom: bottom + spacing.sm }]}>
        <ButtonRow>
          <Button
            label={t('strava.loginReload')}
            variant="secondary"
            icon="refresh"
            onPress={() => {
              setLoadError(null);
              web.current?.reload().catch(() => {});
            }}
          />
          <Button
            label={t('strava.loginDone')}
            variant="primary"
            icon="checkmark"
            onPress={() => {
              markConnectedOnce();
              router.back();
            }}
          />
        </ButtonRow>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  top: { paddingHorizontal: spacing.md, paddingTop: spacing.sm, paddingBottom: spacing.sm, gap: spacing.xs },
  web: { flex: 1, borderTopWidth: StyleSheet.hairlineWidth, borderBottomWidth: StyleSheet.hairlineWidth },
  bottom: { paddingHorizontal: spacing.md, paddingTop: spacing.sm },
});
