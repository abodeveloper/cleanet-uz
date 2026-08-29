import { Bot } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import * as Clipboard from 'expo-clipboard';
import { Linking, Pressable, View } from 'react-native';
import {
  Badge,
  Button,
  Card,
  CardHeader,
  Screen,
  ScreenHeader,
  SkeletonList,
  Text,
  TextField,
  appToast,
} from '~/components/ui';
import { useCompanySettings } from '~/features/settings/use-company-settings';
import { useTranslation } from '~/i18n';
import { useThemeColors } from '~/theme/ThemeProvider';

const HEALTH_TONE = {
  ok: 'success',
  mismatch: 'warning',
  missing_url: 'warning',
  no_public_url: 'warning',
  error: 'destructive',
  disabled: 'neutral',
} as const;

const HEALTH_LABEL = {
  ok: 'healthOk',
  mismatch: 'healthMismatch',
  missing_url: 'healthMissing',
  no_public_url: 'healthNoPublic',
  error: 'healthError',
  disabled: 'healthDisabled',
} as const;

/**
 * Korxonaning o'z mijoz boti. Bo'sh qoldirilsa mijozlar platforma
 * botidan foydalanadi.
 */
export default function TelegramBotScreen() {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const { company, values, isLoading, isSaving, save, refetch, isRefetching } =
    useCompanySettings();

  const [username, setUsername] = useState('');
  const [description, setDescription] = useState('');
  const [token, setToken] = useState('');
  const [webhookSecret, setWebhookSecret] = useState('');

  useEffect(() => {
    if (!values) return;
    setUsername(values.telegramBotUsername ?? '');
    setDescription(values.telegramBotDescription ?? '');
    setToken('');
    setWebhookSecret('');
  }, [values?.telegramBotUsername, values?.telegramBotDescription]);

  const health = company?.telegramBotHealth;
  const healthStatus = health?.status ?? 'disabled';
  const healthTone =
    HEALTH_TONE[healthStatus as keyof typeof HEALTH_TONE] ?? 'neutral';
  const webhookUrl =
    company?.telegramWebhookUrl ?? company?.telegramWebhookPath ?? null;

  const dirty =
    values != null &&
    (username.trim().replace(/^@/, '') !==
      (values.telegramBotUsername ?? '').trim() ||
      description.trim() !== (values.telegramBotDescription ?? '').trim() ||
      token.trim().length > 0 ||
      webhookSecret.trim().length > 0);

  const copyWebhook = async () => {
    if (!webhookUrl) return;
    await Clipboard.setStringAsync(webhookUrl);
    appToast.success('settings.telephony.urlCopied');
  };

  return (
    <>
      <ScreenHeader
        title={t('settings.company.customerBot.title')}
        subtitle={t('settings.company.customerBot.description')}
      />

      <Screen
        onRefresh={() => void refetch()}
        refreshing={isRefetching}
        footer={
          <Button
            label={t('settings.company.customerBot.submit')}
            size="lg"
            fullWidth
            haptic="success"
            loading={isSaving}
            disabled={!values || !dirty || isSaving}
            onPress={() =>
              save({
                telegramBotUsername: username.trim().replace(/^@/, ''),
                telegramBotDescription: description.trim(),
                telegramBotToken: token.trim(),
                telegramWebhookSecret: webhookSecret.trim(),
              })
            }
          />
        }
      >
        {isLoading ? (
          <SkeletonList count={2} />
        ) : (
          <>
            <Card>
              <CardHeader
                title={t('settings.company.customerBot.title')}
                icon={Bot}
                right={
                  <Badge
                    label={
                      company?.telegramCustomerBotEnabled
                        ? t('settings.company.customerBot.statusOn')
                        : t('settings.company.customerBot.statusOff')
                    }
                    tone={
                      company?.telegramCustomerBotEnabled
                        ? 'success'
                        : 'neutral'
                    }
                  />
                }
              />
              {!company?.telegramCustomerBotEnabled ? (
                <Text variant="body" tone="muted">
                  {t('settings.company.customerBot.disabledHint')}
                </Text>
              ) : null}

              <View className="flex-row items-center justify-between gap-3 rounded-xl bg-muted/40 px-3.5 py-3">
                <View className="min-w-0 flex-1 gap-0.5">
                  <Text variant="caption" tone="muted">
                    {t('settings.company.customerBot.webhookUrl')}
                  </Text>
                  <Text
                    variant="bodyStrong"
                    numberOfLines={1}
                    tone={
                      healthTone === 'success'
                        ? 'success'
                        : healthTone === 'destructive'
                          ? 'destructive'
                          : 'default'
                    }
                  >
                    {t(
                      `settings.company.customerBot.${HEALTH_LABEL[healthStatus as keyof typeof HEALTH_LABEL] ?? 'healthDisabled'}`,
                    )}
                  </Text>
                  {health?.detail ? (
                    <Text variant="caption" tone="muted" numberOfLines={2}>
                      {health.detail}
                    </Text>
                  ) : null}
                </View>
              </View>

              {webhookUrl ? (
                <Pressable
                  onPress={() => void copyWebhook()}
                  className="rounded-xl border border-border bg-muted/30 px-3.5 py-3 active:opacity-70"
                >
                  <Text variant="caption" tone="muted">
                    {t('settings.company.customerBot.webhookUrl')}
                  </Text>
                  <Text
                    variant="body"
                    numberOfLines={2}
                    className="mt-1"
                    style={{ color: colors.foreground }}
                  >
                    {webhookUrl}
                  </Text>
                  <Text variant="caption" tone="muted" className="mt-1.5">
                    {t('settings.company.customerBot.webhookHelp')}
                  </Text>
                </Pressable>
              ) : null}

              {company?.telegramBotDeepLink ? (
                <Pressable
                  onPress={() =>
                    void Linking.openURL(company.telegramBotDeepLink!)
                  }
                  className="rounded-xl border border-border bg-muted/30 px-3.5 py-3 active:opacity-70"
                >
                  <Text variant="body" numberOfLines={2}>
                    {company.telegramBotDeepLink}
                  </Text>
                </Pressable>
              ) : null}
            </Card>

            <Card>
              <TextField
                label={t('settings.company.customerBot.username')}
                hint={t('settings.company.customerBot.usernameHint')}
                value={username}
                onChangeText={setUsername}
                autoCapitalize="none"
                autoCorrect={false}
              />
              <TextField
                label={t('settings.company.customerBot.botDescription')}
                hint={t('settings.company.customerBot.botDescriptionHint')}
                placeholder={t(
                  'settings.company.customerBot.botDescriptionPlaceholder',
                )}
                value={description}
                onChangeText={setDescription}
                multiline
                maxLength={512}
              />
              <TextField
                label={t('settings.company.customerBot.token')}
                hint={
                  company?.telegramBotTokenConfigured
                    ? t('settings.company.customerBot.tokenHintConfigured', {
                        hint: company.telegramBotTokenHint ?? '',
                      })
                    : t('settings.company.customerBot.tokenHint')
                }
                value={token}
                onChangeText={setToken}
                autoCapitalize="none"
                autoCorrect={false}
                secureTextEntry
              />
              <TextField
                label={t('settings.company.customerBot.webhookSecret')}
                hint={
                  company?.telegramWebhookSecretConfigured
                    ? t(
                        'settings.company.customerBot.webhookSecretHintConfigured',
                        {
                          hint:
                            company.telegramWebhookSecretHint?.trim() || '••••',
                        },
                      )
                    : t('settings.company.customerBot.webhookSecretHint')
                }
                value={webhookSecret}
                onChangeText={setWebhookSecret}
                autoCapitalize="none"
                autoCorrect={false}
                secureTextEntry
              />
            </Card>
          </>
        )}
      </Screen>
    </>
  );
}
