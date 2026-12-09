import { useRouter, type Href } from 'expo-router';
import { useMemo, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Platform, SectionList, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { IconChip, type IconName } from '@/components/IconChip';
import { Input } from '@/components/Input';
import { groupedRowStyle, NavRow } from '@/components/NavRow';
import { PageHeader, useContentPadding } from '@/components/Screen';
import { useByokAccess } from '@/features/ai/hooks';
import { joyoAiDestination, OPEN_JOYO_AI } from '@/features/ai/open';
import { hubStatusLine } from '@/features/ai/ui/status';
import { useCoachAccess } from '@/features/coach/useCoachAccess';
import { GpsAssistNotice } from '@/features/device/GpsAssistNotice';
import { linkLabel } from '@/features/device/linkState';
import { showsWatchUi } from '@/features/device/presence';
import { shownName } from '@/features/device/shownName';
import { useWatchPresence } from '@/features/device/useWatchPresence';
import { activeWatchName } from '@/features/device/watchName';
import { useFeatureToggles } from '@/features/settings/featureToggles';
import { searchSettings } from '@/features/settings/search/searchSettings';
import type { SettingsScreenEntry } from '@/features/settings/search/settingsIndex';
import { HEALTH_STORE } from '@/features/sources/store';
import { formatDateTime } from '@/format';
import { t as tOther, useLocale } from '@/i18n';
import { useHuaweiHealth } from '@/state/HuaweiHealthProvider';
import { useOnboarding } from '@/state/OnboardingProvider';
import { useWatch } from '@/state/WatchProvider';
import { spacing, useTheme, type Tint } from '@/theme';

interface HubRow {
  key: string;
  title: string;
  subtitle?: string;
  value?: string;
  icon?: IconName;
  tint?: Tint;
  leading?: ReactNode;
  onPress: () => void;
}

interface HubGroup {
  title?: string;
  data: readonly HubRow[];
}

export default function SettingsScreen() {
  const { t } = useTranslation('settings');
  const theme = useTheme();
  const { colors } = theme;
  const router = useRouter();
  const padding = useContentPadding(true);
  const guide = useOnboarding();
  const huawei = useHuaweiHealth();
  const { coachEnabled, aiEnabled } = useFeatureToggles();
  const { t: ta } = useTranslation('ai');
  const ai = useByokAccess();
  const coachAccess = useCoachAccess();
  const presence = useWatchPresence();
  const { device, linkState, watches } = useWatch();
  const locale = useLocale();
  const [query, setQuery] = useState('');

  // Until the database has been read (null) the watch rows stay, so the list does not jump when it answers.
  const withWatch = presence === null || showsWatchUi(presence);
  const go = (href: Href) => () => router.push(href);
  const openJoyoAi = () => router.navigate(joyoAiDestination({ settings: ai.settings, access: ai.access, coachAccess }), OPEN_JOYO_AI);

  const watchGroup: HubGroup = {
    data: [
      {
        key: 'watch',
        title: t('hub.groups.watch'),
        subtitle: device ? `${shownName(activeWatchName(device, watches))} · ${linkLabel(linkState)}` : t('hub.watchRow.none'),
        icon: 'watch',
        onPress: go('/watch'),
      },
    ],
  };

  const watchSettingsGroup: HubGroup = {
    title: t('hub.groups.watchSettings'),
    data: withWatch
      ? [
          { key: 'sync', title: t('screens.sync'), icon: 'sync', onPress: go('/settings/sync') },
          { key: 'notifications', title: t('screens.notifications'), icon: 'notifications', onPress: go('/settings/notifications') },
          { key: 'weather', title: t('screens.weather'), icon: 'partly-sunny', onPress: go('/settings/weather') },
          { key: 'safety', title: t('screens.safety'), icon: 'shield-checkmark', tint: 'heart', onPress: go('/settings/safety') },
        ]
      : [],
  };

  const coachGroup: HubGroup = {
    title: t('hub.groups.coach'),
    data: [
      ...(coachEnabled
        ? [{ key: 'coach', title: t('screens.coach'), subtitle: t('hub.coach'), icon: 'flash' as const, tint: 'workouts' as const, onPress: go('/coach') }]
        : []),
      ...(aiEnabled
        ? [
            {
              key: 'joyo-ai',
              title: t('screens.joyoAi'),
              subtitle: hubStatusLine({ settings: ai.settings, access: ai.access, coachAccess }, ta),
              icon: 'chatbubbles' as const,
              tint: 'link' as const,
              onPress: () => openJoyoAi(),
            },
            {
              key: 'ai-privacy',
              title: ta('screens.consent'),
              subtitle: ta('privacy.hubSubtitle'),
              icon: 'shield-checkmark' as const,
              tint: 'link' as const,
              onPress: go('/settings/ai-consent'),
            },
          ]
        : []),
    ],
  };

  const bodyGroup: HubGroup = {
    title: t('hub.groups.body'),
    data: [
      { key: 'profile', title: t('screens.profile'), icon: 'person', onPress: go('/settings/profile') },
      { key: 'scale', title: t('screens.scale'), icon: 'scale-outline', onPress: go('/settings/scale') },
      { key: 'thermometer', title: t('screens.thermometer'), icon: 'thermometer-outline', onPress: go('/settings/thermometer') },
      { key: 'cycling', title: tOther('cycling:settings.title'), icon: 'bicycle', onPress: go('/settings/cycling') },
      { key: 'hr-zones', title: t('screens.hrZones'), icon: 'pulse', tint: 'heart', onPress: go('/settings/hr-zones') },
      ...(withWatch ? [{ key: 'goals', title: t('screens.goals'), icon: 'flag' as const, onPress: go('/settings/goals') }] : []),
      { key: 'cycle', title: t('screens.cycle'), icon: 'calendar', tint: 'heart', onPress: go('/settings/cycle') },
      { key: 'gear', title: t('screens.gear'), icon: 'footsteps', tint: 'workouts', onPress: go('/settings/gear') },
    ],
  };

  const connectionsGroup: HubGroup = {
    title: t('hub.groups.connections'),
    data: [
      {
        key: 'sources',
        title: t('sources.title'),
        subtitle: t('sources.entrySubtitle', { store: HEALTH_STORE }),
        icon: 'swap-horizontal',
        tint: 'link',
        onPress: go('/settings/sources'),
      },
      { key: 'import', title: t('screens.importAll'), icon: 'cloud-download', tint: 'heart', onPress: go('/settings/import') },
    ],
  };

  const appGroup: HubGroup = {
    title: t('hub.groups.app'),
    data: [
      { key: 'appearance', title: t('screens.appearance'), icon: 'color-palette', onPress: go('/settings/appearance') },
      ...(withWatch
        ? [{ key: 'home-cards', title: t('screens.homeCards'), icon: 'albums' as const, onPress: go('/home-cards') }]
        : []),
      { key: 'guide', title: t('index.rows.guide.title'), icon: 'compass', onPress: () => guide.open() },
      { key: 'advanced', title: t('screens.advanced'), icon: 'information-circle', onPress: go('/settings/advanced') },
    ],
  };

  const lastSyncMs = huawei.storedSync.lastSyncAt ?? (huawei.settings.lastSyncAt ? huawei.settings.lastSyncAt * 1000 : null);
  const modeLabel = huawei.session?.mode === 'oauth' ? t('hub.account.huaweiModeOauth') : t('hub.account.huaweiModeToken');
  const accountTitle = huawei.connected
    ? (huawei.session?.displayName ?? t('hub.account.huaweiConnected'))
    : t('hub.account.signedOut');
  const accountSubtitle = huawei.connected
    ? lastSyncMs
      ? t('hub.account.lastSync', { mode: modeLabel, time: formatDateTime(Math.floor(lastSyncMs / 1000)) })
      : modeLabel
    : t('hub.account.signedOutHint');

  const accountSummaryGroup: HubGroup = {
    data: [
      {
        key: 'account',
        title: accountTitle,
        subtitle: accountSubtitle,
        leading: <IconChip icon={huawei.connected ? 'person-circle' : 'person'} tint={huawei.connected ? 'workouts' : undefined} size="lg" />,
        onPress: go('/settings/akun'),
      },
    ],
  };

  const groups = [
    accountSummaryGroup,
    coachGroup,
    bodyGroup,
    watchGroup,
    watchSettingsGroup,
    connectionsGroup,
    appGroup,
  ].filter((group) => group.data.length > 0);

  const open = (entry: SettingsScreenEntry) => {
    switch (entry.action) {
      case 'guide':
        return guide.open();
      case 'joyoAi':
        return openJoyoAi();
      default:
        if (entry.href) router.push(entry.href as Href);
    }
  };

  const searching = query.trim().length > 0;
  const results = useMemo(
    () =>
      searching
        ? searchSettings(query, {
            locale,
            os: Platform.OS === 'ios' ? 'ios' : 'android',
            withWatch,
            signedIn: huawei.connected,
            coachEnabled,
            aiEnabled,
          })
        : [],
    [searching, query, locale, withWatch, huawei.connected, coachEnabled, aiEnabled],
  );
  const resultGroup: HubGroup = {
    data: results.map((result) => ({
      key: result.key,
      title: result.title,
      subtitle: result.subtitle,
      icon: result.entry.icon,
      tint: result.entry.tint,
      onPress: () => open(result.entry),
    })),
  };

  return (
    <SectionList
      sections={searching ? (results.length > 0 ? [resultGroup] : []) : groups}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
      keyExtractor={(row) => row.key}
      style={{ backgroundColor: colors.background }}
      contentContainerStyle={padding}
      stickySectionHeadersEnabled={false}
      showsVerticalScrollIndicator={false}
      ListHeaderComponent={
        <View style={styles.header}>
          <PageHeader title={t('index.title')} />
          <Input
            icon="search"
            value={query}
            onChangeText={setQuery}
            placeholder={t('hub.search.placeholder')}
            accessibilityLabel={t('hub.search.placeholder')}
            autoCorrect={false}
            autoCapitalize="none"
            returnKeyType="search"
            clearButtonMode="while-editing"
          />
          {searching ? null : <GpsAssistNotice />}
          {searching && results.length === 0 ? (
            <AppText muted style={styles.empty}>
              {t('hub.search.empty', { query: query.trim() })}
            </AppText>
          ) : null}
        </View>
      }
      renderSectionHeader={({ section }) =>
        section.title ? (
          <AppText variant="heading" accessibilityRole="header" style={styles.groupTitle}>
            {section.title}
          </AppText>
        ) : (
          <View style={styles.groupGap} />
        )
      }
      renderItem={({ item, index, section }) => (
        <NavRow
          icon={item.icon}
          tint={item.tint}
          leading={item.leading}
          title={item.title}
          subtitle={item.subtitle}
          value={item.value}
          onPress={item.onPress}
          style={groupedRowStyle(theme, index, section.data.length)}
        />
      )}
    />
  );
}

const styles = StyleSheet.create({
  header: { gap: spacing.sm },
  groupTitle: { paddingTop: spacing.lg, paddingBottom: spacing.sm },
  groupGap: { height: spacing.lg },
  empty: { paddingTop: spacing.lg },
});
