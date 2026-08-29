import {
  Bot,
  CalendarClock,
  Phone,
  Send,
  Sparkles,
  Trash2,
} from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { useTestAssistant } from '@/modules/ai-assistant';
import type { UpdatePlatformSettingsPayload } from '@/modules/platform-settings';
import {
  usePlatformSettings,
  usePlatformTelegramStatus,
  useSendTelegramTest,
  useSyncTelegramCommands,
  useUpdatePlatformSettings,
} from '@/modules/platform-settings';
import {
  Badge,
  Button,
  Callout,
  Card,
  CardHeader,
  ConfirmSheet,
  FilterChips,
  NumberField,
  PhoneField,
  Screen,
  ScreenHeader,
  SkeletonList,
  StatRow,
  TextField,
} from '~/components/ui';
import { useTranslation } from '~/i18n';

type Tab = 'rules' | 'bot' | 'contacts' | 'ai';

const DEFAULT_GEMINI_MODEL = 'gemini-1.5-flash';

/** Qisqa chip yorliqlari — to'liq tab nomlari 4 ta SegmentedControl da siqilardi. */
const TAB_LABEL: Record<Tab, string> = {
  rules: 'settings.tabs.platformRules',
  bot: 'settings.tabs.platformBot',
  contacts: 'settings.tabs.platformContacts',
  ai: 'settings.tabs.platformAi',
};
/** Server bilan bir xil chegaralar. */
const RULE_FIELDS = [
  { key: 'subscriptionTrialDays', min: 0, max: 365 },
  { key: 'subscriptionWarnDays', min: 1, max: 90 },
  { key: 'subscriptionGraceDays', min: 0, max: 90 },
  { key: 'autoArchiveDays', min: 0, max: 3650 },
  { key: 'purgeAfterDays', min: 30, max: 3650 },
  { key: 'platformAuditRetentionDays', min: 0, max: 3650 },
] as const;

/** Platforma sozlamalari — faqat super admin. Web platforma tablari bilan bir xil. */
export default function PlatformSettingsScreen() {
  const { t } = useTranslation();
  const [tab, setTab] = useState<Tab>('rules');
  const [clearKeyOpen, setClearKeyOpen] = useState(false);

  const { data, isLoading, refetch, isRefetching } = usePlatformSettings(true);
  const update = useUpdatePlatformSettings();
  const telegramStatus = usePlatformTelegramStatus(tab === 'bot');
  const syncCommands = useSyncTelegramCommands();
  const sendTest = useSendTelegramTest();
  const testAssistant = useTestAssistant();

  const [rules, setRules] = useState<Record<string, string>>({});
  const [botUsername, setBotUsername] = useState('');
  const [botToken, setBotToken] = useState('');
  const [webhookSecret, setWebhookSecret] = useState('');
  const [geminiKey, setGeminiKey] = useState('');
  const [geminiModel, setGeminiModel] = useState('');
  const [aiRetention, setAiRetention] = useState('');
  const [contacts, setContacts] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!data) return;
    setRules(
      Object.fromEntries(
        RULE_FIELDS.map(({ key }) => [key, String(data[key] ?? 0)]),
      ),
    );
    setBotUsername(data.telegramBotUsername ?? '');
    setBotToken('');
    setWebhookSecret('');
    setGeminiKey('');
    setGeminiModel(data.geminiModel || DEFAULT_GEMINI_MODEL);
    setAiRetention(String(data.aiAssistantLogRetentionDays ?? 7));
    setContacts({
      supportPhone: data.supportPhone ?? '',
      salesPhone: data.salesPhone ?? '',
      contactTelegram: data.contactTelegram ?? '',
      contactEmail: data.contactEmail ?? '',
      contactInstagram: data.contactInstagram ?? '',
      contactWebsite: data.contactWebsite ?? '',
      platformVersion: data.platformVersion ?? '',
    });
  }, [data]);

  const save = (payload: UpdatePlatformSettingsPayload) =>
    update.mutate(payload);

  return (
    <>
      <ScreenHeader
        title={t('settings.groups.platform')}
        subtitle={t('settings.platform.subscriptionRulesDescription')}
      />

      <Screen onRefresh={() => void refetch()} refreshing={isRefetching}>
        <FilterChips<Tab>
          value={tab}
          onChange={setTab}
          options={(Object.keys(TAB_LABEL) as Tab[]).map((value) => ({
            value,
            label: t(TAB_LABEL[value]),
          }))}
        />

        {isLoading ? (
          <SkeletonList count={3} />
        ) : tab === 'rules' ? (
          <Card>
            <CardHeader
              title={t('settings.platform.subscriptionRulesTitle')}
              subtitle={t('settings.platform.subscriptionRulesDescription')}
              icon={CalendarClock}
            />
            {RULE_FIELDS.map(({ key }) => (
              <NumberField
                key={key}
                label={t(`settings.platform.rules.${key}.label`)}
                hint={t(`settings.platform.rules.${key}.hint`)}
                value={rules[key] ?? ''}
                onChangeValue={(value) =>
                  setRules((prev) => ({ ...prev, [key]: value }))
                }
              />
            ))}
            <Callout
              tone="info"
              title={t('settings.platform.rules.deleteNever')}
            />
            <Button
              label={t('common.actions.save')}
              size="lg"
              fullWidth
              haptic="success"
              loading={update.isPending}
              onPress={() =>
                save(
                  Object.fromEntries(
                    RULE_FIELDS.map(({ key }) => [
                      key,
                      Number(rules[key] ?? 0),
                    ]),
                  ) as UpdatePlatformSettingsPayload,
                )
              }
            />
          </Card>
        ) : tab === 'bot' ? (
          <>
            <Card>
              <CardHeader
                title={t('settings.platform.title')}
                icon={Bot}
                right={
                  <Badge
                    label={
                      data?.telegramBotTokenConfigured
                        ? t('settings.telephony.configured')
                        : t('settings.telephony.notConfigured')
                    }
                    tone={
                      data?.telegramBotTokenConfigured ? 'success' : 'warning'
                    }
                  />
                }
              />
              {data?.usingEnvFallback ? (
                <Callout
                  tone="warning"
                  title={t('settings.platform.envFallback')}
                />
              ) : null}
              {telegramStatus.data?.bot?.username ? (
                <StatRow
                  label={t('settings.platform.botUsername')}
                  value={`@${telegramStatus.data.bot.username}`}
                />
              ) : null}
              {telegramStatus.data?.webhook?.url ? (
                <StatRow
                  label={t('settings.company.customerBot.webhookUrl')}
                  value={telegramStatus.data.webhook.url}
                />
              ) : null}
              {telegramStatus.data?.webhook?.lastErrorMessage ? (
                <StatRow
                  label={t('settings.company.customerBot.healthError')}
                  value={telegramStatus.data.webhook.lastErrorMessage}
                  tone="destructive"
                />
              ) : null}
              {data?.telegramWebhookSecretConfigured ? (
                <StatRow
                  label={t('settings.company.customerBot.webhookSecret')}
                  value={t('settings.telephony.configured')}
                  tone="success"
                />
              ) : null}
            </Card>

            <Card>
              <TextField
                label={t('settings.platform.botUsername')}
                value={botUsername}
                onChangeText={setBotUsername}
                autoCapitalize="none"
                autoCorrect={false}
              />
              <TextField
                label={t('settings.company.customerBot.token')}
                hint={
                  data?.telegramBotTokenConfigured
                    ? (data.telegramBotTokenHint ?? undefined)
                    : t('settings.company.customerBot.tokenHint')
                }
                value={botToken}
                onChangeText={setBotToken}
                autoCapitalize="none"
                autoCorrect={false}
                secureTextEntry
              />
              <TextField
                label={t('settings.company.customerBot.webhookSecret')}
                hint={t('settings.company.customerBot.webhookSecretHint')}
                value={webhookSecret}
                onChangeText={setWebhookSecret}
                autoCapitalize="none"
                autoCorrect={false}
                secureTextEntry
              />
              <Button
                label={t('common.actions.save')}
                size="lg"
                fullWidth
                haptic="success"
                loading={update.isPending}
                onPress={() =>
                  save({
                    telegramBotUsername: botUsername.trim().replace(/^@/, ''),
                    telegramBotToken: botToken.trim() || undefined,
                    telegramWebhookSecret: webhookSecret.trim() || undefined,
                  })
                }
              />
              <View className="flex-row gap-2">
                <Button
                  label={t('settings.platform.syncCommands')}
                  variant="outline"
                  className="flex-1"
                  loading={syncCommands.isPending}
                  onPress={() => syncCommands.mutate()}
                />
                <Button
                  label={t('settings.platform.sendTest')}
                  icon={Send}
                  variant="outline"
                  className="flex-1"
                  loading={sendTest.isPending}
                  onPress={() => sendTest.mutate()}
                />
              </View>
            </Card>
          </>
        ) : tab === 'contacts' ? (
          <Card>
            <CardHeader
              title={t('settings.tabs.platformContacts')}
              icon={Phone}
            />
            <PhoneField
              label={t('settings.platform.supportPhone')}
              value={contacts.supportPhone ?? ''}
              onChangeValue={(value) =>
                setContacts((prev) => ({ ...prev, supportPhone: value }))
              }
            />
            <PhoneField
              label={t('settings.platform.salesPhone')}
              value={contacts.salesPhone ?? ''}
              onChangeValue={(value) =>
                setContacts((prev) => ({ ...prev, salesPhone: value }))
              }
            />
            <TextField
              label={t('settings.platform.contactTelegram')}
              hint={t('settings.platform.contactTelegramHint')}
              value={contacts.contactTelegram ?? ''}
              onChangeText={(value) =>
                setContacts((prev) => ({ ...prev, contactTelegram: value }))
              }
              autoCapitalize="none"
            />
            <TextField
              label={t('settings.platform.contactEmail')}
              value={contacts.contactEmail ?? ''}
              onChangeText={(value) =>
                setContacts((prev) => ({ ...prev, contactEmail: value }))
              }
              autoCapitalize="none"
              keyboardType="email-address"
            />
            <TextField
              label={t('settings.platform.contactInstagram')}
              value={contacts.contactInstagram ?? ''}
              onChangeText={(value) =>
                setContacts((prev) => ({ ...prev, contactInstagram: value }))
              }
              autoCapitalize="none"
            />
            <TextField
              label={t('settings.platform.contactWebsite')}
              value={contacts.contactWebsite ?? ''}
              onChangeText={(value) =>
                setContacts((prev) => ({ ...prev, contactWebsite: value }))
              }
              autoCapitalize="none"
              keyboardType="url"
            />
            <TextField
              label={t('settings.platform.platformVersion')}
              value={contacts.platformVersion ?? ''}
              onChangeText={(value) =>
                setContacts((prev) => ({ ...prev, platformVersion: value }))
              }
              autoCapitalize="none"
              placeholder="1.0.0"
            />
            <Button
              label={t('common.actions.save')}
              size="lg"
              fullWidth
              haptic="success"
              loading={update.isPending}
              onPress={() => save(contacts)}
            />
          </Card>
        ) : (
          <Card>
            <CardHeader
              title={t('settings.platform.aiTitle')}
              subtitle={t('settings.platform.aiDescription')}
              icon={Sparkles}
              right={
                <Badge
                  label={
                    data?.geminiApiKeyConfigured
                      ? t('settings.platform.configured')
                      : t('settings.platform.notConfigured')
                  }
                  tone={data?.geminiApiKeyConfigured ? 'success' : 'warning'}
                />
              }
            />
            <TextField
              label={t('settings.platform.geminiKey')}
              hint={t('settings.platform.geminiKeyHint')}
              placeholder={
                data?.geminiApiKeyHint ??
                t('settings.platform.geminiKeyPlaceholder')
              }
              value={geminiKey}
              onChangeText={setGeminiKey}
              autoCapitalize="none"
              autoCorrect={false}
              secureTextEntry
            />
            <TextField
              label={t('settings.platform.geminiModel')}
              hint={t('settings.platform.geminiModelHint')}
              placeholder={DEFAULT_GEMINI_MODEL}
              value={geminiModel}
              onChangeText={setGeminiModel}
              autoCapitalize="none"
              autoCorrect={false}
            />
            <NumberField
              label={t('settings.platform.aiLogRetentionDays')}
              hint={t('settings.platform.aiLogRetentionDaysHint')}
              value={aiRetention}
              onChangeValue={setAiRetention}
            />
            {data?.usingGeminiEnvFallback ? (
              <Callout
                tone="warning"
                title={t('settings.platform.geminiEnvFallback')}
              />
            ) : null}
            <Button
              label={t('settings.platform.saveAi')}
              size="lg"
              fullWidth
              haptic="success"
              loading={update.isPending}
              onPress={() => {
                save({
                  geminiModel: geminiModel.trim() || DEFAULT_GEMINI_MODEL,
                  aiAssistantLogRetentionDays: Number(aiRetention || 0),
                  ...(geminiKey.trim()
                    ? { geminiApiKey: geminiKey.trim() }
                    : {}),
                });
                setGeminiKey('');
              }}
            />
            <View className="flex-row gap-2">
              <Button
                label={
                  testAssistant.isPending
                    ? t('settings.platform.aiTesting')
                    : t('settings.platform.aiTest')
                }
                variant="outline"
                className="flex-1"
                loading={testAssistant.isPending}
                disabled={!data?.geminiApiKeyConfigured}
                onPress={() => testAssistant.mutate()}
              />
              {data?.geminiApiKeyConfigured && !data.usingGeminiEnvFallback ? (
                <Button
                  label={t('settings.platform.clearGeminiKey')}
                  icon={Trash2}
                  variant="ghost"
                  className="flex-1"
                  disabled={update.isPending}
                  onPress={() => setClearKeyOpen(true)}
                />
              ) : null}
            </View>
            {testAssistant.isSuccess && testAssistant.data?.answer ? (
              <Callout
                tone="success"
                title={t('settings.platform.aiTestOk')}
                description={testAssistant.data.answer}
              />
            ) : null}
          </Card>
        )}
      </Screen>

      <ConfirmSheet
        visible={clearKeyOpen}
        onClose={() => setClearKeyOpen(false)}
        title={t('settings.platform.clearGeminiKey')}
        description={t('settings.platform.geminiKeyHint')}
        confirmLabel={t('settings.platform.clearGeminiKey')}
        destructive
        loading={update.isPending}
        onConfirm={() => {
          update.mutate(
            { geminiApiKey: '' },
            { onSuccess: () => setClearKeyOpen(false) },
          );
        }}
      />
    </>
  );
}
