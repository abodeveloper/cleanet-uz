import { canTuneWatchNotifications } from '@/modules/notifications/watch-levels';
import {
  Bell,
  BellRing,
  Bot,
  Building2,
  CalendarClock,
  Camera,
  ClipboardList,
  History,
  KeyRound,
  MonitorSmartphone,
  Link2,
  PhoneCall,
  ShieldCheck,
  User,
  Wallet,
} from 'lucide-react-native';
import { ActivityIndicator, Pressable, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { authApi } from '@/modules/auth/api/auth.api';
import { queryKeys } from '~/api';
import {
  Avatar,
  Badge,
  Card,
  Divider,
  ListGroup,
  ListRow,
  Screen,
  ScreenHeader,
  Text,
  appToast,
} from '~/components/ui';
import { useUploadUserAvatar } from '~/features/settings/use-profile-settings';
import { useLabels, useTranslation } from '~/i18n';
import { pickFromLibrary } from '~/lib/pick-image';
import { useCurrentUser } from '~/stores/auth-store';
import { useThemeColors } from '~/theme/ThemeProvider';

/**
 * Sozlamalar hub — iOS Settings uslubi.
 * Avatar shu yerda tez almashtiriladi; ism/parol/Telegram — alohida ekran.
 */
export default function SettingsScreen() {
  const { t } = useTranslation();
  const labels = useLabels();
  const router = useRouter();
  const user = useCurrentUser();
  const colors = useThemeColors();
  const uploadAvatar = useUploadUserAvatar();

  const telegram = useQuery({
    queryKey: queryKeys.auth.telegramLink,
    queryFn: authApi.getTelegramLinkStatus,
  });

  const changeAvatar = async () => {
    try {
      const asset = await pickFromLibrary();
      if (asset) uploadAvatar.mutate(asset);
    } catch {
      appToast.error(t('mobile.camera.permissionHint'));
    }
  };

  return (
    <>
      <ScreenHeader
        title={t('settings.title')}
        subtitle={t('settings.description')}
      />

      <Screen contentClassName="gap-5">
        <Card contentClassName="gap-0 p-0">
          <View className="flex-row items-center gap-3.5 p-4">
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('settings.profile.avatarUpload')}
              onPress={() => void changeAvatar()}
              disabled={uploadAvatar.isPending}
              className="relative active:opacity-70"
            >
              <Avatar
                name={user?.fullName ?? '—'}
                url={user?.avatarUrl}
                size={64}
              />
              <View className="absolute -bottom-0.5 -right-0.5 h-6 w-6 items-center justify-center rounded-full border-2 border-card bg-primary">
                {uploadAvatar.isPending ? (
                  <ActivityIndicator
                    size="small"
                    color={colors.primaryForeground}
                  />
                ) : (
                  <Camera size={12} color={colors.primaryForeground} />
                )}
              </View>
            </Pressable>

            <Pressable
              accessibilityRole="button"
              className="min-w-0 flex-1 active:opacity-70"
              onPress={() => router.push('/settings/profile')}
            >
              <Text variant="heading">{user?.fullName}</Text>
              <Text variant="caption" tone="muted">
                {user?.phone}
              </Text>
              <View className="mt-1.5 flex-row flex-wrap gap-1.5">
                <Badge
                  label={labels.roles[user?.role ?? ''] ?? user?.role ?? ''}
                  tone="primary"
                />
                {user?.companyName ? (
                  <Badge label={user.companyName} />
                ) : null}
              </View>
            </Pressable>
          </View>
        </Card>

        <ListGroup title={t('settings.groups.personal')}>
          <ListRow
            icon={User}
            iconTone="primary"
            title={t('settings.tabs.profile')}
            subtitle={user?.fullName ?? undefined}
            onPress={() => router.push('/settings/profile')}
          />
          <Divider inset />
          <ListRow
            icon={KeyRound}
            title={t('settings.tabs.password')}
            onPress={() => router.push('/settings/password')}
          />
          <Divider inset />
          <ListRow
            icon={MonitorSmartphone}
            title={t('settings.tabs.devices')}
            onPress={() => router.push('/settings/devices')}
          />
          <Divider inset />
          <ListRow
            icon={Link2}
            iconTone={telegram.data?.telegramLinked ? 'success' : 'muted'}
            title={t('settings.tabs.telegram')}
            subtitle={
              telegram.data?.telegramLinked
                ? (telegram.data.telegramUsername
                    ? `@${telegram.data.telegramUsername}`
                    : t('settings.telegram.linked'))
                : t('settings.telegram.notLinked')
            }
            onPress={() => router.push('/settings/telegram')}
          />
          {canTuneWatchNotifications(user?.role) ? (
            <>
              <Divider inset />
              <ListRow
                icon={BellRing}
                title={t('myNotifications.tab')}
                onPress={() => router.push('/settings/my-notifications')}
              />
            </>
          ) : null}
        </ListGroup>

        {user?.role === 'company_admin' ? (
          <ListGroup title={t('settings.groups.company')}>
            <ListRow
              icon={Building2}
              iconTone="primary"
              title={t('settings.company.profileTitle')}
              subtitle={t('settings.company.profileDescription')}
              onPress={() => router.push('/settings/company')}
            />
            <Divider inset />
            <ListRow
              icon={ClipboardList}
              title={t('settings.tabs.workRules')}
              subtitle={t('settings.company.workRulesDescription')}
              onPress={() => router.push('/settings/work-rules')}
            />
            <Divider inset />
            <ListRow
              icon={History}
              title={t('companies.overview.retentionTitle')}
              subtitle={t('companies.overview.retentionDescription')}
              onPress={() => router.push('/settings/retention')}
            />
            <Divider inset />
            <ListRow
              icon={Wallet}
              title={t('payrollSettings.title')}
              onPress={() => router.push('/settings/payroll-rates')}
            />
            <Divider inset />
            <ListRow
              icon={CalendarClock}
              title={t('subscription.tab')}
              onPress={() => router.push('/settings/subscription')}
            />
          </ListGroup>
        ) : null}

        {user?.role === 'company_admin' ? (
          <ListGroup title={t('settings.groups.integrations')}>
            <ListRow
              icon={Bell}
              iconTone="warning"
              title={t('notificationSettings.title')}
              onPress={() => router.push('/settings/notifications')}
            />
            <Divider inset />
            <ListRow
              icon={Bot}
              title={t('settings.company.customerBot.title')}
              onPress={() => router.push('/settings/telegram-bot')}
            />
            <Divider inset />
            <ListRow
              icon={PhoneCall}
              title={t('settings.telephony.title')}
              onPress={() => router.push('/settings/telephony')}
            />
          </ListGroup>
        ) : null}

        {user?.role === 'super_admin' ? (
          <ListGroup title={t('settings.groups.platform')}>
            <ListRow
              icon={ShieldCheck}
              iconTone="primary"
              title={t('settings.platform.subscriptionRulesTitle')}
              subtitle={t('settings.platform.subscriptionRulesDescription')}
              onPress={() => router.push('/settings/platform')}
            />
          </ListGroup>
        ) : null}
      </Screen>
    </>
  );
}
