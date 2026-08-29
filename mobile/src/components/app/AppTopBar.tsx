import { useRouter } from 'expo-router';
import { Bell } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import { useUnreadCount } from '@/modules/notifications/hooks/useNotifications';
import { useTranslation } from '~/i18n';
import { Avatar, CountBadge, Text } from '~/components/ui';
import { SafeTopSpacer } from '~/components/ui/SafeTopSpacer';
import { useCurrentUser } from '~/stores/auth-store';
import { useThemeColors } from '~/theme/ThemeProvider';
import { shadow } from '~/theme/tokens';

/**
 * Tab ekranlarining yuqori paneli.
 *
 * - Avatar → Account (Settings) — bir teginishda profil
 * - Qo'ng'iroq → bildirishnomalar (yagona kirish nuqtasi)
 * Sarlavha kontekst beradi (salomlashuv / sahifa nomi).
 */
export function AppTopBar({
  title,
  subtitle,
  right,
}: {
  title: string;
  subtitle?: string;
  right?: ReactNode;
}) {
  const router = useRouter();
  const colors = useThemeColors();
  const { t } = useTranslation();
  const user = useCurrentUser();
  const { data: unread } = useUnreadCount();

  const count = unread ?? 0;

  return (
    <View
      style={[
        shadow.bar,
        {
          backgroundColor: colors.card,
          borderBottomWidth: 0,
          paddingHorizontal: 16,
          paddingBottom: 14,
        },
      ]}
    >
      <SafeTopSpacer extra={10} />
      <View className="flex-row items-center gap-3">
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('mobile.more.accountSection')}
          onPress={() => router.push('/settings')}
          className="active:opacity-80"
        >
          <Avatar
            name={user?.fullName ?? '—'}
            url={user?.avatarUrl}
            size={42}
          />
        </Pressable>

        <View className="min-w-0 flex-1 gap-0.5">
          <Text variant="heading">{title}</Text>
          {subtitle ? (
            <Text variant="caption" tone="muted" className="leading-4">
              {subtitle}
            </Text>
          ) : null}
        </View>

        {right}

        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('notifications.ariaLabel')}
          hitSlop={8}
          onPress={() => router.push('/notifications')}
          className="h-11 w-11 items-center justify-center rounded-full bg-muted/60 active:bg-muted"
        >
          <Bell size={20} color={colors.foreground} strokeWidth={2.2} />
          {count > 0 ? (
            /* Tugma ichida emas — doira burchagida: qo'ng'iroq ikonkasini
               to'sib qo'ymasin. */
            <View className="absolute -right-1 -top-1">
              <CountBadge count={count} tone="destructive" size="sm" ring />
            </View>
          ) : null}
        </Pressable>
      </View>
    </View>
  );
}
