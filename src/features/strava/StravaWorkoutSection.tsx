import { useFocusEffect, useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { StravaNotConnectedError, sendWorkoutToStrava } from '@/cloud/strava';
import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { KeyValue } from '@/components/KeyValue';
import { OPEN_IN_STACK } from '@/components/navigation';
import { Section } from '@/components/Screen';
import { Notice } from '@/components/States';
import type { WorkoutRow } from '@/db/queries';
import { getStravaUpload, type StravaUploadRow } from '@/db/strava';
import { clearManualUploadMark, getManualUploadMark } from '@/features/strava/manualStore';
import { ViewOnStrava } from '@/features/strava/StravaLink';
import { errorMessage } from '@/format';
import { fmtDate } from '@/i18n/format';
import { useStrava } from '@/state/StravaProvider';

/**
 * Strava workout card: supports direct in-app browser login/upload (for all free Strava accounts) and also preserves
 * status display for any legacy API-uploaded activities.
 */
export function StravaWorkoutSection({ workout }: { workout: WorkoutRow }) {
  const { t } = useTranslation('sharing');
  const db = useSQLiteContext();
  const router = useRouter();
  const strava = useStrava();
  const [row, setRow] = useState<StravaUploadRow | null>(null);
  const [markedAt, setMarkedAt] = useState<number | null>(null);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const apiConnected = strava.settings.connectedAt !== null;
  const webConnected = strava.webConnectedAt !== null;

  useFocusEffect(
    useCallback(() => {
      let live = true;
      getStravaUpload(db, workout.start).then(
        (found) => {
          if (live) setRow(found);
        },
        () => {},
      );
      getManualUploadMark(db, workout.start).then(
        (at) => {
          if (live) setMarkedAt(at);
        },
        () => {},
      );
      return () => {
        live = false;
      };
    }, [db, workout.start]),
  );

  const sendApi = useCallback(async () => {
    setError(null);
    setSending(true);
    try {
      setRow(await sendWorkoutToStrava(db, workout.id));
    } catch (e) {
      setError(e instanceof StravaNotConnectedError ? e.message : errorMessage(e));
      await strava.refresh().catch(() => {});
    } finally {
      setSending(false);
    }
  }, [db, workout.id, strava]);

  const openInAppUpload = useCallback(() => {
    router.push({ pathname: '/workouts/strava-upload', params: { id: String(workout.id), direct: '1' } }, OPEN_IN_STACK);
  }, [router, workout.id]);

  const unmark = useCallback(() => {
    clearManualUploadMark(db, workout.start).then(
      () => setMarkedAt(null),
      (e) => setError(errorMessage(e)),
    );
  }, [db, workout.start]);

  const apiDone = row?.status === 'done' && row.activityId !== null;

  return (
    <Section title={t('strava.title')} icon="share-social" tint="workouts">
      {apiDone ? (
        <>
          <KeyValue icon="cloud-upload-outline" label={t('strava.status')} value={t('strava.statuses.done')} />
          <ViewOnStrava activityId={row.activityId as number} />
        </>
      ) : null}

      {!apiDone && apiConnected ? (
        <>
          <KeyValue icon="cloud-upload-outline" label={t('strava.status')} value={row ? t(`strava.statuses.${row.status}`) : t('strava.notSent')} />
          {row && row.status !== 'done' && row.error ? <Notice tone="danger">{row.error}</Notice> : null}
          {error ? <Notice tone="danger">{error}</Notice> : null}
          {!workout.complete ? <Notice>{t('strava.downloading')}</Notice> : null}
          <Button
            label={row?.status === 'processing' ? t('strava.check') : t('strava.send')}
            variant="primary"
            icon="cloud-upload"
            onPress={() => void sendApi()}
            disabled={!workout.complete}
            loading={sending}
          />
          <Button label={t('strava.manual.action')} variant="secondary" icon="open-outline" onPress={openInAppUpload} disabled={!workout.complete} />
        </>
      ) : null}

      {!apiDone && !apiConnected ? (
        <>
          <KeyValue
            icon={markedAt !== null ? 'checkmark-done-outline' : 'cloud-upload-outline'}
            label={markedAt !== null ? t('strava.manual.status') : t('strava.status')}
            value={markedAt !== null ? t('strava.manual.markedOn', { date: fmtDate(markedAt, 'medium') }) : t('strava.notSent')}
          />
          {error ? <Notice tone="danger">{error}</Notice> : null}
          {!workout.complete ? <Notice>{t('strava.downloading')}</Notice> : null}
          {markedAt !== null ? (
            <Button label={t('strava.manual.unmark')} variant="ghost" icon="arrow-undo-outline" onPress={unmark} />
          ) : null}
          {webConnected ? (
            <Button
              label={t('strava.send')}
              variant="primary"
              icon="cloud-upload"
              onPress={openInAppUpload}
              disabled={!workout.complete}
            />
          ) : (
            <>
              <AppText variant="caption" muted>
                {t('strava.connectHint')}
              </AppText>
              <Button
                label={t('strava.manual.action')}
                variant="primary"
                icon="open-outline"
                onPress={openInAppUpload}
                disabled={!workout.complete}
              />
              <Button label={t('strava.setUp')} variant="secondary" icon="link" onPress={() => router.push('/settings/strava', OPEN_IN_STACK)} />
            </>
          )}
        </>
      ) : null}
    </Section>
  );
}
