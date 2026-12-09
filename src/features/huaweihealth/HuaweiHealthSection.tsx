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
import { formatDateTime } from '@/format';
import { useHuaweiHealth } from '@/state/HuaweiHealthProvider';

type ConnectMode = 'oauth' | 'token';

/** Direct on-device HUAWEI ID OAuth 2.0 + Manual Access Token connection and two-way Health Kit sync controls. */
export function HuaweiHealthSection() {
  const { t } = useTranslation('settings');
  const huawei = useHuaweiHealth();

  const [mode, setMode] = useState<ConnectMode>('oauth');
  const [clientIdDraft, setClientIdDraft] = useState<string | null>(null);
  const [clientSecretDraft, setClientSecretDraft] = useState<string | null>(null);
  const [redirectUriDraft, setRedirectUriDraft] = useState<string | null>(null);
  const [accessToken, setAccessToken] = useState('');
  const [manualClientIdDraft, setManualClientIdDraft] = useState<string | null>(null);
  const [displayName, setDisplayName] = useState('');

  const clientId = clientIdDraft ?? huawei.credentials.clientId;
  const clientSecret = clientSecretDraft ?? huawei.credentials.clientSecret;
  const redirectUri = redirectUriDraft ?? huawei.credentials.redirectUri;
  const manualClientId = manualClientIdDraft ?? huawei.credentials.clientId;

  const busyOrSyncing = huawei.busy || huawei.syncing;
  const canOAuth = clientId.trim().length > 0 && clientSecret.trim().length > 0 && !busyOrSyncing;
  const canManual = accessToken.trim().length > 0 && !busyOrSyncing;

  const submitManual = async () => {
    const ok = await huawei.connectManualToken({
      accessToken,
      clientId: manualClientId,
      displayName,
    });
    if (ok) setAccessToken('');
  };

  const lastPull = huawei.storedSync.last;
  const lastSyncMs = huawei.storedSync.lastSyncAt ?? (huawei.settings.lastSyncAt ? huawei.settings.lastSyncAt * 1000 : null);

  return (
    <Section title={t('screens.huaweiHealth')} icon="sync" tint="workouts">
      <AppText variant="caption" muted>
        {t('huaweiHealth.intro')}
      </AppText>
      <Details title={t('huaweiHealth.whatTitle')}>{t('huaweiHealth.what')}</Details>

      {huawei.error ? <Notice tone="danger">{huawei.error}</Notice> : null}

      {!huawei.connected ? (
        <>
          <Segmented
            value={mode}
            onChange={setMode}
            disabled={busyOrSyncing}
            options={[
              { value: 'oauth', label: t('huaweiHealth.modes.oauth') },
              { value: 'token', label: t('huaweiHealth.modes.token') },
            ]}
          />
          {mode === 'oauth' ? (
            <>
              <Field
                label={t('huaweiHealth.clientIdLabel')}
                placeholder={t('huaweiHealth.clientIdPlaceholder')}
                value={clientId}
                onChangeText={setClientIdDraft}
                keyboardType="number-pad"
                autoCapitalize="none"
                autoCorrect={false}
              />
              <Field
                label={t('huaweiHealth.clientSecretLabel')}
                placeholder={t('huaweiHealth.clientSecretPlaceholder')}
                value={clientSecret}
                onChangeText={setClientSecretDraft}
                secureTextEntry
                autoCapitalize="none"
                autoCorrect={false}
              />
              <Field
                label={t('huaweiHealth.redirectUriLabel')}
                placeholder={t('huaweiHealth.redirectUriPlaceholder')}
                hint={t('huaweiHealth.credentialsHint')}
                value={redirectUri}
                onChangeText={setRedirectUriDraft}
                autoCapitalize="none"
                autoCorrect={false}
              />
              <Button
                label={t('huaweiHealth.connect')}
                variant="primary"
                icon="log-in-outline"
                onPress={() => void huawei.connectOAuth({ clientId, clientSecret, redirectUri })}
                disabled={!canOAuth}
                loading={huawei.busy}
              />
            </>
          ) : (
            <>
              <Field
                label={t('huaweiHealth.accessTokenLabel')}
                placeholder={t('huaweiHealth.accessTokenPlaceholder')}
                hint={t('huaweiHealth.accessTokenHint')}
                value={accessToken}
                onChangeText={setAccessToken}
                secureTextEntry
                autoCapitalize="none"
                autoCorrect={false}
              />
              <Field
                label={t('huaweiHealth.manualClientIdLabel')}
                placeholder={t('huaweiHealth.clientIdPlaceholder')}
                value={manualClientId}
                onChangeText={setManualClientIdDraft}
                keyboardType="number-pad"
                autoCapitalize="none"
                autoCorrect={false}
              />
              <Field
                label={t('huaweiHealth.accountNameLabel')}
                placeholder={t('huaweiHealth.accountNamePlaceholder')}
                value={displayName}
                onChangeText={setDisplayName}
                autoCorrect={false}
              />
              <Button
                label={t('huaweiHealth.saveToken')}
                variant="primary"
                icon="key-outline"
                onPress={() => void submitManual()}
                disabled={!canManual}
                loading={huawei.busy}
              />
            </>
          )}
        </>
      ) : (
        <>
          <KeyValue
            icon="person-circle-outline"
            label={t('huaweiHealth.accountLabel')}
            value={
              huawei.session?.displayName ??
              (huawei.session?.mode === 'oauth' ? t('hub.account.huaweiModeOauth') : t('hub.account.huaweiModeToken'))
            }
          />
          <KeyValue
            icon="checkmark-circle"
            label={t('huaweiHealth.connectedSince')}
            value={huawei.session?.connectedAt ? formatDateTime(huawei.session.connectedAt) : null}
          />
          <KeyValue
            icon="time-outline"
            label={t('huaweiHealth.lastSync')}
            value={lastSyncMs ? formatDateTime(Math.floor(lastSyncMs / 1000)) : t('huaweiHealth.never')}
          />

          {huawei.lastResult || lastPull ? (
            <Notice icon="checkmark-done">
              {t('huaweiHealth.resultTwoWay', {
                workouts: huawei.lastResult?.workoutsAdded ?? lastPull?.workoutsAdded ?? 0,
                updated: huawei.lastResult?.workoutsUpdated ?? lastPull?.workoutsUpdated ?? 0,
                minutes: huawei.lastResult?.minutesWritten ?? lastPull?.minutesWritten ?? 0,
                days: huawei.lastResult?.dayTotalsAdded ?? lastPull?.dayTotalsAdded ?? 0,
                pushed: huawei.lastResult?.workoutsPushed ?? lastPull?.workoutsPushed ?? huawei.settings.lastPushedWorkouts,
                pushedSteps: huawei.lastResult?.stepsPushed ?? lastPull?.stepsPushed ?? huawei.settings.lastPushedSteps,
              })}
            </Notice>
          ) : null}

          <SwitchRow
            label={t('huaweiHealth.autoSync')}
            hint={t('huaweiHealth.autoSyncHint')}
            value={huawei.settings.autoSync}
            onValueChange={(on) => void huawei.setAutoSync(on)}
          />
          <SwitchRow
            label={t('huaweiHealth.pushSteps')}
            hint={t('huaweiHealth.pushStepsHint')}
            value={huawei.settings.pushSteps}
            onValueChange={(on) => void huawei.setPushSteps(on)}
          />

          {huawei.syncing ? (
            <>
              <Notice icon="sync">{t('huaweiHealth.syncing', { percent: Math.round(huawei.progress * 100) })}</Notice>
              <Button label={t('huaweiHealth.cancel')} variant="secondary" icon="close" onPress={huawei.cancelSync} />
            </>
          ) : (
            <Button
              label={t('huaweiHealth.syncNow')}
              variant="primary"
              icon="sync"
              onPress={() => void huawei.syncNow()}
              disabled={busyOrSyncing}
              loading={huawei.syncing}
            />
          )}

          <Button
            label={t('huaweiHealth.disconnect')}
            variant="destructive"
            icon="unlink"
            onPress={() => void huawei.disconnect()}
            disabled={busyOrSyncing}
          />
          <AppText variant="caption" muted>
            {t('huaweiHealth.disconnectHint')}
          </AppText>
        </>
      )}
    </Section>
  );
}
