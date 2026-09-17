import * as Clipboard from 'expo-clipboard';
import {
  BookOpen,
  Bot,
  CalendarClock,
  CreditCard,
  ExternalLink,
  MessageSquare,
  Phone,
  Send,
  Sparkles,
  Trash2,
} from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Linking, View } from 'react-native';
import { useTestAssistant } from '@/modules/ai-assistant';
import type { UpdatePlatformSettingsPayload } from '@/modules/platform-settings';
import {
  usePlatformSettings,
  usePlatformTelegramStatus,
  useSendSmsTest,
  useSendTelegramTest,
  useSyncTelegramCommands,
  useSyncTelegramWebhook,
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
  Switch,
  Text,
  TextField,
  appToast,
} from '~/components/ui';
import { useTranslation } from '~/i18n';
import { useAuthStore } from '~/stores/auth-store';

type Tab = 'rules' | 'bot' | 'contacts' | 'ai' | 'sms' | 'click';

const DEFAULT_GEMINI_MODEL = 'gemini-1.5-flash';
const DEFAULT_ESKIZ_FROM = '4546';
const CLICK_CABINET_URL = 'https://my.click.uz/';
const CLICK_DOCS_URL = 'https://docs.click.uz/';
const CLICK_SETUP_STEPS = [
  'settings.platform.clickStep1',
  'settings.platform.clickStep2',
  'settings.platform.clickStep3',
  'settings.platform.clickStep4',
  'settings.platform.clickStep5',
] as const;

/** Qisqa chip yorliqlari — to'liq tab nomlari 4 ta SegmentedControl da siqilardi. */
const TAB_LABEL: Record<Tab, string> = {
  rules: 'settings.tabs.platformRules',
  bot: 'settings.tabs.platformBot',
  contacts: 'settings.tabs.platformContacts',
  ai: 'settings.tabs.platformAi',
  sms: 'settings.tabs.platformSms',
  click: 'settings.tabs.platformClick',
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
  const [clearEskizOpen, setClearEskizOpen] = useState(false);
  const [clearClickOpen, setClearClickOpen] = useState(false);

  const { data, isLoading, refetch, isRefetching } = usePlatformSettings(true);
  const update = useUpdatePlatformSettings();
  const telegramStatus = usePlatformTelegramStatus(tab === 'bot');
  const syncCommands = useSyncTelegramCommands();
  const syncWebhook = useSyncTelegramWebhook();
  const sendTest = useSendTelegramTest();
  const sendSmsTest = useSendSmsTest();
  const testAssistant = useTestAssistant();
  const authPhone = useAuthStore((s) => s.user?.phone ?? '');
  const [smsTestPhone, setSmsTestPhone] = useState(authPhone);

  const [rules, setRules] = useState<Record<string, string>>({});
  const [botUsername, setBotUsername] = useState('');
  const [botToken, setBotToken] = useState('');
  const [webhookSecret, setWebhookSecret] = useState('');
  const [publicApiBaseUrl, setPublicApiBaseUrl] = useState('');
  const [geminiKey, setGeminiKey] = useState('');
  const [geminiModel, setGeminiModel] = useState('');
  const [aiRetention, setAiRetention] = useState('');
  const [eskizEmail, setEskizEmail] = useState('');
  const [eskizPassword, setEskizPassword] = useState('');
  const [eskizFrom, setEskizFrom] = useState(DEFAULT_ESKIZ_FROM);
  const [clickEnabled, setClickEnabled] = useState(false);
  const [clickMerchantId, setClickMerchantId] = useState('');
  const [clickServiceId, setClickServiceId] = useState('');
  const [clickMerchantUserId, setClickMerchantUserId] = useState('');
  const [clickSecretKey, setClickSecretKey] = useState('');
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
    setPublicApiBaseUrl(data.publicApiBaseUrl ?? '');
    setGeminiKey('');
    setGeminiModel(data.geminiModel || DEFAULT_GEMINI_MODEL);
    setAiRetention(String(data.aiAssistantLogRetentionDays ?? 7));
    setEskizEmail(data.eskizEmail ?? '');
    setEskizPassword('');
    setEskizFrom(data.eskizFrom || DEFAULT_ESKIZ_FROM);
    setClickEnabled(data.clickEnabled ?? false);
    setClickMerchantId(data.clickMerchantId ?? '');
    setClickServiceId(data.clickServiceId ?? '');
    setClickMerchantUserId(data.clickMerchantUserId ?? '');
    setClickSecretKey('');
    setContacts({
      supportPhone: data.supportPhone ?? '',
      salesPhone: data.salesPhone ?? '',
      contactTelegram: data.contactTelegram ?? '',
      contactTelegramChannel: data.contactTelegramChannel ?? '',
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
                  label={t('settings.platform.webhookUrl')}
                  value={telegramStatus.data.webhook.url}
                />
              ) : null}
              {telegramStatus.data?.webhook?.lastErrorMessage ? (
                <StatRow
                  label={t('settings.platform.webhookErrors')}
                  value={telegramStatus.data.webhook.lastErrorMessage}
                  tone="destructive"
                />
              ) : null}
              {data?.telegramWebhookSecretConfigured ? (
                <StatRow
                  label={t('settings.platform.webhookSecret')}
                  value={t('settings.telephony.configured')}
                  tone="success"
                />
              ) : null}
            </Card>

            <Card>
              <TextField
                label={t('settings.platform.publicApiBaseUrl')}
                hint={t('settings.platform.publicApiBaseUrlHint')}
                placeholder={t('settings.platform.publicApiBaseUrlPlaceholder')}
                value={publicApiBaseUrl}
                onChangeText={setPublicApiBaseUrl}
                autoCapitalize="none"
                autoCorrect={false}
                keyboardType="url"
              />
              {data?.usingPublicApiEnvFallback ? (
                <Callout
                  tone="warning"
                  title={t('settings.platform.publicApiEnvFallback')}
                />
              ) : null}
              <TextField
                label={t('settings.platform.botUsername')}
                value={botUsername}
                onChangeText={setBotUsername}
                autoCapitalize="none"
                autoCorrect={false}
              />
              <TextField
                label={t('settings.platform.botToken')}
                hint={
                  data?.telegramBotTokenConfigured
                    ? (data.telegramBotTokenHint ?? undefined)
                    : t('settings.platform.botTokenHint')
                }
                value={botToken}
                onChangeText={setBotToken}
                autoCapitalize="none"
                autoCorrect={false}
                secureTextEntry
              />
              <TextField
                label={t('settings.platform.webhookSecret')}
                hint={t('settings.platform.webhookSecretHint')}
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
                    publicApiBaseUrl: publicApiBaseUrl.trim(),
                    telegramBotUsername: botUsername.trim().replace(/^@/, ''),
                    telegramBotToken: botToken.trim() || undefined,
                    telegramWebhookSecret: webhookSecret.trim() || undefined,
                  })
                }
              />
              <View className="flex-row flex-wrap gap-2">
                <Button
                  label={t('settings.platform.syncWebhook')}
                  variant="outline"
                  className="flex-1"
                  loading={syncWebhook.isPending}
                  onPress={() => syncWebhook.mutate()}
                />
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
              label={t('settings.platform.contactTelegramChannel')}
              hint={t('settings.platform.contactTelegramChannelHint')}
              value={contacts.contactTelegramChannel ?? ''}
              onChangeText={(value) =>
                setContacts((prev) => ({
                  ...prev,
                  contactTelegramChannel: value,
                }))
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
        ) : tab === 'ai' ? (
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
        ) : null}

        {tab === 'sms' && (
          <>
            <Card className="gap-3">
              <CardHeader
                icon={BookOpen}
                title={t('settings.platform.smsGuideTitle')}
                subtitle={t('settings.platform.smsGuideDescription')}
              />
              <Callout
                tone="info"
                title={`1. ${t('settings.platform.smsStep1')}`}
              />
              <Callout
                tone="info"
                title={`2. ${t('settings.platform.smsStep2')}`}
              />
              <Callout
                tone="info"
                title={`3. ${t('settings.platform.smsStep3')}`}
              />
              <Callout
                tone="warning"
                title={t('settings.platform.smsPasswordTitle')}
                description={t('settings.platform.smsPasswordBody')}
              />
              <Button
                label={t('settings.platform.smsOpenCabinet')}
                icon={ExternalLink}
                variant="outline"
                onPress={() => void Linking.openURL('https://my.eskiz.uz/')}
              />
            </Card>
            <Card className="gap-3">
              <CardHeader
                icon={Send}
                title={t('settings.platform.smsSendTestTitle')}
                subtitle={t('settings.platform.smsSendTestHint')}
              />
              <Callout
                tone="info"
                title={t('settings.platform.smsSendTestTextLabel')}
                description="Bu Eskiz dan test"
              />
              <PhoneField
                label={t('settings.platform.smsTestPhone')}
                hint={t('settings.platform.smsSendTestNote')}
                value={smsTestPhone}
                onChangeValue={setSmsTestPhone}
              />
              <Button
                label={t('settings.platform.smsSendTest')}
                icon={Send}
                loading={sendSmsTest.isPending}
                disabled={!data?.eskizConfigured}
                onPress={() => {
                  const phone = smsTestPhone.trim() || authPhone;
                  if (!phone) {
                    appToast.error(t('settings.platform.smsTestPhoneRequired'));
                    return;
                  }
                  sendSmsTest.mutate(phone);
                }}
              />
            </Card>
            <Card className="gap-3">
              <CardHeader
                icon={MessageSquare}
                title={t('settings.platform.smsTitle')}
                subtitle={t('settings.platform.smsDescription')}
                right={
                  <Badge
                    label={
                      data?.eskizConfigured
                        ? t('settings.platform.configured')
                        : t('settings.platform.notConfigured')
                    }
                    tone={data?.eskizConfigured ? 'success' : 'warning'}
                  />
                }
              />
              <Callout
                tone={data?.eskizConfigured ? 'success' : 'warning'}
                title={t('settings.platform.smsStatus')}
                description={
                  data?.eskizConfigured
                    ? t('settings.platform.smsStatusOn')
                    : t('settings.platform.smsStatusOff')
                }
              />
              <TextField
                label={t('settings.platform.eskizEmail')}
                hint={t('settings.platform.eskizEmailHint')}
                placeholder={t('settings.platform.eskizEmailPlaceholder')}
                value={eskizEmail}
                onChangeText={setEskizEmail}
                autoCapitalize="none"
                keyboardType="email-address"
              />
              <TextField
                label={t('settings.platform.eskizPassword')}
                hint={t('settings.platform.eskizPasswordHint')}
                placeholder={
                  data?.eskizPasswordHint ??
                  t('settings.platform.eskizPasswordPlaceholder')
                }
                value={eskizPassword}
                onChangeText={setEskizPassword}
                secureTextEntry
                autoCapitalize="none"
              />
              <TextField
                label={t('settings.platform.eskizFrom')}
                hint={t('settings.platform.eskizFromHint')}
                placeholder={DEFAULT_ESKIZ_FROM}
                value={eskizFrom}
                onChangeText={setEskizFrom}
                autoCapitalize="none"
              />
              {data?.usingEskizEnvFallback ? (
                <Callout
                  tone="warning"
                  title={t('settings.platform.eskizEnvFallback')}
                />
              ) : null}
              <View className="flex-row flex-wrap gap-2">
                <Button
                  label={t('settings.platform.saveSms')}
                  className="flex-1"
                  loading={update.isPending}
                  onPress={() =>
                    save({
                      eskizEmail: eskizEmail.trim(),
                      eskizFrom: eskizFrom.trim() || DEFAULT_ESKIZ_FROM,
                      ...(eskizPassword.trim()
                        ? { eskizPassword: eskizPassword.trim() }
                        : {}),
                    })
                  }
                />
                {data?.eskizConfigured && !data.usingEskizEnvFallback ? (
                  <Button
                    label={t('settings.platform.clearEskizPassword')}
                    icon={Trash2}
                    variant="ghost"
                    className="flex-1"
                    disabled={update.isPending}
                    onPress={() => setClearEskizOpen(true)}
                  />
                ) : null}
              </View>
            </Card>
          </>
        )}

        {tab === 'click' && (
          <>
            <Card className="gap-3">
              <CardHeader
                icon={BookOpen}
                title={t('settings.platform.clickGuideTitle')}
                subtitle={t('settings.platform.clickGuideDescription')}
              />
              {CLICK_SETUP_STEPS.map((key, index) => (
                <Callout
                  key={key}
                  tone="info"
                  title={`${index + 1}. ${t(key)}`}
                />
              ))}
              <View className="flex-row flex-wrap gap-2">
                <Button
                  label={t('settings.platform.clickOpenCabinet')}
                  icon={ExternalLink}
                  variant="outline"
                  className="flex-1"
                  onPress={() => void Linking.openURL(CLICK_CABINET_URL)}
                />
                <Button
                  label={t('settings.platform.clickOpenDocs')}
                  icon={ExternalLink}
                  variant="outline"
                  className="flex-1"
                  onPress={() => void Linking.openURL(CLICK_DOCS_URL)}
                />
              </View>
            </Card>

            <Card className="gap-3">
              <CardHeader
                icon={CreditCard}
                title={t('settings.platform.clickTitle')}
                subtitle={t('settings.platform.clickDescription')}
                right={
                  <Badge
                    label={
                      data?.clickConfigured && data.clickEnabled
                        ? t('settings.platform.clickStatusOn')
                        : t('settings.platform.clickStatusOff')
                    }
                    tone={
                      data?.clickConfigured && data.clickEnabled
                        ? 'success'
                        : 'warning'
                    }
                  />
                }
              />
              <View className="flex-row items-center justify-between py-1">
                <View className="flex-1 pr-3">
                  <Text variant="body">
                    {t('settings.platform.clickEnabled')}
                  </Text>
                  <Text variant="caption" tone="muted">
                    {t('settings.platform.clickEnabledHint')}
                  </Text>
                </View>
                <Switch
                  value={clickEnabled}
                  onValueChange={setClickEnabled}
                />
              </View>
              {data?.usingClickEnvFallback ? (
                <Callout
                  tone="warning"
                  title={t('settings.platform.envFallback')}
                  description={t('settings.platform.clickEnvFallback')}
                />
              ) : null}
              <TextField
                label={t('settings.platform.clickMerchantId')}
                value={clickMerchantId}
                onChangeText={setClickMerchantId}
                autoCapitalize="none"
                autoCorrect={false}
                keyboardType="number-pad"
                placeholder="12345"
              />
              <TextField
                label={t('settings.platform.clickServiceId')}
                value={clickServiceId}
                onChangeText={setClickServiceId}
                autoCapitalize="none"
                autoCorrect={false}
                keyboardType="number-pad"
                placeholder="67890"
              />
              <TextField
                label={t('settings.platform.clickMerchantUserId')}
                hint={t('settings.platform.clickMerchantUserIdHint')}
                value={clickMerchantUserId}
                onChangeText={setClickMerchantUserId}
                autoCapitalize="none"
                autoCorrect={false}
                keyboardType="number-pad"
                placeholder="11111"
              />
              <TextField
                label={t('settings.platform.clickSecretKey')}
                hint={t('settings.platform.clickSecretHint')}
                placeholder={
                  data?.clickSecretKeyHint ??
                  t('settings.platform.clickSecretPlaceholder')
                }
                value={clickSecretKey}
                onChangeText={setClickSecretKey}
                secureTextEntry
                autoCapitalize="none"
                autoCorrect={false}
                suffix={
                  <Badge
                    label={
                      data?.clickSecretKeyHint
                        ? t('settings.platform.configured')
                        : t('settings.platform.notConfigured')
                    }
                    tone={data?.clickSecretKeyHint ? 'success' : 'neutral'}
                  />
                }
              />
              <StatRow
                label={t('settings.platform.clickWebhookTitle')}
                value={
                  data?.clickWebhookUrl ??
                  t('settings.platform.clickWebhookMissing')
                }
              />
              <Callout
                tone="info"
                title={t('settings.platform.clickWebhookHint')}
              />
              {!data?.publicApiBaseUrl ? (
                <Callout
                  tone="warning"
                  title={t('settings.platform.clickNeedApiUrl')}
                  description={t('settings.platform.clickNeedApiUrlBody')}
                />
              ) : null}
              {data?.clickWebhookUrl ? (
                <Button
                  label={t('common.actions.copy')}
                  variant="outline"
                  onPress={() => {
                    void Clipboard.setStringAsync(data.clickWebhookUrl ?? '');
                    appToast.success('settings.platform.clickWebhookCopied');
                  }}
                />
              ) : null}
              <View className="flex-row flex-wrap gap-2">
                <Button
                  label={t('settings.platform.clickSave')}
                  className="flex-1"
                  loading={update.isPending}
                  onPress={() => {
                    save({
                      clickEnabled,
                      clickMerchantId: clickMerchantId.trim(),
                      clickServiceId: clickServiceId.trim(),
                      clickMerchantUserId: clickMerchantUserId.trim(),
                      ...(clickSecretKey.trim()
                        ? { clickSecretKey: clickSecretKey.trim() }
                        : {}),
                    });
                    setClickSecretKey('');
                  }}
                />
                {data?.clickSecretKeyHint && !data.usingClickEnvFallback ? (
                  <Button
                    label={t('settings.platform.clickClearSecret')}
                    icon={Trash2}
                    variant="ghost"
                    className="flex-1"
                    disabled={update.isPending}
                    onPress={() => setClearClickOpen(true)}
                  />
                ) : null}
              </View>
            </Card>
          </>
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

      <ConfirmSheet
        visible={clearEskizOpen}
        onClose={() => setClearEskizOpen(false)}
        title={t('settings.platform.clearEskizPassword')}
        description={t('settings.platform.eskizPasswordHint')}
        confirmLabel={t('settings.platform.clearEskizPassword')}
        destructive
        loading={update.isPending}
        onConfirm={() => {
          update.mutate(
            { eskizPassword: '' },
            { onSuccess: () => setClearEskizOpen(false) },
          );
        }}
      />

      <ConfirmSheet
        visible={clearClickOpen}
        onClose={() => setClearClickOpen(false)}
        title={t('settings.platform.clickClearSecret')}
        description={t('settings.platform.clickSecretHint')}
        confirmLabel={t('settings.platform.clickClearSecret')}
        destructive
        loading={update.isPending}
        onConfirm={() => {
          update.mutate(
            { clickSecretKey: '' },
            { onSuccess: () => setClearClickOpen(false) },
          );
        }}
      />
    </>
  );
}
