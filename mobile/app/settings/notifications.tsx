import { Bell, ChevronDown, ChevronUp } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import type {
  NotificationChannelKey,
  NotificationPreferences,
  NotificationTopicSetting,
} from '@/modules/notifications/types/notification.types';
import {
  useNotificationSettings,
  useUpdateNotificationSettings,
} from '@/modules/notifications/hooks/useNotifications';
import {
  Button,
  Card,
  CardHeader,
  Divider,
  Screen,
  ScreenHeader,
  SkeletonList,
  Switch,
  Text,
  appToast,
} from '~/components/ui';
import { useTranslation } from '~/i18n';
import { useThemeColors } from '~/theme/ThemeProvider';

/**
 * Bildirishnoma mavzulari — mobilda misollar yig'iladi (ochiladi),
 * kanallar esa barmoq uchun katta switch qatorlari.
 */
export default function NotificationSettingsScreen() {
  const { t } = useTranslation();
  const { data, isLoading, refetch, isRefetching } =
    useNotificationSettings(true);
  const update = useUpdateNotificationSettings();

  const [prefs, setPrefs] = useState<NotificationPreferences>({});

  useEffect(() => {
    if (!data) return;
    const next: NotificationPreferences = {};
    for (const topic of data.topics) next[topic.key] = { ...topic.values };
    setPrefs(next);
  }, [data]);

  const staff = (data?.topics ?? []).filter((tp) => tp.audience === 'staff');
  const customer = (data?.topics ?? []).filter(
    (tp) => tp.audience === 'customer',
  );

  const toggle = (topic: string, channel: NotificationChannelKey) =>
    setPrefs((prev) => ({
      ...prev,
      [topic]: { ...prev[topic], [channel]: !prev[topic]?.[channel] },
    }));

  return (
    <>
      <ScreenHeader
        title={t('notificationSettings.title')}
        subtitle={t('notificationSettings.description')}
      />

      <Screen
        onRefresh={() => void refetch()}
        refreshing={isRefetching}
        footer={
          <Button
            label={t('notificationSettings.save')}
            size="lg"
            fullWidth
            haptic="success"
            loading={update.isPending}
            disabled={!data}
            onPress={() =>
              update.mutate(prefs, {
                onSuccess: () => appToast.success('notificationSettings.saved'),
              })
            }
          />
        }
      >
        {isLoading ? (
          <SkeletonList count={4} />
        ) : (
          <>
            <Text variant="caption" tone="muted" className="px-1 leading-4">
              {t('notificationSettings.providerHint')}
            </Text>

            <TopicGroup
              title={t('notificationSettings.audiences.staff')}
              topics={staff}
              prefs={prefs}
              onToggle={toggle}
            />
            <TopicGroup
              title={t('notificationSettings.audiences.customer')}
              topics={customer}
              prefs={prefs}
              onToggle={toggle}
            />
          </>
        )}
      </Screen>
    </>
  );
}

function TopicGroup({
  title,
  topics,
  prefs,
  onToggle,
}: {
  title: string;
  topics: NotificationTopicSetting[];
  prefs: NotificationPreferences;
  onToggle: (topic: string, channel: NotificationChannelKey) => void;
}) {
  const { t } = useTranslation();

  if (topics.length === 0) return null;

  return (
    <Card padded={false}>
      <View className="border-b border-divider px-4 py-3.5">
        <CardHeader title={title} icon={Bell} />
      </View>
      {topics.map((topic, index) => (
        <View key={topic.key}>
          {index > 0 ? <Divider /> : null}
          <TopicRow topic={topic} prefs={prefs} onToggle={onToggle} t={t} />
        </View>
      ))}
    </Card>
  );
}

function TopicRow({
  topic,
  prefs,
  onToggle,
  t,
}: {
  topic: NotificationTopicSetting;
  prefs: NotificationPreferences;
  onToggle: (topic: string, channel: NotificationChannelKey) => void;
  t: (key: string) => string;
}) {
  const colors = useThemeColors();
  const [open, setOpen] = useState(false);
  const examples = topic.examples.filter((ex) => Boolean(ex.id));

  return (
    <View className="gap-3 px-4 py-3.5">
      <Text variant="bodyStrong">
        {t(`notificationSettings.topics.${topic.key}`)}
      </Text>

      {examples.length > 0 ? (
        <View className="overflow-hidden rounded-xl bg-muted/40">
          <Pressable
            accessibilityRole="button"
            onPress={() => setOpen((v) => !v)}
            className="flex-row items-center gap-2 px-3 py-2.5 active:opacity-80"
          >
            <Text variant="caption" tone="muted" className="flex-1 leading-4">
              {open
                ? t('notificationSettings.notification')
                : t(
                    `notificationSettings.examples.${examples[0]!.id}.text`,
                  )}
            </Text>
            {open ? (
              <ChevronUp size={16} color={colors.mutedForeground} />
            ) : (
              <ChevronDown size={16} color={colors.mutedForeground} />
            )}
          </Pressable>
          {open ? (
            <View className="gap-2.5 border-t border-divider/80 px-3 py-2.5">
              {examples.map((example) => (
                <View key={example.id} className="gap-0.5">
                  <Text variant="caption" className="leading-4">
                    {t(`notificationSettings.examples.${example.id}.text`)}
                  </Text>
                  <Text variant="caption" tone="muted">
                    {t(`notificationSettings.examples.${example.id}.who`)}
                    {' · '}
                    {t(`notificationSettings.examples.${example.id}.when`)}
                  </Text>
                </View>
              ))}
            </View>
          ) : null}
        </View>
      ) : null}

      <View className="gap-1">
        {topic.channels.map((channel) => (
          <View
            key={channel}
            className="min-h-12 flex-row items-center justify-between py-1"
          >
            <Text variant="body" className="flex-1 pr-3">
              {t(`notificationSettings.channels.${channel}`)}
            </Text>
            <Switch
              value={Boolean(prefs[topic.key]?.[channel])}
              onValueChange={() => onToggle(topic.key, channel)}
            />
          </View>
        ))}
      </View>
    </View>
  );
}
