import { useFocusEffect, useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { KeyValue } from '@/components/KeyValue';
import { OPEN_IN_STACK } from '@/components/navigation';
import { Section } from '@/components/Screen';
import { Notice } from '@/components/States';
import type { WorkoutRow } from '@/db/queries';
import { errorMessage } from '@/format';
import { fmtDate } from '@/i18n/format';
import { useHuaweiHealth } from '@/state/HuaweiHealthProvider';

import { isHuaweiOriginSource } from './push';
import { getHuaweiUpload, type HuaweiUploadRow } from './store';

/** Huawei Health Kit cloud push status & one-tap send action on the Workout Detail screen. */
export function HuaweiWorkoutSection({
  workout,
  summarySource,
}: {
  workout: WorkoutRow;
  summarySource?: string;
}) {
  const { t } = useTranslation('sharing');
  const db = useSQLiteContext();
  const router = useRouter();
  const huawei = useHuaweiHealth();

  const [row, setRow] = useState<HuaweiUploadRow | null>(null);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fromHuawei = isHuaweiOriginSource(workout.imported, summarySource);

  useFocusEffect(
    useCallback(() => {
      let live = true;
      getHuaweiUpload(db, workout.start).then(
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
      setRow(await huawei.pushWorkout(workout.id));
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setSending(false);
    }
  }, [huawei, workout.id]);

  const done = row?.status === 'done';
  const failed = row?.status === 'failed';

  return (
    <Section title={t('huaweiHealth.title')} icon="cloud-outline" tint="workouts">
      {fromHuawei ? (
        <KeyValue icon="checkmark-circle" label={t('huaweiHealth.status')} value={t('huaweiHealth.fromHuawei')} />
      ) : !huawei.connected ? (
        <>
          <AppText variant="caption" muted>
            {t('huaweiHealth.connectHint')}
          </AppText>
          <Button
            label={t('huaweiHealth.setUp')}
            variant="secondary"
            icon="link"
            onPress={() => router.push('/settings/akun', OPEN_IN_STACK)}
          />
        </>
      ) : (
        <>
          {done ? (
            <KeyValue
              icon="checkmark-circle"
              label={t('huaweiHealth.status')}
              value={t('huaweiHealth.syncedOn', { date: fmtDate(row.updatedAt, 'medium') })}
            />
          ) : null}
          {failed ? (
            <Notice tone="danger">{row.error ?? t('huaweiHealth.failed')}</Notice>
          ) : null}
          {error ? <Notice tone="danger">{error}</Notice> : null}
          {!workout.complete ? (
            <Notice icon="hourglass-outline">{t('huaweiHealth.downloading')}</Notice>
          ) : (
            <Button
              label={done ? t('huaweiHealth.resend') : t('huaweiHealth.sendNow')}
              variant={done ? 'secondary' : 'primary'}
              icon="cloud-upload-outline"
              disabled={sending}
              loading={sending}
              onPress={() => void send()}
            />
          )}
        </>
      )}
    </Section>
  );
}
