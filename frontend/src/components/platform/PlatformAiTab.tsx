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
  type UpdatePlatformSettingsPayload,
  usePlatformSettings,
  useUpdatePlatformSettings,
} from '@/modules/platform-settings';
import { useTestAssistant } from '@/modules/ai-assistant';

const PROVIDERS: LlmProvider[] = ['gemini', 'anthropic', 'deepinfra'];

/** Provayder — brend nomi, tarjima qilinmaydi. */
const PROVIDER_NAMES: Record<LlmProvider, string> = {
  gemini: 'Gemini',
  anthropic: 'Claude',
  deepinfra: 'DeepInfra',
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
    chatProvider: s.llmProvider,
    geminiModel: s.geminiModel || DEFAULT_CHAT_MODEL.gemini,
    anthropicModel: s.anthropicModel || DEFAULT_CHAT_MODEL.anthropic,
    deepinfraModel: s.deepinfraModel || DEFAULT_CHAT_MODEL.deepinfra,
    priceIn: str(s.aiPriceInputPerM),
    priceOut: str(s.aiPriceOutputPerM),
    embedProvider: s.aiTasks.embed.provider,
    embedModel: s.aiTasks.embed.savedModel ?? '',
    embedIn: str(s.aiEmbedPriceInputPerM),
    speechProvider: s.aiTasks.speech.provider,
    speechModel: s.aiTasks.speech.savedModel ?? '',
    speechIn: str(s.aiSpeechPriceInputPerM),
    speechOut: str(s.aiSpeechPriceOutputPerM),
    monthlyUsd: String(s.aiMonthlyCompanyUsd ?? 5),
    dailyUser: String(s.aiDailyUserLimit ?? 30),
    retention: String(s.aiAssistantLogRetentionDays ?? 7),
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

  const keyReady: Record<LlmProvider, boolean> = {
    gemini: settings.geminiApiKeyConfigured || form.geminiKey.trim() !== '',
    anthropic:
      settings.anthropicApiKeyConfigured || form.anthropicKey.trim() !== '',
    deepinfra:
      settings.deepinfraApiKeyConfigured || form.deepinfraKey.trim() !== '',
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
    if (changed('monthlyUsd')) p.aiMonthlyCompanyUsd = parseNum(form.monthlyUsd);
    if (changed('dailyUser')) p.aiDailyUserLimit = parseNum(form.dailyUser);
    if (changed('retention')) {
      p.aiAssistantLogRetentionDays = Math.max(
        0,
        Math.min(3650, Math.round(parseNum(form.retention))),
      );
    }
    await update.mutateAsync(p);
    reset();
  };

  /** Qidiruv/ovoz narxi bo'sh: suhbat bilan bir provayder — suhbat narxi. */
  const sidePricePlaceholder = (provider: AiTaskChoice) =>
    provider === chat
      ? t('settings.platform.aiPage.priceFromChat')
      : t('settings.platform.aiPage.priceNone');

  const chatPricePlaceholder =
    chat === 'gemini'
      ? t('settings.platform.aiPage.priceNone')
      : t('settings.platform.aiPage.priceOfficial');

  const chatWithoutPrice =
    chat === 'gemini' &&
    parseNumOrNull(form.priceIn) == null &&
    parseNumOrNull(form.priceOut) == null &&
    parseNum(form.monthlyUsd) > 0;

  return (
    <div className="space-y-6">
      {/* 1. Kalitlar */}
      <Card>
        <SectionHeader
          icon={KeyRound}
          title={t('settings.platform.aiPage.keysTitle')}
          description={t('settings.platform.aiPage.keysDescription')}
        />
        <CardContent className="p-0">
          {PROVIDERS.map((prov) => {
            const configured =
              prov === 'gemini'
                ? settings.geminiApiKeyConfigured
                : prov === 'anthropic'
                  ? settings.anthropicApiKeyConfigured
                  : settings.deepinfraApiKeyConfigured;
            const hint =
              prov === 'gemini'
                ? settings.geminiApiKeyHint
                : prov === 'anthropic'
                  ? settings.anthropicApiKeyHint
                  : settings.deepinfraApiKeyHint;
            const envFallback =
              prov === 'gemini'
                ? settings.usingGeminiEnvFallback
                : prov === 'anthropic'
                  ? settings.usingAnthropicEnvFallback
                  : settings.usingDeepinfraEnvFallback;
            return (
              <div
                key={prov}
                className="space-y-2 border-t border-border/70 px-5 py-4 first:border-t-0"
              >
                <div className="grid items-center gap-3 sm:grid-cols-[120px_minmax(0,1fr)_auto]">
                  <label
                    className="text-sm font-semibold"
                    htmlFor={`ai-key-${prov}`}
                  >
                    {PROVIDER_NAMES[prov]}
                  </label>
                  <PasswordInput
                    id={`ai-key-${prov}`}
                    autoComplete="off"
                    placeholder={
                      hint ?? t('settings.platform.aiPage.keyPlaceholder')
                    }
                    value={form[`${prov}Key`]}
                    onChange={(e) =>
                      patch({ [`${prov}Key`]: e.target.value } as Partial<Draft>)
                    }
                  />
                  <div className="flex items-center gap-2">
                    <Badge variant={configured ? 'success' : 'muted'}>
                      {configured
                        ? t('settings.platform.aiPage.keyReady')
                        : t('settings.platform.aiPage.keyMissing')}
                    </Badge>
                    {configured && !envFallback && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        disabled={update.isPending}
                        onClick={() =>
                          void update.mutateAsync({ [KEY_FIELD[prov]]: '' })
                        }
                      >
                        {t('settings.platform.aiPage.clearKey')}
                      </Button>
                    )}
                  </div>
                </div>
                {envFallback && (
                  <p className="text-xs text-muted-foreground sm:pl-[132px]">
                    {t('settings.platform.aiPage.envFallback')}
                  </p>
                )}
              </div>
            );
          })}
        </CardContent>
      </Card>

      {/* 2. AI ishlari — provayder, model va narx bir qatorda */}
      <Card>
        <SectionHeader
          icon={Workflow}
          title={t('settings.platform.aiPage.tasksTitle')}
          description={t('settings.platform.aiPage.tasksDescription')}
          action={
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={testAssistant.isPending || !settings.aiTasks.chat.ready}
              onClick={() => testAssistant.mutate()}
            >
              {testAssistant.isPending
                ? t('settings.platform.aiTesting')
                : t('settings.platform.aiPage.test')}
            </Button>
          }
        />
        <CardContent className="p-0">
          <div className="hidden gap-3 px-5 pb-2 pl-16 text-xs font-medium text-muted-foreground lg:grid lg:grid-cols-[170px_minmax(0,1fr)_150px_150px]">
            <span>{t('settings.platform.aiPage.provider')}</span>
            <span>{t('settings.platform.aiPage.model')}</span>
            <span>{t('settings.platform.aiPage.priceInHead')}</span>
            <span>{t('settings.platform.aiPage.priceOutHead')}</span>
          </div>
          {testAssistant.isSuccess && testAssistant.data?.answer && (
            <div className="px-5 pb-4">
              <InfoCallout tone="primary" title={t('settings.platform.aiTestOk')}>
                {testAssistant.data.answer}
              </InfoCallout>
            </div>
          )}
          <TaskRow
            icon={MessagesSquare}
            title={t('settings.platform.aiPage.chat')}
            hint={t('settings.platform.aiPage.chatHint')}
            status={statusOf(t, chat, keyReady[chat])}
            provider={
              <Select
                value={chat}
                onValueChange={(v) => setChatProvider(v as LlmProvider)}
              >
                <SelectTrigger aria-label={t('settings.platform.aiPage.provider')}>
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
            }
            model={
              <Input
                aria-label={t('settings.platform.aiPage.model')}
                placeholder={DEFAULT_CHAT_MODEL[chat]}
                value={form[chatModelField]}
                onChange={(e) =>
                  patch({ [chatModelField]: e.target.value } as Partial<Draft>)
                }
                autoComplete="off"
              />
            }
            priceIn={
              <PriceInput
                label={t('settings.platform.aiPage.priceIn')}
                placeholder={chatPricePlaceholder}
                value={form.priceIn}
                onChange={(priceIn) => patch({ priceIn })}
              />
            }
            priceOut={
              <PriceInput
                label={t('settings.platform.aiPage.priceOut')}
                placeholder={chatPricePlaceholder}
                value={form.priceOut}
                onChange={(priceOut) => patch({ priceOut })}
              />
            }
            note={
              chatWithoutPrice ? (
                <p className="text-xs text-amber-700 dark:text-amber-400">
                  {t('settings.platform.aiPage.noPriceWarning')}
                </p>
              ) : null
            }
          />
          <SideTaskRow
            icon={Search}
            title={t('settings.platform.aiPage.embed')}
            hint={t('settings.platform.aiPage.embedHint')}
            offHint={t('settings.platform.aiPage.embedOff')}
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
            priceIn={
              <PriceInput
                label={t('settings.platform.aiPage.priceIn')}
                placeholder={sidePricePlaceholder(form.embedProvider)}
                value={form.embedIn}
                onChange={(embedIn) => patch({ embedIn })}
              />
            }
          />
          <SideTaskRow
            icon={AudioLines}
            title={t('settings.platform.aiPage.speech')}
            hint={t('settings.platform.aiPage.speechHint')}
            offHint={t('settings.platform.aiPage.speechOff')}
            providers={settings.aiTasks.speech.providers}
            choice={form.speechProvider}
            keyReady={keyReady}
            model={form.speechModel}
            modelPlaceholder={
              form.speechProvider === settings.aiTasks.speech.provider
                ? (settings.aiTasks.speech.model ?? '')
                : t('settings.platform.aiPage.modelDefault')
            }
            onChoice={(speechProvider) => patch({ speechProvider })}
            onModel={(speechModel) => patch({ speechModel })}
            priceIn={
              <PriceInput
                label={t('settings.platform.aiPage.priceIn')}
                placeholder={sidePricePlaceholder(form.speechProvider)}
                value={form.speechIn}
                onChange={(speechIn) => patch({ speechIn })}
              />
            }
            priceOut={
              <PriceInput
                label={t('settings.platform.aiPage.priceOut')}
                placeholder={sidePricePlaceholder(form.speechProvider)}
                value={form.speechOut}
                onChange={(speechOut) => patch({ speechOut })}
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
        <CardContent className="grid gap-5 sm:grid-cols-2">
          <NumberField
            id="ai-monthly-usd"
            label={t('settings.platform.aiPage.monthlyUsd')}
            hint={t('settings.platform.aiPage.monthlyUsdHint')}
            value={form.monthlyUsd}
            onChange={(monthlyUsd) => patch({ monthlyUsd })}
            suffix="$"
          />
          <NumberField
            id="ai-daily-user"
            label={t('settings.platform.aiPage.dailyUser')}
            hint={t('settings.platform.aiPage.dailyUserHint')}
            value={form.dailyUser}
            onChange={(dailyUser) => patch({ dailyUser })}
            suffix={t('settings.platform.aiUnitQuestions')}
          />
        </CardContent>
      </Card>

      {/* 4. Jurnal */}
      <Card>
        <SectionHeader
          icon={ScrollText}
          title={t('settings.platform.aiLimitsJournalTitle')}
        />
        <CardContent className="max-w-sm">
          <NumberField
            id="ai-log-retention"
            label={t('settings.platform.aiLogRetentionDays')}
            hint={t('settings.platform.aiPage.retentionHint')}
            value={form.retention}
            onChange={(retention) => patch({ retention })}
            suffix={t('settings.platform.aiUnitDays')}
          />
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

function providerOption(t: TFn, p: LlmProvider, ready: boolean): string {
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
    <Badge variant="muted">
      {t('settings.platform.aiPage.noKey', {
        provider: PROVIDER_NAMES[choice],
      })}
    </Badge>
  );
}

/**
 * Ish qatori: chapda nomi, o'ngda holat; ostida bitta to'r — provayder,
 * model, narx (kirish / chiqish). Narx ATAYLAB modelning yonida.
 */
function TaskRow({
  icon: Icon,
  title,
  hint,
  status,
  provider,
  model,
  priceIn,
  priceOut,
  note,
}: {
  icon: typeof Search;
  title: string;
  hint: string;
  status: React.ReactNode;
  provider: React.ReactNode;
  model?: React.ReactNode;
  priceIn?: React.ReactNode;
  priceOut?: React.ReactNode;
  note?: React.ReactNode;
}) {
  return (
    <div className="space-y-3 border-t border-border/70 px-5 py-4 first:border-t-0">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-3">
          <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-muted text-muted-foreground">
            <Icon className="size-4" />
          </span>
          <div className="min-w-0">
            <p className="text-sm font-semibold">{title}</p>
            <p className="text-xs text-muted-foreground">{hint}</p>
          </div>
        </div>
        {status}
      </div>
      <div className="grid gap-3 sm:pl-11 lg:grid-cols-[170px_minmax(0,1fr)_150px_150px]">
        {provider}
        {model ?? <span className="hidden lg:block" />}
        {priceIn ?? <span className="hidden lg:block" />}
        {priceOut ?? <span className="hidden lg:block" />}
      </div>
      {note && <div className="sm:pl-11">{note}</div>}
    </div>
  );
}

/** Qidiruv / ovoz: provayder (yoki o'chiq), model va narx. */
function SideTaskRow({
  icon,
  title,
  hint,
  offHint,
  providers,
  choice,
  keyReady,
  model,
  modelPlaceholder,
  onChoice,
  onModel,
  priceIn,
  priceOut,
}: {
  icon: typeof Search;
  title: string;
  hint: string;
  offHint: string;
  providers: LlmProvider[];
  choice: AiTaskChoice;
  keyReady: Record<LlmProvider, boolean>;
  model: string;
  modelPlaceholder: string;
  onChoice: (next: AiTaskChoice) => void;
  onModel: (next: string) => void;
  priceIn: React.ReactNode;
  priceOut?: React.ReactNode;
}) {
  const { t } = useTranslation();
  const off = choice === 'off';
  const ready = !off && keyReady[choice];
  return (
    <TaskRow
      icon={icon}
      title={title}
      hint={hint}
      status={statusOf(t, choice, ready)}
      provider={
        <Select value={choice} onValueChange={(v) => onChoice(v as AiTaskChoice)}>
          <SelectTrigger aria-label={t('settings.platform.aiPage.provider')}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {providers.map((p) => (
              <SelectItem key={p} value={p}>
                {providerOption(t, p, keyReady[p])}
              </SelectItem>
            ))}
            <SelectItem value="off">{t('settings.platform.aiPage.off')}</SelectItem>
          </SelectContent>
        </Select>
      }
      model={
        off ? undefined : (
          <Input
            aria-label={t('settings.platform.aiPage.model')}
            placeholder={modelPlaceholder}
            value={model}
            onChange={(e) => onModel(e.target.value)}
            autoComplete="off"
          />
        )
      }
      priceIn={off ? undefined : priceIn}
      priceOut={off ? undefined : priceOut}
      note={
        !ready ? (
          <p className="text-xs text-muted-foreground">{offHint}</p>
        ) : null
      }
    />
  );
}

function PriceInput({
  label,
  placeholder,
  value,
  onChange,
}: {
  label: string;
  placeholder: string;
  value: string;
  onChange: (next: string) => void;
}) {
  return (
    <div className="relative">
      <Input
        aria-label={label}
        title={label}
        type="text"
        inputMode="decimal"
        placeholder={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value.replace(',', '.'))}
        className="pl-16 pr-6 lg:pl-3"
        autoComplete="off"
      />
      {/* Kompyuterda ustun sarlavhasi bor — yorliq faqat telefonda. */}
      <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-xs text-muted-foreground lg:hidden">
        {label}
      </span>
      <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-xs text-muted-foreground">
        $
      </span>
    </div>
  );
}

function NumberField({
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
    <div className="space-y-1.5">
      <label className="text-sm font-medium" htmlFor={id}>
        {label}
      </label>
      <div className="relative">
        <Input
          id={id}
          type="text"
          inputMode="decimal"
          value={value}
          onChange={(e) => onChange(e.target.value.replace(',', '.'))}
          className="pr-10"
          autoComplete="off"
        />
        <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-xs text-muted-foreground">
          {suffix}
        </span>
      </div>
      <p className="text-xs text-muted-foreground">{hint}</p>
    </div>
  );
}
