import * as Linking from 'expo-linking';
import { useFocusEffect, useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { KeyValue } from '@/components/KeyValue';
import { Section } from '@/components/Screen';
import { Notice } from '@/components/States';
import { OPEN_IN_STACK } from '@/components/navigation';
import type { WorkoutRow } from '@/db/queries';
import { errorMessage } from '@/format';
import { fmtDate } from '@/i18n/format';
import { useCoros } from '@/state/CorosProvider';

import { CorosAuthError } from './client';
import { COROS_ACTIVITIES_URL, COROS_DEFAULT_ACTIVITIES_URL } from './constants';
import { clearCorosManualUpload, getCorosUpload, type CorosUploadRow } from './store';
import { sendWorkoutToCoros } from './upload';

/**
 * Direct and manual upload to COROS Training Hub (`t.coros.com/admin/views/activities`), shown directly below Strava
 * on the workout detail screen.
 */
export function CorosWorkoutSection({ workout }: { workout: WorkoutRow }) {
  const { t } = useTranslation('sharing');
  const db = useSQLiteContext();
  const router = useRouter();
  const coros = useCoros();
  const [row, setRow] = useState<CorosUploadRow | null>(null);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const activitiesUrl = COROS_ACTIVITIES_URL[coros.settings.region] ?? COROS_DEFAULT_ACTIVITIES_URL;
  const connected = coros.connected;
  const staleSession = !connected && coros.settings.connectedAt !== null && !coros.hasToken;

  useFocusEffect(
    useCallback(() => {
      let live = true;
      getCorosUpload(db, workout.start).then(
        (found) => {
          if (live) setRow(found);
        },
        () => {},
      );
      return () => {
        live = false;
      };
    }, [db, workout.start]),
  );

  const send = useCallback(async () => {
    setError(null);
    setSending(true);
    try {
      setRow(await sendWorkoutToCoros(db, workout.id));
    } catch (e) {
      if (e instanceof CorosAuthError) coros.markAuthExpired();
      setError(errorMessage(e));
      await coros.refresh().catch(() => {});
    } finally {
      setSending(false);
    }
  }, [db, workout.id, coros]);

  const unmark = useCallback(() => {
    setError(null);
    clearCorosManualUpload(db, workout.start).then(
      () => setRow((prev) => (prev?.status === 'manual' ? null : prev)),
      (e) => setError(errorMessage(e)),
    );
  }, [db, workout.start]);

  const done = row?.status === 'done';
  const manual = row?.status === 'manual';
  const failed = row?.status === 'failed';
  const openManual = () => router.push({ pathname: '/workouts/coros-upload', params: { id: String(workout.id) } });

  return (
    <Section title={t('coros.title')} icon="cloud-upload-outline" tint="workouts">
      {!connected ? (
        <>
          {staleSession ? (
            <Notice icon="warning-outline">{t('coros.sessionMissing')}</Notice>
          ) : (
            <AppText variant="caption" muted>
              {t('coros.connectHint')}
            </AppText>
          )}
          <Button label={t('coros.setUp')} variant="secondary" icon="link" onPress={() => router.push('/settings/coros', OPEN_IN_STACK)} />
          {manual ? (
            <>
              <KeyValue
                icon="checkmark-done-outline"
                label={t('coros.manual.status')}
                value={t('coros.manual.markedOn', { date: fmtDate(row.updatedAt, 'medium') })}
              />
              <Button label={t('coros.viewOn')} variant="secondary" icon="open-outline" onPress={() => void Linking.openURL(activitiesUrl)} />
              <Button label={t('coros.manual.unmark')} variant="ghost" icon="arrow-undo-outline" onPress={unmark} />
            </>
          ) : workout.complete ? (
            <>
              <Button label={t('coros.manual.action')} variant="secondary" icon="open-outline" onPress={openManual} />
              <AppText variant="caption" muted>
                {t('coros.manual.actionHint')}
              </AppText>
            </>
          ) : (
            <Notice>{t('coros.downloading')}</Notice>
          )}
          {error ? <Notice tone="danger">{error}</Notice> : null}
        </>
      ) : (
        <>
          <KeyValue
            icon="cloud-upload-outline"
            label={t('coros.status')}
            value={row ? t(`coros.statuses.${row.status}`) : t('coros.notSent')}
          />
          {done || manual ? (
            <Button label={t('coros.viewOn')} variant="secondary" icon="open-outline" onPress={() => void Linking.openURL(activitiesUrl)} />
          ) : null}
          {manual ? (
            <>
              <KeyValue
                icon="checkmark-done-outline"
                label={t('coros.manual.status')}
                value={t('coros.manual.markedOn', { date: fmtDate(row.updatedAt, 'medium') })}
              />
              <Button label={t('coros.manual.unmark')} variant="ghost" icon="arrow-undo-outline" onPress={unmark} />
            </>
          ) : null}
          {coros.authExpired ? (
            <>
              <Notice tone="danger" icon="warning-outline">{t('coros.sessionExpired')}</Notice>
              <Button label={t('coros.reconnect')} variant="secondary" icon="link" onPress={() => router.push('/settings/coros', OPEN_IN_STACK)} />
            </>
          ) : null}
          {failed && row?.error ? <Notice tone="danger">{row.error}</Notice> : null}
          {error ? <Notice tone="danger">{error}</Notice> : null}
          {!workout.complete ? <Notice>{t('coros.downloading')}</Notice> : null}
          {!done && !manual ? (
            <Button
              label={row?.status === 'processing' ? t('coros.check') : t('coros.send')}
              variant="primary"
              icon="cloud-upload"
              onPress={() => void send()}
              disabled={!workout.complete}
              loading={sending}
            />
          ) : null}
          {(failed || error !== null) && workout.complete ? (
            <Button label={t('coros.manual.action')} variant="secondary" icon="open-outline" onPress={openManual} />
          ) : null}
        </>
      )}
    </Section>
  );
}
