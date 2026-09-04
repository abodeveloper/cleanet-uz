import { FlashList } from '@shopify/flash-list';
import { useRouter } from 'expo-router';
import { AlertTriangle, Bell, CheckCheck, SearchX } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { ActivityIndicator, RefreshControl, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
// DIQQAT: `@/modules/notifications` bareli `useRealtimeStream` ni ham chiqaradi,
// u esa web'ga bog'langan (import.meta + sonner). Shuning uchun chuqur import.
import type { AppNotification } from '@/modules/notifications/types/notification.types';
import {
  useMarkAllNotificationsRead,
  useMarkNotificationRead,
  useNotificationsList,
} from '@/modules/notifications/hooks/useNotifications';
import { useRenderNotification } from '@/modules/notifications/lib/render-notification';
import {
  isUrgentNotification,
  notificationIcon,
  notificationTone,
} from '@/modules/notifications/notification-icons';
import {
  Button,
  Card,
  EmptyState,
  FilterChips,
  IconButton,
  ScreenHeader,
  SkeletonList,
  Text,
} from '~/components/ui';
import { resolveNotificationHref } from '~/features/notifications/notification-href';
import { useFormatDate, useTranslation } from '~/i18n';
import { useThemeColors } from '~/theme/ThemeProvider';

/** Bildirishnomalar — kursorli cheksiz ro'yxat, o'qilmaganlar ajratilgan. */
export default function NotificationsScreen() {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const insets = useSafeAreaInsets();

  const [category, setCategory] = useState('');
  const query = useNotificationsList(true);
  const markAll = useMarkAllNotificationsRead();

  const all = useMemo(
    () => query.data?.pages.flatMap((page) => page.items) ?? [],
    [query.data],
  );
  // Kategoriya filtri mijoz tomonida: endpoint kursorli, server tomonda
  // filtrlash sahifalash bilan birga qayta yozishni talab qiladi va
  // ro'yxat baribir qisqa (oxirgi bir necha kun).
  const items = useMemo(
    () => (category ? all.filter((item) => item.category === category) : all),
    [all, category],
  );
  const hasActiveFilters = Boolean(category);
  const unread = query.data?.pages[0]?.unreadCount ?? 0;

  return (
    <View className="flex-1 bg-background">
      <ScreenHeader
        title={t('notifications.title')}
        subtitle={
          unread > 0 ? t('notifications.unreadCount', { count: unread }) : undefined
        }
        right={
          unread > 0 ? (
            <IconButton
              icon={CheckCheck}
              accessibilityLabel={t('notifications.markAllRead')}
              onPress={() => markAll.mutate()}
            />
          ) : undefined
        }
      />

      <View className="bg-background px-4 pb-1 pt-3">
        <FilterChips
          value={category}
          onChange={setCategory}
          options={[
            { value: '', label: t('common.dateFilter.all') },
            ...(['order', 'task', 'payment', 'warehouse', 'system'] as const).map(
              (value) => ({
                value,
                label: t(`notifications.categories.${value}`),
              }),
            ),
          ]}
        />
      </View>

      {query.isLoading ? (
        <View className="p-4">
          <SkeletonList count={5} />
        </View>
      ) : (
        <FlashList
          data={items}
          keyExtractor={(item) => item.id}
          renderItem={({ item }) => <NotificationRow notification={item} />}
          contentContainerStyle={{
            padding: 16,
            paddingBottom: insets.bottom + 24,
          }}
          ItemSeparatorComponent={() => <View className="h-2" />}
          onEndReached={() => {
            if (query.hasNextPage && !query.isFetchingNextPage) {
              void query.fetchNextPage();
            }
          }}
          onEndReachedThreshold={0.4}
          refreshControl={
            <RefreshControl
              refreshing={query.isRefetching}
              onRefresh={() => void query.refetch()}
              tintColor={colors.primary}
              colors={[colors.primary]}
              progressBackgroundColor={colors.card}
            />
          }
          ListEmptyComponent={
            hasActiveFilters ? (
              <EmptyState
                icon={SearchX}
                title={t('common.emptyFiltered.title')}
                description={t('common.emptyFiltered.description')}
                action={
                  <Button
                    label={t('common.filters.clear')}
                    variant="outline"
                    onPress={() => setCategory('')}
                  />
                }
              />
            ) : (
              <EmptyState icon={Bell} title={t('notifications.empty')} />
            )
          }
          ListFooterComponent={
            query.isFetchingNextPage ? (
              <View className="items-center py-6">
                <ActivityIndicator color={colors.primary} />
              </View>
            ) : null
          }
        />
      )}
    </View>
  );
}

const TONE_STYLE: Record<
  string,
  { bg: string; color: keyof ReturnType<typeof useThemeColors> }
> = {
  info: { bg: 'bg-info/15', color: 'info' },
  primary: { bg: 'bg-primary/15', color: 'primary' },
  success: { bg: 'bg-success/15', color: 'success' },
  warning: { bg: 'bg-warning/15', color: 'warning' },
  danger: { bg: 'bg-destructive/15', color: 'destructive' },
  muted: { bg: 'bg-muted', color: 'mutedForeground' },
};

function NotificationRow({ notification }: { notification: AppNotification }) {
  const router = useRouter();
  const colors = useThemeColors();
  const { formatRelative } = useFormatDate();
  const render = useRenderNotification();
  const markRead = useMarkNotificationRead();

  const { title, lines } = render(notification);
  const href = resolveNotificationHref(notification.data);
  const msg =
    typeof notification.data?.msg === 'string' ? notification.data.msg : null;
  const urgent = isUrgentNotification(notification.type, msg);
  const Icon = notificationIcon(notification.type, notification.category);
  const tone =
    TONE_STYLE[
      notificationTone(notification.type, notification.category, msg)
    ] ?? TONE_STYLE.muted;

  return (
    <Card
      tone={notification.isRead ? 'default' : 'primary'}
      onPress={() => {
        if (!notification.isRead) markRead.mutate(notification.id);
        if (href) router.push(href as never);
      }}
    >
      <View className="flex-row items-start gap-3">
        <View
          className={`h-9 w-9 items-center justify-center rounded-full ${tone.bg}`}
        >
          <Icon size={17} color={colors[tone.color] as string} />
        </View>
        <View className="flex-1 gap-1">
          <View className="flex-row items-start gap-2">
            <View className="min-w-0 flex-1 flex-row items-start gap-1">
              {urgent ? (
                <AlertTriangle
                  size={14}
                  color={colors.destructive}
                  style={{ marginTop: 2 }}
                />
              ) : null}
              <Text variant="bodyStrong" className="flex-1">
                {title}
              </Text>
            </View>
            {!notification.isRead ? (
              <View className="mt-1.5 h-2 w-2 rounded-full bg-primary" />
            ) : null}
          </View>
          {/* Har fakt o'z qatorida — web bilan bir xil (o'qish oson). */}
          {lines.map((line, i) => (
            <Text key={i} variant="body" tone="muted">
              {line}
            </Text>
          ))}
          <Text variant="caption" tone="muted">
            {formatRelative(notification.createdAt)}
          </Text>
        </View>
      </View>
    </Card>
  );
}
