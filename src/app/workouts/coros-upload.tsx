import * as Linking from 'expo-linking';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Platform, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { KeyValue } from '@/components/KeyValue';
import { Screen } from '@/components/Screen';
import { Notice } from '@/components/States';
import { OPEN_IN_STACK } from '@/components/navigation';
import { CorosAuthError } from '@/features/coros/client';
import { COROS_ACTIVITIES_URL, COROS_DEFAULT_ACTIVITIES_URL } from '@/features/coros/constants';
import { getCorosUpload, markCorosManualUpload, type CorosUploadRow } from '@/features/coros/store';
import { sendWorkoutToCoros, writeCorosManualFile, type WrittenCorosFile } from '@/features/coros/upload';
import { deviceExportIo } from '@/features/export/exportWorkoutFile';
import { EXPORT_MIME, saveFlow } from '@/features/export/workoutExport';
import { errorMessage } from '@/format';
import { fmtDate } from '@/i18n/format';
import { useCoros } from '@/state/CorosProvider';
import { spacing } from '@/theme';

/**
 * Direct and manual upload screen for COROS Training Hub (`t.coros.com/admin/views/activities`).
 * When connected, sends the `.fit` file directly from the phone; otherwise saves it and opens COROS Training Hub in the browser.
 */
export default function CorosUploadScreen() {
  const { t } = useTranslation('sharing');
  const db = useSQLiteContext();
  const router = useRouter();
  const coros = useCoros();
  const { id } = useLocalSearchParams<{ id: string }>();
  const workoutId = Number(id);

  const [written, setWritten] = useState<WrittenCorosFile | null>(null);
  const [building, setBuilding] = useState(true);
  const [buildError, setBuildError] = useState<string | null>(null);
  const [row, setRow] = useState<CorosUploadRow | null>(null);
  const [browserHint, setBrowserHint] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [busy, setBusy] = useState<'direct' | 'browser' | 'mark' | null>(null);

  const activitiesUrl = COROS_ACTIVITIES_URL[coros.settings.region] ?? COROS_DEFAULT_ACTIVITIES_URL;

  useEffect(() => {
    let live = true;
    writeCorosManualFile(db, workoutId)
      .then(async (out) => {
        if (!live) return;
        setWritten(out);
        const existing = await getCorosUpload(db, out.workoutStart);
        if (live) setRow(existing);
      })
      .catch((e) => {
        if (live) setBuildError(errorMessage(e));
      })
      .finally(() => {
        if (live) setBuilding(false);
      });
    return () => {
      live = false;
    };
  }, [db, workoutId]);

  const sendDirect = useCallback(async () => {
    setActionError(null);
    setBusy('direct');
    try {
      const saved = await sendWorkoutToCoros(db, workoutId);
      setRow(saved);
    } catch (e) {
      if (e instanceof CorosAuthError) coros.markAuthExpired();
      setActionError(errorMessage(e));
      await coros.refresh().catch(() => {});
    } finally {
      setBusy(null);
    }
  }, [db, workoutId, coros]);

  const openInBrowser = useCallback(async () => {
    if (!written) return;
    setActionError(null);
    setBusy('browser');
    try {
      if (saveFlow(Platform.OS) === 'folder') {
        const folder = await deviceExportIo.saveToFolder(written.name, EXPORT_MIME.fit, written.bytes, false);
        if (folder === null) return;
      } else {
        await deviceExportIo.share(written.uri, EXPORT_MIME.fit, written.name);
      }
      setBrowserHint(t('coros.manual.browserHint', { file: written.name }));
      await Linking.openURL(activitiesUrl);
    } catch (e) {
      setActionError(errorMessage(e));
    } finally {
      setBusy(null);
    }
  }, [written, t, activitiesUrl]);

  const markDone = useCallback(async () => {
    if (!written) return;
    setActionError(null);
    setBusy('mark');
    try {
      setRow(await markCorosManualUpload(db, written.workoutStart));
      router.back();
    } catch (e) {
      setActionError(errorMessage(e));
      setBusy(null);
    }
  }, [db, written, router]);

  return (
    <Screen>
      <View style={styles.content}>
        <AppText variant="body">{t('coros.manual.lead')}</AppText>
        {building ? (
          <AppText variant="caption" muted>
            {t('coros.manual.preparing')}
          </AppText>
        ) : null}
        {buildError !== null ? <Notice tone="danger">{buildError}</Notice> : null}
        {browserHint !== null ? <Notice icon="information-circle">{browserHint}</Notice> : null}
        {actionError !== null ? <Notice tone="danger">{actionError}</Notice> : null}
        {row ? (
          <KeyValue
            icon="cloud-upload-outline"
            label={t('coros.status')}
            value={
              row.status === 'manual'
                ? t('coros.manual.markedOn', { date: fmtDate(row.updatedAt, 'medium') })
                : t(`coros.statuses.${row.status}`)
            }
          />
        ) : null}
        {coros.authExpired ? (
          <>
            <Notice tone="danger" icon="warning-outline">{t('coros.sessionExpired')}</Notice>
            <Button label={t('coros.reconnect')} variant="secondary" icon="link" onPress={() => router.push('/settings/coros', OPEN_IN_STACK)} disabled={busy !== null} />
          </>
        ) : null}
        {row?.status === 'failed' && row.error ? <Notice tone="danger">{row.error}</Notice> : null}

        {coros.connected ? (
          <Button
            label={row?.status === 'processing' ? t('coros.check') : t('coros.send')}
            variant="primary"
            icon="cloud-upload"
            onPress={() => void sendDirect()}
            disabled={building || buildError !== null || busy !== null || row?.status === 'done'}
            loading={busy === 'direct'}
          />
        ) : (
          <Button
            label={t('coros.setUp')}
            variant="secondary"
            icon="link"
            onPress={() => router.push('/settings/coros', OPEN_IN_STACK)}
            disabled={busy !== null}
          />
        )}

        <Button
          label={t('coros.manual.openBrowser')}
          variant={coros.connected ? 'secondary' : 'primary'}
          icon="open-outline"
          onPress={() => void openInBrowser()}
          disabled={!written || busy !== null}
          loading={busy === 'browser'}
        />

        {row?.status === 'done' || row?.status === 'manual' ? (
          <Button
            label={t('coros.viewOn')}
            variant="secondary"
            icon="open-outline"
            onPress={() => void Linking.openURL(activitiesUrl)}
            disabled={busy !== null}
          />
        ) : null}

        <Button
          label={t('coros.manual.markDone')}
          variant="secondary"
          icon="checkmark-done"
          onPress={() => void markDone()}
          disabled={!written || busy !== null}
          loading={busy === 'mark'}
        />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { gap: spacing.sm },
});
