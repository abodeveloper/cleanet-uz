import { Bot, ListOrdered, Activity } from 'lucide-react-native';
import { useEffect, useState } from 'react';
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
} from '~/components/ui';
import { useCompanySettings } from '~/features/settings/use-company-settings';
import { useTranslation } from '~/i18n';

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

const SETUP_STEPS = [
  'settings.company.customerBot.step1',
  'settings.company.customerBot.step2',
  'settings.company.customerBot.step3',
  'settings.company.customerBot.step4',
] as const;

/**
 * Korxonaning o'z mijoz boti. Bo'sh qoldirilsa mijozlar platforma
 * botidan foydalanadi. Webhook URL/secret tenantga ko'rsatilmaydi —
 * tizim o'zi ulaydi.
 */
export default function TelegramBotScreen() {
  const { t } = useTranslation();
  const { company, values, isLoading, isSaving, save, refetch, isRefetching } =
    useCompanySettings();

  const [username, setUsername] = useState('');
  const [description, setDescription] = useState('');
  const [token, setToken] = useState('');

  useEffect(() => {
    if (!values) return;
    setUsername(values.telegramBotUsername ?? '');
    setDescription(values.telegramBotDescription ?? '');
    setToken('');
  }, [values?.telegramBotUsername, values?.telegramBotDescription]);

  const health = company?.telegramBotHealth;
  const healthStatus = health?.status ?? 'disabled';
  const healthTone =
    HEALTH_TONE[healthStatus as keyof typeof HEALTH_TONE] ?? 'neutral';
  const enabled = Boolean(company?.telegramCustomerBotEnabled);
  const secretReady = Boolean(company?.telegramWebhookSecretConfigured);

  const dirty =
    values != null &&
    (username.trim().replace(/^@/, '') !==
      (values.telegramBotUsername ?? '').trim() ||
      description.trim() !== (values.telegramBotDescription ?? '').trim() ||
      token.trim().length > 0);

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
              })
            }
          />
        }
      >
        {isLoading ? (
          <SkeletonList count={3} />
        ) : (
          <>
            <Card>
              <CardHeader
                title={t('settings.company.customerBot.guideTitle')}
                icon={ListOrdered}
              />
              <Text variant="body" tone="muted">
                {t('settings.company.customerBot.guideBothBody')}
              </Text>
              <View className="gap-2.5 rounded-xl border border-border/60 bg-muted/30 px-3.5 py-3">
                {SETUP_STEPS.map((key, i) => (
                  <View key={key} className="flex-row gap-2.5">
                    <View className="mt-0.5 size-5 items-center justify-center rounded-full bg-primary/10">
                      <Text variant="caption" className="font-semibold text-primary">
                        {i + 1}
                      </Text>
                    </View>
                    <Text variant="body" tone="muted" className="flex-1 leading-5">
                      {t(key)}
                    </Text>
                  </View>
                ))}
              </View>
            </Card>

            <Card>
              <CardHeader
                title={t('settings.company.customerBot.credsTitle')}
                icon={Bot}
              />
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
              <Text variant="caption" tone="muted">
                {t('settings.company.customerBot.disableHint')}
              </Text>
            </Card>

            <Card>
              <CardHeader
                title={t('settings.company.customerBot.healthTitle')}
                icon={Activity}
                right={
                  <Badge
                    label={
                      enabled
                        ? t('settings.company.customerBot.statusOn')
                        : t('settings.company.customerBot.statusOff')
                    }
                    tone={enabled ? 'success' : 'neutral'}
                  />
                }
              />
              <Text variant="body" tone="muted">
                {enabled
                  ? t('settings.company.customerBot.enabled')
                  : t('settings.company.customerBot.disabledHint')}
              </Text>

              <View className="flex-row items-center justify-between gap-3 rounded-xl bg-muted/40 px-3.5 py-3">
                <View className="min-w-0 flex-1 gap-0.5">
                  <Text variant="caption" tone="muted">
                    {t('settings.company.customerBot.healthTitle')}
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

              <View className="flex-row items-center justify-between gap-3 rounded-xl bg-muted/40 px-3.5 py-3">
                <Text variant="caption" tone="muted">
                  {t('settings.company.customerBot.connectionLabel')}
                </Text>
                <Badge
                  label={
                    secretReady
                      ? t('settings.company.customerBot.configured')
                      : t('settings.company.customerBot.notConfigured')
                  }
                  tone={secretReady ? 'success' : 'neutral'}
                />
              </View>

              {company?.telegramBotDeepLink ? (
                <Pressable
                  onPress={() =>
                    void Linking.openURL(company.telegramBotDeepLink!)
                  }
                  className="rounded-xl border border-border bg-muted/30 px-3.5 py-3 active:opacity-70"
                >
                  <Text variant="caption" tone="muted">
                    {t('settings.company.customerBot.deepLinkLabel')}
                  </Text>
                  <Text variant="body" numberOfLines={2} className="mt-1">
                    {company.telegramBotDeepLink}
                  </Text>
                  <Text variant="caption" tone="muted" className="mt-1.5">
                    {t('settings.company.customerBot.openBot')}
                  </Text>
                </Pressable>
              ) : null}
            </Card>
          </>
        )}
      </Screen>
    </>
  );
}
