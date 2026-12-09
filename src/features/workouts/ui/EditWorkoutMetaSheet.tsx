import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { Input } from '@/components/Input';
import { PressableScale } from '@/components/PressableScale';
import { spacing, useTheme } from '@/theme';

import { WORKOUT_TAG_PRESETS } from '../metaStore';

interface Props {
  visible: boolean;
  defaultTitle: string;
  initialTitle: string | null;
  initialTag: string | null;
  onClose: () => void;
  onSave: (meta: { title: string | null; tag: string | null }) => Promise<void> | void;
}

function EditWorkoutMetaForm({
  defaultTitle,
  initialTitle,
  initialTag,
  onClose,
  onSave,
}: Omit<Props, 'visible'>) {
  const { t } = useTranslation(['workouts', 'common']);
  const { colors, radius } = useTheme();
  const insets = useSafeAreaInsets();
  const [title, setTitle] = useState(initialTitle ?? '');
  const [tag, setTag] = useState(initialTag ?? '');
  const [saving, setSaving] = useState(false);

  const handleSave = async () => {
    setSaving(true);
    try {
      await onSave({ title: title.trim() || null, tag: tag.trim() || null });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.root}>
      <Pressable accessibilityRole="button" accessibilityLabel={t('common:actions.cancel')} style={styles.backdrop} onPress={onClose} />
      <View
        style={[
          styles.sheet,
          {
            backgroundColor: colors.card,
            borderTopColor: colors.hairline,
            borderTopLeftRadius: radius.card,
            borderTopRightRadius: radius.card,
            paddingBottom: Math.max(insets.bottom, spacing.md),
          },
        ]}
      >
        <View style={styles.header}>
          <AppText variant="heading" style={styles.headerTitle}>
            {t('workouts:meta.editTitle')}
          </AppText>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('common:actions.cancel')}
            onPress={onClose}
            hitSlop={8}
            style={styles.closeBtn}
          >
            <Ionicons name="close" size={22} color={colors.mutedForeground} />
          </Pressable>
        </View>

        <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} contentContainerStyle={styles.body}>
          <View style={styles.field}>
            <AppText variant="label" muted>
              {t('workouts:meta.titleLabel')}
            </AppText>
            <Input
              icon="create-outline"
              value={title}
              onChangeText={setTitle}
              placeholder={defaultTitle || t('workouts:meta.titlePlaceholder')}
              maxLength={80}
              clearButtonMode="while-editing"
              returnKeyType="done"
            />
          </View>

          <View style={styles.field}>
            <AppText variant="label" muted>
              {t('workouts:meta.tagLabel')}
            </AppText>
            <View style={styles.chips}>
              {WORKOUT_TAG_PRESETS.map((preset) => {
                const active = tag.trim() === preset;
                return (
                  <PressableScale
                    key={preset}
                    accessibilityRole="button"
                    accessibilityState={{ selected: active }}
                    onPress={() => setTag(active ? '' : preset)}
                    style={[
                      styles.chip,
                      {
                        backgroundColor: active ? colors.workouts : colors.muted,
                        borderColor: active ? colors.workouts : colors.hairline,
                      },
                    ]}
                  >
                    <Ionicons
                      name="pricetag"
                      size={13}
                      color={active ? colors.card : colors.workoutsText}
                    />
                    <AppText variant="caption" color={active ? colors.card : colors.foreground} style={styles.chipText}>
                      {t(`workouts:meta.tags.${preset}`)}
                    </AppText>
                  </PressableScale>
                );
              })}
            </View>
            <Input
              icon="pricetag-outline"
              value={tag}
              onChangeText={setTag}
              placeholder={t('workouts:meta.customTagPlaceholder')}
              maxLength={40}
              clearButtonMode="while-editing"
              returnKeyType="done"
            />
          </View>
        </ScrollView>

        <View style={styles.footer}>
          <Button label={t('common:actions.cancel')} variant="ghost" onPress={onClose} style={styles.btn} disabled={saving} />
          <Button label={t('common:actions.save')} variant="primary" onPress={() => void handleSave()} style={styles.btn} loading={saving} />
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}

/** Bottom sheet modal for customizing a workout's name and tag, strictly following the active theme. */
export function EditWorkoutMetaSheet({ visible, ...rest }: Props) {
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={rest.onClose}>
      {visible ? <EditWorkoutMetaForm {...rest} /> : null}
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, justifyContent: 'flex-end' },
  backdrop: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: 'rgba(0,0,0,0.45)' },
  sheet: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    maxHeight: '85%',
  },
  header: { flexDirection: 'row', alignItems: 'center', marginBottom: spacing.md },
  headerTitle: { flex: 1 },
  closeBtn: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  body: { gap: spacing.lg, paddingBottom: spacing.md },
  field: { gap: spacing.xs },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs, marginBottom: spacing.xs },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: spacing.md,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
  },
  chipText: { fontWeight: '600' },
  footer: { flexDirection: 'row', gap: spacing.sm, paddingTop: spacing.sm },
  btn: { flex: 1 },
});
