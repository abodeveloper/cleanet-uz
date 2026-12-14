import { Link } from 'react-router-dom';
import {
  ArrowRight,
  AudioLines,
  Gauge,
  KeyRound,
  MessagesSquare,
  ScrollText,
  Search,
  Workflow,
} from 'lucide-react';
import { useTranslation } from '@/i18n';
import {
  InfoCallout,
  LoadingState,
  SectionHeader,
  UnsavedChangesBar,
} from '@/components/common';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { PasswordInput } from '@/components/ui/password-input';
import { Switch } from '@/components/ui/switch';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useServerDraft } from '@/hooks/useServerDraft';
import {
  type AiTaskChoice,
  type LlmProvider,
  type PlatformSettingsView,
  type SideTaskProvider,
  type UpdatePlatformSettingsPayload,
  usePlatformSettings,
  useUpdatePlatformSettings,
} from '@/modules/platform-settings';
import { useTestAssistant } from '@/modules/ai-assistant';

const PROVIDERS: LlmProvider[] = ['gemini', 'anthropic', 'deepinfra'];

const AZURE_TTS_VOICES = [
  'uz-UZ-MadinaNeural',
  'uz-UZ-SardorNeural',
] as const;

/** Gemini TTS — suhbat modeli emas, audio chiqishli TTS modeli (backend bilan bir xil). */
const DEFAULT_GEMINI_TTS_MODEL = 'gemini-3.8-flash-tts';

/** Provayder — brend nomi, tarjima qilinmaydi. */
const PROVIDER_NAMES: Record<SideTaskProvider, string> = {
  gemini: 'Gemini',
  anthropic: 'Claude',
  deepinfra: 'DeepInfra',
  azure: 'Azure Speech',
};

const DEFAULT_CHAT_MODEL: Record<LlmProvider, string> = {
  gemini: 'gemini-3.6-flash',
  anthropic: 'claude-opus-5-5',
  deepinfra: 'deepseek-ai/DeepSeek-V4-Flash',
};

const KEY_FIELD = {
  gemini: 'geminiApiKey',
  anthropic: 'anthropicApiKey',
  deepinfra: 'deepinfraApiKey',
} as const;

const MODEL_FIELD = {
  gemini: 'geminiModel',
  anthropic: 'anthropicModel',
  deepinfra: 'deepinfraModel',
} as const;

/** «0,03» ham «0.03» ham o‘qilsin. */
function parseNum(raw: string): number {
  const n = Number(raw.trim().replace(',', '.'));
  return Number.isFinite(n) ? n : 0;
}

function parseNumOrNull(raw: string): number | null {
  const v = raw.trim().replace(',', '.');
  if (v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

const str = (v: number | null | undefined) => (v == null ? '' : String(v));

function serverDraft(s: PlatformSettingsView) {
  return {
    geminiKey: '',
    anthropicKey: '',
    deepinfraKey: '',
    azureKey: '',
    azureRegion: s.azureSpeechRegion ?? '',
    chatProvider: s.llmProvider,
    geminiModel: s.geminiModel || DEFAULT_CHAT_MODEL.gemini,
    anthropicModel: s.anthropicModel || DEFAULT_CHAT_MODEL.anthropic,
    deepinfraModel: s.deepinfraModel || DEFAULT_CHAT_MODEL.deepinfra,
    priceIn: str(s.aiPriceInputPerM),
    priceOut: str(s.aiPriceOutputPerM),
    priceCached: str(s.aiPriceCachedInputPerM),
    embedProvider: s.aiTasks.embed.provider,
    embedModel: s.aiTasks.embed.savedModel ?? '',
    embedIn: str(s.aiEmbedPriceInputPerM),
    speechProvider: s.aiTasks.speech.provider,
    speechModel: s.aiTasks.speech.savedModel ?? '',
    speechIn: str(s.aiSpeechPriceInputPerM),
    speechOut: str(s.aiSpeechPriceOutputPerM),
    ttsProvider: s.aiTasks.tts?.provider ?? 'off',
    // Default provayderga bog'liq: Azure — ovoz nomi, Gemini — TTS modeli.
    // Eskirgan provayder qiymati yangisiga yuborilib API xato bermasligi uchun.
    ttsModel:
      s.aiTasks.tts?.savedModel ??
      (s.aiTasks.tts?.provider === 'gemini'
        ? DEFAULT_GEMINI_TTS_MODEL
        : AZURE_TTS_VOICES[0]),
    ttsIn: str(s.aiTtsPriceInputPerM),
    monthlyUsd: String(s.aiMonthlyCompanyUsd ?? 5),
    dailyUser: String(s.aiDailyUserLimit ?? 30),
    retention: String(s.aiAssistantLogRetentionDays ?? 7),
    enabledForNew: s.aiEnabledForNew !== false,
  };
}

type Draft = ReturnType<typeof serverDraft>;

/**
 * Platforma AI sozlamasi — BITTA forma, pastda bitta saqlash paneli.
 * Tartib savollar bo'yicha: kalitlar → har ish (suhbat, qidiruv, ovoz)
 * provayderi, modeli va NARXI bir qatorda → chegaralar → jurnal.
 * Ilgari uch karta va uch «Saqlash» bor edi, narx esa modeldan uzoqda —
 * chegaralar orasida turardi. Natija (sarf) — menyudagi «AI nazorat».
 */
export function PlatformAiTab() {
  const { data: settings, isLoading } = usePlatformSettings(true);
  if (isLoading || !settings) return <LoadingState kind="data" />;
  return <PlatformAiForm settings={settings} />;
}

function PlatformAiForm({ settings }: { settings: PlatformSettingsView }) {
  const { t } = useTranslation();
  const update = useUpdatePlatformSettings();
  const testAssistant = useTestAssistant();
  const server = serverDraft(settings);
  const { value: form, patch, reset } = useServerDraft(server);
  const changed = (k: keyof Draft) => form[k] !== server[k];
  const dirty = (Object.keys(server) as Array<keyof Draft>).some(changed);

  const azureRegionReady =
    form.azureRegion.trim() !== '' ||
    Boolean(settings.azureSpeechRegion?.trim());
  const keyReady: Record<SideTaskProvider, boolean> = {
    gemini: settings.geminiApiKeyConfigured || form.geminiKey.trim() !== '',
    anthropic:
      settings.anthropicApiKeyConfigured || form.anthropicKey.trim() !== '',
    deepinfra:
      settings.deepinfraApiKeyConfigured || form.deepinfraKey.trim() !== '',
    azure:
      (settings.azureSpeechApiKeyConfigured || form.azureKey.trim() !== '') &&
      azureRegionReady,
  };

  const chat = form.chatProvider;
  const chatModelField = MODEL_FIELD[chat];

  // Provayder almashsa suhbat narxi eski modelniki — server uni tozalaydi,
  // forma ham shuni ko'rsatadi (qaytsa saqlangan narx qaytadi).
  const setChatProvider = (p: LlmProvider) =>
    patch({
      chatProvider: p,
      priceIn: p === server.chatProvider ? server.priceIn : '',
      priceOut: p === server.chatProvider ? server.priceOut : '',
      priceCached: p === server.chatProvider ? server.priceCached : '',
    });

  const handleSave = async () => {
    // Faqat O'ZGARGAN maydonlar ketadi: provayder almashganda server
    // narxni ko'chiradi, o'zgarmagan eski narx uni bosib qo'ymasin.
    const p: UpdatePlatformSettingsPayload = {};
    for (const prov of PROVIDERS) {
      const key = form[`${prov}Key`].trim();
      if (key) p[KEY_FIELD[prov]] = key;
      const mf = MODEL_FIELD[prov];
      if (changed(mf)) p[mf] = form[mf].trim() || DEFAULT_CHAT_MODEL[prov];
    }
    if (changed('chatProvider')) p.llmProvider = form.chatProvider;
    if (changed('priceIn') || changed('priceOut')) {
      p.aiPriceInputPerM = parseNumOrNull(form.priceIn);
      p.aiPriceOutputPerM = parseNumOrNull(form.priceOut);
    }
    if (
      changed('priceCached') ||
      changed('priceIn') ||
      changed('priceOut')
    ) {
      p.aiPriceCachedInputPerM = parseNumOrNull(form.priceCached);
    }
    if (changed('embedProvider')) p.aiEmbedProvider = form.embedProvider;
    if (changed('embedModel')) p.aiEmbedModel = form.embedModel.trim() || null;
    if (changed('embedIn')) {
      p.aiEmbedPriceInputPerM = parseNumOrNull(form.embedIn);
    }
    if (changed('speechProvider')) p.aiSpeechProvider = form.speechProvider;
    if (changed('speechModel')) {
      p.aiSpeechModel = form.speechModel.trim() || null;
    }
    if (changed('speechIn') || changed('speechOut')) {
      p.aiSpeechPriceInputPerM = parseNumOrNull(form.speechIn);
      p.aiSpeechPriceOutputPerM = parseNumOrNull(form.speechOut);
    }
    if (changed('ttsProvider')) p.aiTtsProvider = form.ttsProvider;
    if (changed('ttsModel')) p.aiTtsModel = form.ttsModel.trim() || null;
    if (changed('ttsIn')) {
      p.aiTtsPriceInputPerM = parseNumOrNull(form.ttsIn);
    }
    if (form.azureKey.trim()) p.azureSpeechApiKey = form.azureKey.trim();
    if (changed('azureRegion')) {
      p.azureSpeechRegion = form.azureRegion.trim() || null;
    }
    if (changed('monthlyUsd')) p.aiMonthlyCompanyUsd = parseNum(form.monthlyUsd);
    if (changed('dailyUser')) p.aiDailyUserLimit = parseNum(form.dailyUser);
    if (changed('enabledForNew')) p.aiEnabledForNew = form.enabledForNew;
    if (changed('retention')) {
      p.aiAssistantLogRetentionDays = Math.max(
        0,
        Math.min(3650, Math.round(parseNum(form.retention))),
      );
    }
    await update.mutateAsync(p);
    reset();
  };

  const isEmpty = (v: string) => parseNumOrNull(v) == null;

  /**
   * Qidiruv/ovoz narxi bo'sh bo'lsa nima bo'lishini aytadi: suhbat bilan
   * bir provayderda — suhbat narxi (taxmin), aks holda sarf hisobga kirmaydi.
   */
  const sidePriceNote = (provider: AiTaskChoice, empty: boolean) => {
    if (provider === 'off' || !empty) return null;
    return provider === chat
      ? t('settings.platform.aiPage.priceEmptySame')
      : t('settings.platform.aiPage.priceEmptyOther');
  };

  const chatPriceEmpty = isEmpty(form.priceIn) && isEmpty(form.priceOut);
  const chatWithoutPrice =
    chat === 'gemini' && chatPriceEmpty && parseNum(form.monthlyUsd) > 0;

  const keyConfigured: Record<SideTaskProvider, boolean> = {
    gemini: settings.geminiApiKeyConfigured,
    anthropic: settings.anthropicApiKeyConfigured,
    deepinfra: settings.deepinfraApiKeyConfigured,
    azure: settings.azureSpeechApiKeyConfigured && azureRegionReady,
  };
  const keyHint: Record<SideTaskProvider, string | null> = {
    gemini: settings.geminiApiKeyHint,
    anthropic: settings.anthropicApiKeyHint,
    deepinfra: settings.deepinfraApiKeyHint,
    azure: settings.azureSpeechApiKeyHint,
  };
  const keyEnv: Record<LlmProvider, boolean> = {
    gemini: settings.usingGeminiEnvFallback,
    anthropic: settings.usingAnthropicEnvFallback,
    deepinfra: settings.usingDeepinfraEnvFallback,
  };

  return (
    <div className="space-y-6">
      {/* 1. Kalitlar */}
      <Card>
        <SectionHeader
          icon={KeyRound}
          title={t('settings.platform.aiPage.keysTitle')}
          description={t('settings.platform.aiPage.keysDescription')}
        />
        <CardContent className="space-y-3">
          {PROVIDERS.map((prov) => (
            <div
              key={prov}
              className="rounded-xl border border-border/70 p-4"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <label
                    className="text-sm font-semibold"
                    htmlFor={`ai-key-${prov}`}
                  >
                    {PROVIDER_NAMES[prov]}
                  </label>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {t(`settings.platform.aiPage.keyAbout.${prov}`)}
                  </p>
                </div>
                <Badge variant={keyConfigured[prov] ? 'success' : 'muted'}>
                  {keyConfigured[prov]
                    ? t('settings.platform.aiPage.keyReady')
                    : t('settings.platform.aiPage.keyMissing')}
                </Badge>
              </div>
              <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-center">
                <div className="min-w-0 flex-1">
                  <PasswordInput
                    id={`ai-key-${prov}`}
                    autoComplete="off"
                    placeholder={
                      keyHint[prov] ??
                      t('settings.platform.aiPage.keyPlaceholder')
                    }
                    value={form[`${prov}Key`]}
                    onChange={(e) =>
                      patch({ [`${prov}Key`]: e.target.value } as Partial<Draft>)
                    }
                  />
                </div>
                {keyConfigured[prov] && !keyEnv[prov] && (
                  <Button
                    type="button"
                    variant="outline"
                    disabled={update.isPending}
                    onClick={() =>
                      void update.mutateAsync({ [KEY_FIELD[prov]]: '' })
                    }
                  >
                    {t('settings.platform.aiPage.clearKey')}
                  </Button>
                )}
              </div>
              {keyEnv[prov] && (
                <p className="mt-2 text-xs text-muted-foreground">
                  {t('settings.platform.aiPage.envFallback')}
                </p>
              )}
            </div>
          ))}

          <div className="rounded-xl border border-border/70 p-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <label
                  className="text-sm font-semibold"
                  htmlFor="ai-key-azure"
                >
                  {PROVIDER_NAMES.azure}
                </label>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {t('settings.platform.aiPage.keyAbout.azure')}
                </p>
              </div>
              <Badge variant={keyConfigured.azure ? 'success' : 'muted'}>
                {keyConfigured.azure
                  ? t('settings.platform.aiPage.keyReady')
                  : t('settings.platform.aiPage.keyMissing')}
              </Badge>
            </div>
            <div className="mt-3 grid gap-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,160px)]">
              <PasswordInput
                id="ai-key-azure"
                autoComplete="off"
                placeholder={
                  keyHint.azure ??
                  t('settings.platform.aiPage.keyPlaceholder')
                }
                value={form.azureKey}
                onChange={(e) => patch({ azureKey: e.target.value })}
              />
              <Input
                aria-label={t('settings.platform.aiPage.azureRegion')}
                placeholder="eastus"
                value={form.azureRegion}
                onChange={(e) => patch({ azureRegion: e.target.value })}
                autoComplete="off"
              />
            </div>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              {settings.azureSpeechApiKeyConfigured &&
                !settings.usingAzureSpeechEnvFallback && (
                  <Button
                    type="button"
                    variant="outline"
                    disabled={update.isPending}
                    onClick={() =>
                      void update.mutateAsync({ azureSpeechApiKey: '' })
                    }
                  >
                    {t('settings.platform.aiPage.clearKey')}
                  </Button>
                )}
              {settings.usingAzureSpeechEnvFallback && (
                <p className="text-xs text-muted-foreground">
                  {t('settings.platform.aiPage.envFallback')}
                </p>
              )}
            </div>
            <p className="mt-2 text-xs text-muted-foreground">
              {t('settings.platform.aiPage.azureRegionHint')}
            </p>
          </div>
        </CardContent>
      </Card>

      {/* 2. AI ishlari — har ish o'z blokida: provayder, model, narx */}
      <Card>
        <SectionHeader
          icon={Workflow}
          title={t('settings.platform.aiPage.tasksTitle')}
          description={t('settings.platform.aiPage.tasksDescription')}
        />
        <CardContent className="space-y-4">
          <TaskBlock
            icon={MessagesSquare}
            title={t('settings.platform.aiPage.chat')}
            hint={t('settings.platform.aiPage.chatHint')}
            status={statusOf(t, chat, keyReady[chat])}
            action={
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={
                  testAssistant.isPending || !settings.aiTasks.chat.ready
                }
                onClick={() => testAssistant.mutate()}
              >
                {testAssistant.isPending
                  ? t('settings.platform.aiTesting')
                  : t('settings.platform.aiPage.test')}
              </Button>
            }
          >
            <div className="grid gap-x-3 gap-y-4 sm:grid-cols-[minmax(0,200px)_minmax(0,1fr)]">
              <Field label={t('settings.platform.aiPage.provider')}>
                <Select
                  value={chat}
                  onValueChange={(v) => setChatProvider(v as LlmProvider)}
                >
                  <SelectTrigger
                    aria-label={t('settings.platform.aiPage.provider')}
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {PROVIDERS.map((p) => (
                      <SelectItem key={p} value={p}>
                        {providerOption(t, p, keyReady[p])}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
              <Field label={t('settings.platform.aiPage.model')}>
                <Input
                  aria-label={t('settings.platform.aiPage.model')}
                  placeholder={DEFAULT_CHAT_MODEL[chat]}
                  value={form[chatModelField]}
                  onChange={(e) =>
                    patch({
                      [chatModelField]: e.target.value,
                    } as Partial<Draft>)
                  }
                  autoComplete="off"
                />
              </Field>
            </div>
            <div className="grid gap-x-3 gap-y-4 sm:grid-cols-3 lg:max-w-[540px]">
              <Field label={t('settings.platform.aiPage.priceInHead')}>
                <PriceInput
                  label={t('settings.platform.aiPage.priceInHead')}
                  value={form.priceIn}
                  onChange={(priceIn) => patch({ priceIn })}
                />
              </Field>
              <Field label={t('settings.platform.aiPage.priceCachedHead')}>
                <PriceInput
                  label={t('settings.platform.aiPage.priceCachedHead')}
                  value={form.priceCached}
                  onChange={(priceCached) => patch({ priceCached })}
                />
              </Field>
              <Field label={t('settings.platform.aiPage.priceOutHead')}>
                <PriceInput
                  label={t('settings.platform.aiPage.priceOutHead')}
                  value={form.priceOut}
                  onChange={(priceOut) => patch({ priceOut })}
                />
              </Field>
            </div>
            {chatWithoutPrice ? (
              <InfoCallout tone="warning" size="sm">
                {t('settings.platform.aiPage.noPriceWarning')}
              </InfoCallout>
            ) : (
              <div className="space-y-1">
                <Note>
                  {chat === 'gemini'
                    ? t('settings.platform.aiPage.chatPriceGemini')
                    : t('settings.platform.aiPage.chatPriceOfficial')}
                </Note>
                <Note>
                  {chat === 'anthropic'
                    ? t('settings.platform.aiPage.chatCacheClaude')
                    : t('settings.platform.aiPage.chatCacheOther')}
                </Note>
              </div>
            )}
            {testAssistant.isSuccess && testAssistant.data?.answer && (
              <InfoCallout
                tone="primary"
                size="sm"
                title={t('settings.platform.aiTestOk')}
              >
                {testAssistant.data.answer}
              </InfoCallout>
            )}
          </TaskBlock>

          <SideTaskBlock
            icon={Search}
            title={t('settings.platform.aiPage.embed')}
            hint={t('settings.platform.aiPage.embedHint')}
            about={t('settings.platform.aiPage.embedAbout')}
            providers={settings.aiTasks.embed.providers}
            choice={form.embedProvider}
            keyReady={keyReady}
            model={form.embedModel}
            modelPlaceholder={
              form.embedProvider === settings.aiTasks.embed.provider
                ? (settings.aiTasks.embed.model ?? '')
                : t('settings.platform.aiPage.modelDefault')
            }
            onChoice={(embedProvider) => patch({ embedProvider })}
            onModel={(embedModel) => patch({ embedModel })}
            priceNote={sidePriceNote(form.embedProvider, isEmpty(form.embedIn))}
            priceIn={
              <PriceInput
                label={t('settings.platform.aiPage.priceInHead')}
                value={form.embedIn}
                onChange={(embedIn) => patch({ embedIn })}
              />
            }
          />

          <SideTaskBlock
            icon={AudioLines}
            title={t('settings.platform.aiPage.speech')}
            hint={t('settings.platform.aiPage.speechHint')}
            about={t('settings.platform.aiPage.speechAbout')}
            providers={settings.aiTasks.speech.providers}
            choice={form.speechProvider}
            keyReady={keyReady}
            model={form.speechModel}
            modelPlaceholder={
              form.speechProvider === 'azure'
                ? 'azure-fast-transcription'
                : form.speechProvider === settings.aiTasks.speech.provider
                  ? (settings.aiTasks.speech.model ?? '')
                  : t('settings.platform.aiPage.modelDefault')
            }
            hideModel={form.speechProvider === 'azure'}
            onChoice={(speechProvider) => patch({ speechProvider })}
            onModel={(speechModel) => patch({ speechModel })}
            priceNote={sidePriceNote(
              form.speechProvider,
              isEmpty(form.speechIn) && isEmpty(form.speechOut),
            )}
            priceIn={
              <PriceInput
                label={t('settings.platform.aiPage.priceInHead')}
                value={form.speechIn}
                onChange={(speechIn) => patch({ speechIn })}
              />
            }
            priceOut={
              form.speechProvider === 'azure' ? undefined : (
                <PriceInput
                  label={t('settings.platform.aiPage.priceOutHead')}
                  value={form.speechOut}
                  onChange={(speechOut) => patch({ speechOut })}
                />
              )
            }
          />

          <SideTaskBlock
            icon={AudioLines}
            title={t('settings.platform.aiPage.tts')}
            hint={t('settings.platform.aiPage.ttsHint')}
            about={t('settings.platform.aiPage.ttsAbout')}
            providers={settings.aiTasks.tts?.providers ?? ['azure', 'gemini']}
            choice={form.ttsProvider}
            keyReady={keyReady}
            model={form.ttsModel}
            modelPlaceholder={
              form.ttsProvider === 'gemini'
                ? DEFAULT_GEMINI_TTS_MODEL
                : AZURE_TTS_VOICES[0]
            }
            // Azure — ovoz tanlash (Select); Gemini — model nomi (matn).
            modelOptions={
              form.ttsProvider === 'azure' ? [...AZURE_TTS_VOICES] : undefined
            }
            onChoice={(next) =>
              patch({
                ttsProvider: next,
                // Provayder almashsa model ham yangisiniki bo'lsin: eskisi
                // (masalan Azure ovozi) Gemini'ga yuborilib xato berardi.
                ttsModel:
                  next === form.ttsProvider
                    ? form.ttsModel
                    : next === 'gemini'
                      ? DEFAULT_GEMINI_TTS_MODEL
                      : next === 'azure'
                        ? AZURE_TTS_VOICES[0]
                        : '',
              })
            }
            onModel={(ttsModel) => patch({ ttsModel })}
            priceNote={
              isEmpty(form.ttsIn)
                ? t('settings.platform.aiPage.ttsPriceHint')
                : null
            }
            priceIn={
              <PriceInput
                label={t('settings.platform.aiPage.priceInHead')}
                value={form.ttsIn}
                onChange={(ttsIn) => patch({ ttsIn })}
              />
            }
          />
        </CardContent>
      </Card>

      {/* 3. Chegaralar */}
      <Card>
        <SectionHeader
          icon={Gauge}
          title={t('settings.platform.aiPage.limitsTitle')}
          description={t('settings.platform.aiPage.limitsDescription')}
          action={
            <Button type="button" variant="outline" size="sm" asChild>
              <Link to="/platform/ai">
                {t('settings.platform.aiLimitsOpenOversight')}
                <ArrowRight className="size-3.5" />
              </Link>
            </Button>
          }
        />
        <CardContent className="space-y-5">
          <div className="grid gap-4 sm:grid-cols-2">
            <LimitBlock
              id="ai-monthly-usd"
              label={t('settings.platform.aiPage.monthlyUsd')}
              hint={t('settings.platform.aiPage.monthlyUsdHint')}
              value={form.monthlyUsd}
              onChange={(monthlyUsd) => patch({ monthlyUsd })}
              suffix="$"
            />
            <LimitBlock
              id="ai-daily-user"
              label={t('settings.platform.aiPage.dailyUser')}
              hint={t('settings.platform.aiPage.dailyUserHint')}
              value={form.dailyUser}
              onChange={(dailyUser) => patch({ dailyUser })}
              suffix={t('settings.platform.aiUnitQuestions')}
            />
          </div>
          <div className="flex items-start justify-between gap-4 rounded-xl border border-border/70 p-4">
            <div className="min-w-0 space-y-1">
              <p className="text-sm font-semibold">
                {t('settings.platform.aiPage.newTitle')}
              </p>
              <Note>{t('settings.platform.aiPage.newHint')}</Note>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <span className="text-sm text-muted-foreground">
                {form.enabledForNew
                  ? t('settings.platform.aiPage.newOn')
                  : t('settings.platform.aiPage.newOff')}
              </span>
              <Switch
                checked={form.enabledForNew}
                onCheckedChange={(enabledForNew) => patch({ enabledForNew })}
                aria-label={t('settings.platform.aiPage.newTitle')}
              />
            </div>
          </div>
          <InfoCallout tone="info" title={t('settings.platform.aiPage.limitsKnowTitle')}>
            <ul className="list-disc space-y-1 pl-4">
              <li>{t('settings.platform.aiPage.limitsKnowOwnKey')}</li>
              <li>{t('settings.platform.aiPage.limitsKnowCompany')}</li>
              <li>{t('settings.platform.aiPage.limitsKnowFree')}</li>
            </ul>
          </InfoCallout>
        </CardContent>
      </Card>

      {/* 4. Jurnal */}
      <Card>
        <SectionHeader
          icon={ScrollText}
          title={t('settings.platform.aiLimitsJournalTitle')}
          description={t('settings.platform.aiPage.journalDescription')}
        />
        <CardContent>
          <div className="max-w-sm">
            <LimitBlock
              id="ai-log-retention"
              label={t('settings.platform.aiLogRetentionDays')}
              hint={t('settings.platform.aiPage.retentionHint')}
              value={form.retention}
              onChange={(retention) => patch({ retention })}
              suffix={t('settings.platform.aiUnitDays')}
            />
          </div>
        </CardContent>
      </Card>

      {dirty && (
        <UnsavedChangesBar
          saving={update.isPending}
          onCancel={reset}
          onSave={() => void handleSave()}
        />
      )}
    </div>
  );
}

type TFn = ReturnType<typeof useTranslation>['t'];

function providerOption(t: TFn, p: SideTaskProvider, ready: boolean): string {
  return ready
    ? PROVIDER_NAMES[p]
    : `${PROVIDER_NAMES[p]} — ${t('settings.platform.aiPage.keyMissingShort')}`;
}

function statusOf(t: TFn, choice: AiTaskChoice, ready: boolean) {
  if (choice === 'off') {
    return <Badge variant="muted">{t('settings.platform.aiPage.off')}</Badge>;
  }
  return ready ? (
    <Badge variant="success">{t('settings.platform.aiPage.ready')}</Badge>
  ) : (
    <Badge variant="warning">
      {t('settings.platform.aiPage.noKey', {
        provider: PROVIDER_NAMES[choice],
      })}
    </Badge>
  );
}

/**
 * Bitta ish — o'z ramkasida: sarlavha (nima qiladi), holat, ostida
 * yorliqli maydonlar va izoh. Narx ATAYLAB modelning yonida.
 */
function TaskBlock({
  icon: Icon,
  title,
  hint,
  status,
  action,
  children,
}: {
  icon: typeof Search;
  title: string;
  hint: string;
  status: React.ReactNode;
  action?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section className="space-y-4 rounded-xl border border-border/70 p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-3">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-muted text-foreground/70">
            <Icon className="size-[18px]" />
          </span>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-sm font-semibold">{title}</h3>
              {status}
            </div>
            <p className="mt-0.5 text-sm text-muted-foreground">{hint}</p>
          </div>
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

function FieldGrid({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid gap-x-3 gap-y-4 sm:grid-cols-2 lg:grid-cols-[minmax(0,180px)_minmax(0,1fr)_150px_150px]">
      {children}
    </div>
  );
}

function Field({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <p className="text-xs font-medium text-muted-foreground">{label}</p>
      {children}
    </div>
  );
}

/** Maydon ostidagi izoh — kulrang matn, ikonkali chip emas. */
function Note({ children }: { children: React.ReactNode }) {
  return (
    <p className="text-xs leading-relaxed text-muted-foreground">{children}</p>
  );
}

/** Qidiruv / ovoz: provayder (yoki o'chiq), model, narx va izohlar. */
function SideTaskBlock({
  icon,
  title,
  hint,
  about,
  providers,
  choice,
  keyReady,
  model,
  modelPlaceholder,
  modelOptions,
  hideModel,
  onChoice,
  onModel,
  priceNote,
  priceIn,
  priceOut,
}: {
  icon: typeof Search;
  title: string;
  hint: string;
  about: string;
  providers: SideTaskProvider[];
  choice: AiTaskChoice;
  keyReady: Record<SideTaskProvider, boolean>;
  model: string;
  modelPlaceholder: string;
  modelOptions?: string[];
  hideModel?: boolean;
  onChoice: (next: AiTaskChoice) => void;
  onModel: (next: string) => void;
  priceNote: string | null;
  priceIn: React.ReactNode;
  priceOut?: React.ReactNode;
}) {
  const { t } = useTranslation();
  const off = choice === 'off';
  const ready = !off && keyReady[choice];
  return (
    <TaskBlock
      icon={icon}
      title={title}
      hint={hint}
      status={statusOf(t, choice, ready)}
    >
      <FieldGrid>
        <Field label={t('settings.platform.aiPage.provider')}>
          <Select
            value={choice}
            onValueChange={(v) => onChoice(v as AiTaskChoice)}
          >
            <SelectTrigger aria-label={t('settings.platform.aiPage.provider')}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {providers.map((p) => (
                <SelectItem key={p} value={p}>
                  {providerOption(t, p, keyReady[p])}
                </SelectItem>
              ))}
              <SelectItem value="off">
                {t('settings.platform.aiPage.off')}
              </SelectItem>
            </SelectContent>
          </Select>
        </Field>
        {!off && (
          <>
            {!hideModel && (
              <Field
                label={
                  modelOptions
                    ? t('settings.platform.aiPage.ttsVoice')
                    : t('settings.platform.aiPage.model')
                }
              >
                {modelOptions ? (
                  <Select value={model} onValueChange={onModel}>
                    <SelectTrigger
                      aria-label={t('settings.platform.aiPage.ttsVoice')}
                    >
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {modelOptions.map((v) => (
                        <SelectItem key={v} value={v}>
                          {v.includes('Madina')
                            ? t('settings.platform.aiPage.ttsVoiceMadina')
                            : v.includes('Sardor')
                              ? t('settings.platform.aiPage.ttsVoiceSardor')
                              : v}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                ) : (
                  <Input
                    aria-label={t('settings.platform.aiPage.model')}
                    placeholder={modelPlaceholder}
                    value={model}
                    onChange={(e) => onModel(e.target.value)}
                    autoComplete="off"
                  />
                )}
              </Field>
            )}
            <Field label={t('settings.platform.aiPage.priceInHead')}>
              {priceIn}
            </Field>
            {priceOut && (
              <Field label={t('settings.platform.aiPage.priceOutHead')}>
                {priceOut}
              </Field>
            )}
          </>
        )}
      </FieldGrid>
      <div className="space-y-1">
        <Note>{about}</Note>
        {priceNote && <Note>{priceNote}</Note>}
      </div>
    </TaskBlock>
  );
}

function PriceInput({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (next: string) => void;
}) {
  return (
    <div className="relative">
      <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-sm text-muted-foreground">
        $
      </span>
      <Input
        aria-label={label}
        type="text"
        inputMode="decimal"
        placeholder="—"
        value={value}
        onChange={(e) => onChange(e.target.value.replace(',', '.'))}
        className="pl-7 tabular-nums"
        autoComplete="off"
      />
    </div>
  );
}

/** Chegara maydoni o'z ramkasida: nomi, qiymat, ostida nima uchunligi. */
function LimitBlock({
  id,
  label,
  hint,
  value,
  onChange,
  suffix,
}: {
  id: string;
  label: string;
  hint: string;
  value: string;
  onChange: (next: string) => void;
  suffix: string;
}) {
  return (
    <div className="space-y-2 rounded-xl border border-border/70 p-4">
      <label className="text-sm font-semibold" htmlFor={id}>
        {label}
      </label>
      <div className="relative">
        <Input
          id={id}
          type="text"
          inputMode="decimal"
          value={value}
          onChange={(e) => onChange(e.target.value.replace(',', '.'))}
          className="pr-12 tabular-nums"
          autoComplete="off"
        />
        <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-sm text-muted-foreground">
          {suffix}
        </span>
      </div>
      <Note>{hint}</Note>
    </div>
  );
}
