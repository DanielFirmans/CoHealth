import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { OPEN_IN_STACK } from '@/components/navigation';
import { NavRow } from '@/components/NavRow';
import { Screen, Section } from '@/components/Screen';
import { useToast } from '@/components/Toast';
import { fmtDate } from '@/i18n';
import { aiRecipients } from '../aiPrivacy';
import { useAiSettings } from '../hooks';
import { aiRemoveProvider } from '../stores';
import type { ProviderId } from '../types';

type Confirm = { kind: 'own'; provider: ProviderId } | null;

/**
 * Settings, "AI and your data" (`/settings/ai-consent`): shows every BYOK AI provider this phone sends data to
 * and lets the user withdraw consent / delete stored API keys at any time.
 */
export function HostedConsentScreen() {
  const { t } = useTranslation('ai');
  const router = useRouter();
  const settings = useAiSettings();
  const { toast, show } = useToast();
  const [confirm, setConfirm] = useState<Confirm>(null);
  const recipients = aiRecipients(settings);
  const own = recipients.filter((r) => r.kind === 'own');
  const status = (at: number | null) => (at !== null ? t('privacy.allowed', { date: fmtDate(at, 'medium') }) : t('privacy.notAllowed'));

  const onConfirm = async () => {
    const current = confirm;
    setConfirm(null);
    if (!current) return;
    try {
      await aiRemoveProvider(current.provider);
      show(t('prefs.data.keyDeleted'));
    } catch {
      show(t('prefs.data.deleteFailed'));
    }
  };
  const confirmName = confirm?.kind === 'own' ? t(`provider.${confirm.provider}`) : '';

  return (
    <View style={styles.root}>
      <Screen>
        <AppText variant="caption" muted>
          {t('privacy.intro')}
        </AppText>

        <Section title={t('privacy.ownTitle')} icon="key" tint="link">
          {own.length === 0 ? (
            <NavRow icon="key-outline" title={t('privacy.ownNone')} onPress={() => router.push('/settings/ai-setup', OPEN_IN_STACK)} />
          ) : (
            own.map((r) =>
              r.kind === 'own' ? (
                <NavRow
                  key={r.provider}
                  icon="key-outline"
                  destructive
                  title={t('privacy.withdrawOwn')}
                  subtitle={`${t('privacy.ownTo', { provider: t(`provider.${r.provider}`), host: r.host })}. ${status(r.at)}`}
                  onPress={() => setConfirm({ kind: 'own', provider: r.provider })}
                />
              ) : null,
            )
          )}
        </Section>
      </Screen>
      {toast}
      <ConfirmDialog
        visible={confirm !== null}
        destructive
        title={t('prefs.data.deleteKeyTitle', { provider: confirmName })}
        message={t('prefs.data.deleteKeyMessage', { provider: confirmName })}
        confirmLabel={t('prefs.data.deleteKeyConfirm')}
        onCancel={() => setConfirm(null)}
        onConfirm={() => void onConfirm()}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
});
