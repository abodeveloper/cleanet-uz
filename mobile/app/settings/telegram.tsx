import { ExternalLink, Link2 } from 'lucide-react-native';
import { Linking, Pressable, View } from 'react-native';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { authApi } from '@/modules/auth/api/auth.api';
import { telegramBenefitKeys } from '@/lib/telegram-bot-caps';
import { queryKeys } from '~/api';
import {
  Badge,
  Button,
  Card,
  CardHeader,
  Divider,
  Screen,
  ScreenHeader,
  SkeletonList,
  Text,
  appToast,
} from '~/components/ui';
import { useTranslation } from '~/i18n';
import { useAuthStore, useCurrentUser } from '~/stores/auth-store';
import { useThemeColors } from '~/theme/ThemeProvider';

/** Telegram bog'lanish — foydalar + qadamlar ixcham, bitta oqim. */
export default function TelegramSettingsScreen() {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const user = useCurrentUser();
  const updateUser = useAuthStore((s) => s.updateUser);
  const queryClient = useQueryClient();
  const isSuperAdmin = user?.role === 'super_admin';
  const benefits = telegramBenefitKeys(user?.role);

  const telegram = useQuery({
    queryKey: queryKeys.auth.telegramLink,
    queryFn: authApi.getTelegramLinkStatus,
  });

  const linkTelegram = useMutation({
    mutationFn: () => authApi.createTelegramLink(),
    onSuccess: async (data) => {
      if (data.deepLink) await Linking.openURL(data.deepLink);
      await queryClient.invalidateQueries({
        queryKey: queryKeys.auth.telegramLink,
      });
    },
    onError: appToast.fromError,
  });

  const unlinkTelegram = useMutation({
    mutationFn: () => authApi.unlinkTelegram(),
    onSuccess: async () => {
      appToast.success('settings.telegram.unlinked');
      if (user) {
        await updateUser({
          ...user,
          telegramLinked: false,
          telegramUsername: null,
        });
      }
      await queryClient.invalidateQueries({
        queryKey: queryKeys.auth.telegramLink,
      });
    },
    onError: appToast.fromError,
  });

  const linked = Boolean(telegram.data?.telegramLinked);
  const username = (
    telegram.data?.telegramUsername ||
    user?.telegramUsername ||
    ''
  )
    .replace(/^@/, '')
    .trim();
  const busy = linkTelegram.isPending || unlinkTelegram.isPending;

  return (
    <>
      <ScreenHeader
        title={t('settings.tabs.telegram')}
        subtitle={t(
          isSuperAdmin
            ? 'settings.telegram.descriptionPlatform'
            : 'settings.telegram.description',
        )}
      />

      <Screen
        footer={
          <View className="gap-2">
            <Button
              label={
                linked
                  ? t('settings.telegram.relink')
                  : t('settings.telegram.link')
              }
              icon={Link2}
              size="lg"
              fullWidth
              loading={linkTelegram.isPending}
              disabled={busy}
              onPress={() => linkTelegram.mutate()}
            />
            {linked ? (
              <Button
                label={t('settings.telegram.unlink')}
                variant="ghost"
                size="lg"
                fullWidth
                loading={unlinkTelegram.isPending}
                disabled={busy}
                onPress={() => unlinkTelegram.mutate()}
              />
            ) : null}
          </View>
        }
      >
        {telegram.isLoading ? (
          <SkeletonList count={2} />
        ) : (
          <>
            <Card>
              <CardHeader
                icon={Link2}
                title={t('settings.telegram.title')}
                right={
                  linked ? (
                    <Badge
                      label={t('settings.telegram.linked')}
                      tone="success"
                    />
                  ) : (
                    <Badge label={t('settings.telegram.notLinked')} />
                  )
                }
              />
              {linked && username ? (
                <Pressable
                  accessibilityRole="link"
                  onPress={() =>
                    void Linking.openURL(`https://t.me/${username}`)
                  }
                  className="flex-row items-center gap-2 rounded-xl bg-muted/50 px-3.5 py-3 active:opacity-70"
                >
                  <Text variant="body" tone="muted" className="flex-1">
                    {t('settings.telegram.statusLinkedAs')}
                  </Text>
                  <Text variant="bodyStrong">@{username}</Text>
                  <ExternalLink size={16} color={colors.primary} />
                </Pressable>
              ) : (
                <Text variant="body" tone="muted" className="leading-5">
                  {t('settings.telegram.statusNotLinkedHint')}
                </Text>
              )}
            </Card>

            <Card>
              {benefits.length > 0 ? (
                <>
                  <View className="gap-2.5">
                    <Text variant="label" tone="muted">
                      {t('settings.telegram.benefitsTitle')}
                    </Text>
                    {benefits.map((key) => (
                      <View key={key} className="flex-row gap-2.5">
                        <Text variant="body" tone="primary">
                          •
                        </Text>
                        <Text
                          variant="body"
                          tone="muted"
                          className="flex-1 leading-5"
                        >
                          {t(key)}
                        </Text>
                      </View>
                    ))}
                  </View>
                  <Divider />
                </>
              ) : null}

              <View className="gap-2.5">
                {(
                  [
                    'settings.telegram.step1',
                    'settings.telegram.step2',
                    'settings.telegram.step3',
                  ] as const
                ).map((key, index) => (
                  <View key={key} className="flex-row items-start gap-3">
                    <View className="mt-0.5 h-6 w-6 items-center justify-center rounded-full bg-primary/15">
                      <Text
                        variant="caption"
                        tone="primary"
                        className="font-semibold"
                      >
                        {index + 1}
                      </Text>
                    </View>
                    <Text
                      variant="body"
                      tone="muted"
                      className="flex-1 leading-5"
                    >
                      {t(key)}
                    </Text>
                  </View>
                ))}
              </View>
            </Card>
          </>
        )}
      </Screen>
    </>
  );
}
