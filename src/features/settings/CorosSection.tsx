import * as Linking from 'expo-linking';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { Details } from '@/components/Details';
import { Field } from '@/components/Input';
import { KeyValue } from '@/components/KeyValue';
import { Section } from '@/components/Screen';
import { Segmented } from '@/components/Segmented';
import { Notice } from '@/components/States';
import { SwitchRow } from '@/components/SwitchRow';
import { COROS_ACTIVITIES_URL, COROS_DEFAULT_ACTIVITIES_URL, type CorosRegion } from '@/features/coros/constants';
import { formatDateTime } from '@/format';
import { useCoros } from '@/state/CorosProvider';

type ConnectMode = 'credentials' | 'token';

/**
 * Settings section for connecting a COROS Training Hub account (`t.coros.com/admin/views/activities`).
 * Only the session token is persisted on-device in SecureStore; passwords are never stored.
 */
export function CorosSection() {
  const { t } = useTranslation('settings');
  const coros = useCoros();
  const [mode, setMode] = useState<ConnectMode>('credentials');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [token, setToken] = useState('');
  const [region, setRegion] = useState<CorosRegion>(coros.settings.region);

  const staleSession = !coros.connected && coros.settings.connectedAt !== null && !coros.hasToken;

  const submitCredentials = async () => {
    const ok = await coros.connectWithCredentials(email, password);
    if (ok) setPassword('');
  };

  const submitToken = async () => {
    const ok = await coros.connectWithToken(token, region);
    if (ok) setToken('');
  };

  return (
    <Section title={t('screens.coros')} icon="cloud-upload-outline" tint="workouts">
      <AppText variant="caption" muted>
        {t('coros.intro')}
      </AppText>
      <Details title={t('coros.howTitle')}>{t('coros.how')}</Details>

      {staleSession ? <Notice icon="warning-outline">{t('coros.sessionMissing')}</Notice> : null}
      {coros.error ? <Notice tone="danger">{coros.error}</Notice> : null}

      {!coros.connected ? (
        <>
          <Segmented
            value={mode}
            onChange={setMode}
            disabled={coros.busy}
            options={[
              { value: 'credentials', label: t('coros.modes.credentials') },
              { value: 'token', label: t('coros.modes.token') },
            ]}
          />
          {mode === 'credentials' ? (
            <>
              <Field
                label={t('coros.emailLabel')}
                placeholder={t('coros.emailPlaceholder')}
                value={email}
                onChangeText={setEmail}
                keyboardType="email-address"
                autoCapitalize="none"
                autoCorrect={false}
                textContentType="emailAddress"
              />
              <Field
                label={t('coros.passwordLabel')}
                placeholder={t('coros.passwordPlaceholder')}
                value={password}
                onChangeText={setPassword}
                secureTextEntry
                autoCapitalize="none"
                autoCorrect={false}
                textContentType="password"
              />
              <Button
                label={t('coros.connect')}
                variant="primary"
                icon="log-in-outline"
                disabled={!email.trim() || !password || coros.busy}
                loading={coros.busy}
                onPress={() => void submitCredentials()}
              />
            </>
          ) : (
            <>
              <AppText variant="label" muted>
                {t('coros.regionLabel')}
              </AppText>
              <Segmented
                value={region}
                onChange={setRegion}
                disabled={coros.busy}
                options={[
                  { value: 'en', label: t('coros.regions.en') },
                  { value: 'eu', label: t('coros.regions.eu') },
                  { value: 'cn', label: t('coros.regions.cn') },
                  { value: 'sg', label: t('coros.regions.sg') },
                ]}
              />
              <Field
                label={t('coros.tokenLabel')}
                placeholder={t('coros.tokenPlaceholder')}
                hint={t('coros.tokenHint')}
                value={token}
                onChangeText={setToken}
                autoCapitalize="none"
                autoCorrect={false}
              />
              <Button
                label={t('coros.connectToken')}
                variant="primary"
                icon="key-outline"
                disabled={!token.trim() || coros.busy}
                loading={coros.busy}
                onPress={() => void submitToken()}
              />
            </>
          )}
          <Button
            label={t('coros.openHub')}
            variant="secondary"
            icon="open-outline"
            onPress={() => void Linking.openURL(COROS_DEFAULT_ACTIVITIES_URL)}
          />
        </>
      ) : (
        <>
          <KeyValue
            icon="person-circle-outline"
            label={t('coros.accountLabel')}
            value={coros.settings.email ?? coros.settings.nickname ?? coros.settings.userId}
          />
          <KeyValue
            icon="globe-outline"
            label={t('coros.regionLabel')}
            value={t(`coros.regions.${coros.settings.region}`)}
          />
          <KeyValue
            icon="checkmark-circle"
            label={t('coros.connectedSince')}
            value={coros.settings.connectedAt ? formatDateTime(coros.settings.connectedAt) : null}
          />
          <SwitchRow
            label={t('coros.autoUpload')}
            hint={t('coros.autoUploadHint')}
            value={coros.settings.autoUpload}
            onValueChange={(on) => void coros.setAutoUpload(on)}
          />
          <Button
            label={t('coros.openHub')}
            variant="secondary"
            icon="open-outline"
            onPress={() => void Linking.openURL(COROS_ACTIVITIES_URL[coros.settings.region])}
          />
          <Button
            label={t('coros.disconnect')}
            variant="destructive"
            icon="unlink"
            onPress={() => void coros.disconnect()}
            disabled={coros.busy}
            loading={coros.busy}
          />
        </>
      )}

      <Details title={t('coros.legalTitle')}>{t('coros.legal')}</Details>
    </Section>
  );
}
