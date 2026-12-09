import * as Notifications from 'expo-notifications';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Image, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { BrandMark } from '@/components/BrandMark';
import { Button } from '@/components/Button';
import { Details } from '@/components/Details';
import { Field } from '@/components/Input';
import { KeyValue } from '@/components/KeyValue';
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
 * Direct Strava connection: configure personal free Strava API Client ID/Secret for OAuth + automatic uploads
 * (with an Auto-sync toggle), or use the in-app manual WebView upload without API credentials.
 */
export function StravaSection() {
  const { t } = useTranslation('settings');
  const { t: tg } = useTranslation('gear');
  const strava = useStrava();
  const { scheme } = useTheme();
  const connected = strava.settings.connectedAt !== null;
  const db = useSQLiteContext();

  const [clientIdDraft, setClientIdDraft] = useState<string | null>(null);
  const [clientSecretDraft, setClientSecretDraft] = useState<string | null>(null);
  const clientId = clientIdDraft ?? strava.clientId;
  const clientSecret = clientSecretDraft ?? strava.clientSecret;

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

  const canConnect = clientId.trim().length > 0 && clientSecret.trim().length > 0 && !strava.busy;

  return (
    <Section title="Strava" leading={<BrandMark brand="strava" size={32} />}>
      <AppText variant="caption" muted>
        {t('strava.intro')}
      </AppText>
      <Details title={t('strava.howTitle')}>{t('strava.how')}</Details>

      {strava.error ? <Notice tone="danger">{strava.error}</Notice> : null}

      {!connected ? (
        <>
          <Field
            label={t('strava.clientIdLabel')}
            placeholder={t('strava.clientIdPlaceholder')}
            value={clientId}
            onChangeText={setClientIdDraft}
            keyboardType="number-pad"
            autoCapitalize="none"
            autoCorrect={false}
          />
          <Field
            label={t('strava.clientSecretLabel')}
            placeholder={t('strava.clientSecretPlaceholder')}
            hint={t('strava.credentialsHint')}
            value={clientSecret}
            onChangeText={setClientSecretDraft}
            secureTextEntry
            autoCapitalize="none"
            autoCorrect={false}
          />
          <PressableScale
            accessibilityRole="button"
            accessibilityLabel={t('strava.connect')}
            accessibilityState={{ disabled: !canConnect, busy: strava.busy }}
            disabled={!canConnect}
            onPress={() => void strava.connect({ clientId, clientSecret })}
            style={[styles.connect, !canConnect && styles.dim]}>
            <Image source={CONNECT_BUTTON} style={BUTTON_SIZE} accessibilityIgnoresInvertColors />
          </PressableScale>
        </>
      ) : (
        <>
          {strava.athleteName || strava.settings.athleteId ? (
            <KeyValue
              icon="person-circle-outline"
              label={t('strava.athleteLabel')}
              value={strava.athleteName ?? String(strava.settings.athleteId)}
            />
          ) : null}
          <KeyValue
            icon="checkmark-circle"
            label={t('strava.connectedSince')}
            value={strava.settings.connectedAt ? formatDateTime(strava.settings.connectedAt) : null}
          />
          <SwitchRow
            label={t('strava.autoUpload')}
            hint={t('strava.autoUploadHint')}
            value={strava.settings.autoUpload}
            onValueChange={(on) => void strava.setAutoUpload(on)}
          />
          <SwitchRow
            label={t('strava.addDevice')}
            hint={t('strava.addDeviceHint')}
            value={strava.settings.addDevice}
            onValueChange={(on) => void strava.setAddDevice(on)}
          />
          <AppText variant="label">{tg('strava.gearAccess.title')}</AppText>
          <AppText variant="caption" muted>
            {strava.settings.gearScope ? tg('strava.gearAccess.on') : tg('strava.gearAccess.off')}
          </AppText>
          {!strava.settings.gearScope ? (
            <Button
              label={tg('strava.gearAccess.grant')}
              icon="key-outline"
              onPress={() => void strava.connect({ gear: true })}
              disabled={strava.busy}
              loading={strava.busy}
            />
          ) : null}
          <Button
            label={t('strava.disconnect')}
            variant="destructive"
            icon="unlink"
            onPress={() => void strava.disconnect()}
            disabled={strava.busy}
            loading={strava.busy}
          />
        </>
      )}

      {!connected && strava.settings.manualUpload && remind !== null ? (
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
  dim: { opacity: 0.5 },
  logo: { alignSelf: 'flex-start' },
  plate: { backgroundColor: '#FFFFFF', borderRadius: 6, paddingHorizontal: spacing.sm, paddingVertical: spacing.xs },
});
