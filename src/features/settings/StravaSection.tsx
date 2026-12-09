import * as Notifications from 'expo-notifications';
import { useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Image, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { BrandMark } from '@/components/BrandMark';
import { Button } from '@/components/Button';
import { Details } from '@/components/Details';
import { KeyValue } from '@/components/KeyValue';
import { OPEN_IN_STACK } from '@/components/navigation';
import { PressableScale } from '@/components/PressableScale';
import { Section } from '@/components/Screen';
import { Notice } from '@/components/States';
import { SwitchRow } from '@/components/SwitchRow';
import { formatDateTime } from '@/format';
import { getManualReminder, setManualReminder } from '@/features/strava/manualReminder';
import { useStrava } from '@/state/StravaProvider';
import { spacing, useTheme } from '@/theme';

/* Strava's official artwork, unmodified (https://developers.strava.com/guidelines/): button 48 dp high, logo 437 x 37. */
const CONNECT_BUTTON = require('../../../assets/strava/connect-with-strava.png');
const COMPATIBLE_LOGO = require('../../../assets/strava/compatible-with-strava.png');
const BUTTON_SIZE = { width: 237, height: 48 } as const;
const LOGO_HEIGHT = 16;
const LOGO_SIZE = { width: (437 / 37) * LOGO_HEIGHT, height: LOGO_HEIGHT } as const;

/**
 * In-app Strava browser login connection: authenticates directly inside CoHealth's persistent WebView
 * so free Strava accounts can upload workout .fit files without needing a Client ID or Strava Premium.
 */
export function StravaSection() {
  const { t } = useTranslation('settings');
  const router = useRouter();
  const strava = useStrava();
  const { scheme } = useTheme();
  const db = useSQLiteContext();
  const webConnected = strava.webConnectedAt !== null || strava.settings.connectedAt !== null;
  const connectedSince = strava.webConnectedAt ?? strava.settings.connectedAt;

  // "Ready for Strava" after a workout (features/strava/manualReminder.ts); null until read.
  const [remind, setRemind] = useState<boolean | null>(null);
  useEffect(() => {
    let live = true;
    getManualReminder(db)
      .then((on) => live && setRemind(on))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [db]);
  const changeRemind = useCallback(
    async (on: boolean) => {
      setRemind(on);
      await setManualReminder(db, on);
      if (on) await Notifications.requestPermissionsAsync().catch(() => {});
    },
    [db],
  );

  return (
    <Section title="Strava" leading={<BrandMark brand="strava" size={32} />}>
      <AppText variant="caption" muted>
        {t('strava.intro')}
      </AppText>
      <Details title={t('strava.howTitle')}>{t('strava.how')}</Details>

      {strava.error ? <Notice tone="danger">{strava.error}</Notice> : null}

      {!webConnected ? (
        <PressableScale
          accessibilityRole="button"
          accessibilityLabel={t('strava.connect')}
          accessibilityState={{ busy: strava.busy }}
          disabled={strava.busy}
          onPress={() => router.push('/settings/strava-login', OPEN_IN_STACK)}
          style={styles.connect}>
          <Image source={CONNECT_BUTTON} style={BUTTON_SIZE} accessibilityIgnoresInvertColors />
        </PressableScale>
      ) : (
        <>
          <KeyValue
            icon="globe-outline"
            label={t('strava.webModeLabel')}
            value={t('strava.webModeValue')}
          />
          {connectedSince !== null ? (
            <KeyValue
              icon="checkmark-circle"
              label={t('strava.connectedSince')}
              value={formatDateTime(connectedSince)}
            />
          ) : null}
          <Button
            label={t('strava.openWebLogin')}
            variant="secondary"
            icon="open-outline"
            onPress={() => router.push('/settings/strava-login', OPEN_IN_STACK)}
            disabled={strava.busy}
          />
          <Button
            label={t('strava.disconnect')}
            variant="destructive"
            icon="unlink"
            onPress={() => void strava.disconnectWeb()}
            disabled={strava.busy}
            loading={strava.busy}
          />
        </>
      )}

      {remind !== null ? (
        <SwitchRow label={t('strava.remind')} hint={t('strava.remindHint')} value={remind} onValueChange={(on) => void changeRemind(on)} />
      ) : null}

      {/* The artwork has dark lettering, so on a dark card it sits on a white plate; the artwork itself stays unmodified. */}
      <View style={[styles.logo, scheme === 'dark' && styles.plate]}>
        <Image
          source={COMPATIBLE_LOGO}
          style={LOGO_SIZE}
          accessibilityLabel={t('strava.compatible')}
          accessibilityIgnoresInvertColors
        />
      </View>
      <Details>{t('strava.legal')}</Details>
    </Section>
  );
}

const styles = StyleSheet.create({
  connect: { alignSelf: 'flex-start', height: BUTTON_SIZE.height, marginVertical: spacing.xs },
  logo: { alignSelf: 'flex-start' },
  plate: { backgroundColor: '#FFFFFF', borderRadius: 6, paddingHorizontal: spacing.sm, paddingVertical: spacing.xs },
});
