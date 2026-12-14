import { useRef, useState } from 'react';
import { Loader2, Play, Sparkles, Volume2, Wallet } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from '@/i18n';
import {
  ChoiceRow,
  InfoCallout,
  LoadingState,
  SectionHeader,
  UnsavedChangesBar,
} from '@/components/common';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { PasswordInput } from '@/components/ui/password-input';
import { aiAssistantApi } from '@/modules/ai-assistant/api';
import {
  DEFAULT_TTS_VOICE,
  FALLBACK_TTS_VOICES,
  savedTtsVoice,
  writeSavedTtsVoice,
} from '@/modules/ai-assistant/tts-voice';
import { useServerDraft } from '@/hooks/useServerDraft';
import { appToast, getErrorMessage } from '@/lib/app-toast';
import {
  useCompanyAiRoleLimits,
  useCompanyAiSettings,
  useTestCompanyAiKey,
  useUpdateCompanyAiRoleLimits,
  useUpdateCompanyAiSettings,
  type AiKeySource,
  type CompanyAiSettings,
  type UpdateCompanyAiSettingsPayload,
} from '@/modules/company-ai';
import type { LlmProvider } from '@/modules/platform-settings';
import { CompanyAiRoleLimitsCard } from './CompanyAiRoleLimitsCard';
import {
  roleLimitsDraft,
  roleLimitsPayload,
  type RoleLimitsDraft,
} from './role-limits-draft';
import { CompanyAiUsageCard } from './CompanyAiUsageCard';

/** Provayder — brend nomi, tarjima qilinmaydi. */
const PROVIDER_NAMES: Record<string, string> = {
  gemini: 'Gemini',
  anthropic: 'Claude',
  deepinfra: 'DeepInfra',
  azure: 'Azure Speech',
};
const DEFAULT_MODEL: Record<LlmProvider, string> = {
  gemini: 'gemini-3.6-flash',
  anthropic: 'claude-opus-5-5',
  deepinfra: 'deepseek-ai/DeepSeek-V4-Flash',
};

type KeyDraft = {
  keySource: AiKeySource;
  moneyActions: boolean;
  llmProvider: LlmProvider;
  geminiKey: string;
  geminiModel: string;
  anthropicKey: string;
  anthropicModel: string;
  deepinfraKey: string;
  deepinfraModel: string;
  azureKey: string;
  azureRegion: string;
};

function keyDraft(s: CompanyAiSettings | undefined): KeyDraft {
  return {
    keySource: s?.keySource ?? 'platform',
    moneyActions: s?.moneyActions ?? false,
    llmProvider: s?.llmProvider ?? 'gemini',
    geminiKey: '',
    geminiModel: s?.geminiModel || DEFAULT_MODEL.gemini,
    anthropicKey: '',
    anthropicModel: s?.anthropicModel || DEFAULT_MODEL.anthropic,
    deepinfraKey: '',
    deepinfraModel: s?.deepinfraModel || DEFAULT_MODEL.deepinfra,
    azureKey: '',
    azureRegion: s?.azureSpeechRegion ?? '',
  };
}

const KEY_FIELD = {
  gemini: 'geminiKey',
  anthropic: 'anthropicKey',
  deepinfra: 'deepinfraKey',
} as const satisfies Record<LlmProvider, keyof KeyDraft>;
const MODEL_FIELD = {
  gemini: 'geminiModel',
  anthropic: 'anthropicModel',
  deepinfra: 'deepinfraModel',
} as const satisfies Record<LlmProvider, keyof KeyDraft>;

/**
 * «Sozlamalar → AI yordamchi»: sarf, lavozim chegaralari va kalit — BITTA
 * forma, saqlash pastdagi panelda (`UnsavedChangesBar`), faqat o‘zgargan
 * maydon yuboriladi. Avval ikki kartada ikki xil «Saqlash» turardi.
 * Cleanet ga qaytganda kiritilgan kalit o‘chmaydi.
 */
export function CompanyAiSettingsTab() {
  const { t } = useTranslation();
  const { data: settings, isLoading } = useCompanyAiSettings();
  const { data: limits, isLoading: limitsLoading } = useCompanyAiRoleLimits();
  const update = useUpdateCompanyAiSettings();
  const updateLimits = useUpdateCompanyAiRoleLimits();
  const test = useTestCompanyAiKey();

  const keyServer = keyDraft(settings);
  const keys = useServerDraft(keyServer);
  const limitsServer = roleLimitsDraft(limits?.roles);
  const roles = useServerDraft(limitsServer);

  if (isLoading || limitsLoading || !settings || !limits) {
    return <LoadingState kind="data" />;
  }

  const form = keys.value;
  const changed = (k: keyof KeyDraft) => form[k] !== keyServer[k];
  const keysDirty = (Object.keys(keyServer) as Array<keyof KeyDraft>).some(
    changed,
  );
  const limitsDirty = Object.keys(limitsServer).some(
    (r) => roles.value[r] !== limitsServer[r],
  );
  const dirty = keysDirty || limitsDirty;
  const saving = update.isPending || updateLimits.isPending;
  const ceiling = limits.ceiling ?? 0;

  const isOwn = form.keySource === 'own';
  const provider = form.llmProvider;

  const handleSave = async () => {
    // Avval kalit: manba almashsa server lavozim chegaralarini YANGI
    // maksimum bilan qisadi.
    if (keysDirty) {
      const p: UpdateCompanyAiSettingsPayload = {};
      if (changed('keySource')) p.keySource = form.keySource;
      if (changed('moneyActions')) p.moneyActions = form.moneyActions;
      if (changed('llmProvider')) p.llmProvider = form.llmProvider;
      for (const prov of ['gemini', 'anthropic', 'deepinfra'] as const) {
        const mf = MODEL_FIELD[prov];
        if (changed(mf)) p[mf] = form[mf].trim() || DEFAULT_MODEL[prov];
        const kf = KEY_FIELD[prov];
        const key = form[kf].trim();
        if (key) p[`${prov}ApiKey`] = key;
      }
      if (form.azureKey.trim()) p.azureSpeechApiKey = form.azureKey.trim();
      if (changed('azureRegion')) {
        p.azureSpeechRegion = form.azureRegion.trim() || null;
      }
      await update.mutateAsync(p);
      keys.reset();
      test.reset();
    }
    if (limitsDirty) {
      await updateLimits.mutateAsync(
        roleLimitsPayload(limits.roles, roles.value, ceiling),
      );
      roles.reset();
    }
  };

  const handleClear = async (which: LlmProvider) => {
    await update.mutateAsync(
      which === 'gemini'
        ? { clearGeminiApiKey: true }
        : which === 'anthropic'
          ? { clearAnthropicApiKey: true }
          : { clearDeepinfraApiKey: true },
    );
    // Server kalitsiz «o'z kalitim» ni Cleanet ga qaytaradi — forma
    // eskirgan tanlovni ushlab qolmasin.
    keys.reset();
    test.reset();
  };

  const configured: Record<LlmProvider, boolean> = {
    gemini: settings.geminiApiKeyConfigured,
    anthropic: settings.anthropicApiKeyConfigured,
    deepinfra: settings.deepinfraApiKeyConfigured,
  };
  const hint: Record<LlmProvider, string | null> = {
    gemini: settings.geminiApiKeyHint,
    anthropic: settings.anthropicApiKeyHint,
    deepinfra: settings.deepinfraApiKeyHint,
  };
  const canTest = form[KEY_FIELD[provider]].trim() !== '' || configured[provider];

  const keyField = (prov: LlmProvider, id: string) => (
    <ProviderKeyField
      id={id}
      label={t(
        prov === 'gemini'
          ? 'settings.platform.geminiKey'
          : prov === 'anthropic'
            ? 'settings.platform.anthropicKey'
            : 'settings.platform.deepinfraKey',
      )}
      placeholder={
        hint[prov] ??
        t(
          prov === 'gemini'
            ? 'settings.platform.geminiKeyPlaceholder'
            : prov === 'anthropic'
              ? 'settings.platform.anthropicKeyPlaceholder'
              : 'settings.platform.deepinfraKeyPlaceholder',
        )
      }
      configured={configured[prov]}
      value={form[KEY_FIELD[prov]]}
      onChange={(v) => {
        keys.patch({ [KEY_FIELD[prov]]: v } as Partial<KeyDraft>);
        test.reset();
      }}
      clearLabel={t(
        prov === 'gemini'
          ? 'settings.companyAi.clearGemini'
          : prov === 'anthropic'
            ? 'settings.companyAi.clearAnthropic'
            : 'settings.companyAi.clearDeepinfra',
      )}
      onClear={() => void handleClear(prov)}
      busy={saving}
    />
  );

  return (
    <div className="space-y-6">
      {/* Avval natija (kim qancha), keyin taqsimot, eng pastda kalit —
          kalit bir marta sozlanadi, sarfga esa har oy qaraladi. */}
      <CompanyAiUsageCard />
      <CompanyAiRoleLimitsCard
        roles={limits.roles}
        ceiling={ceiling}
        form={roles.value}
        onChange={(next: RoleLimitsDraft) => roles.patch(next)}
      />
      {/* AI orqali pul amallari — standart o'chiq, rahbar o'zi yoqadi (2026-12-07). */}
      <Card>
        <SectionHeader
          icon={Wallet}
          title={t('settings.companyAi.money.title')}
          description={t('settings.companyAi.money.description')}
        />
        <CardContent className="space-y-3">
          <div className="flex items-start gap-3">
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium">{t('settings.companyAi.money.toggle')}</p>
              <p className="text-xs text-muted-foreground">{t('settings.companyAi.money.toggleHint')}</p>
            </div>
            <Switch
              checked={form.moneyActions}
              onCheckedChange={(v) => keys.patch({ moneyActions: v })}
              aria-label={t('settings.companyAi.money.toggle')}
            />
          </div>
          <ul className="list-disc space-y-1 pl-5 text-xs text-muted-foreground">
            <li>{t('settings.companyAi.money.ruleCard')}</li>
            <li>{t('settings.companyAi.money.ruleCash')}</li>
            <li>{t('settings.companyAi.money.ruleNever')}</li>
          </ul>
        </CardContent>
      </Card>
      <VoicePickCard />
      <Card>
        <SectionHeader
          icon={Sparkles}
          title={t('settings.companyAi.title')}
          description={t('settings.companyAi.description')}
        />
        <CardContent className="space-y-5">
          <div
            className="space-y-2"
            role="radiogroup"
            aria-label={t('settings.companyAi.keySource')}
          >
            <p className="text-sm font-medium">
              {t('settings.companyAi.keySource')}
            </p>
            <ChoiceRow
              checked={form.keySource === 'platform'}
              title={t('settings.companyAi.sourcePlatform')}
              hint={
                settings.platformReady
                  ? t('settings.companyAi.sourcePlatformHint')
                  : t('settings.companyAi.sourcePlatformMissing')
              }
              onSelect={() => keys.patch({ keySource: 'platform' })}
            />
            <ChoiceRow
              checked={form.keySource === 'own'}
              title={t('settings.companyAi.sourceOwn')}
              hint={t('settings.companyAi.sourceOwnHint')}
              onSelect={() => keys.patch({ keySource: 'own' })}
            />
          </div>

          {isOwn && (
            <>
              {/* Claude qidiruv va ovozni qila olmaydi — ular uchun Gemini
                  yoki DeepInfra kaliti kerak, Cleanet kalitiga o‘tilmaydi. */}
              <InfoCallout tone="info">
                {t('settings.companyAi.ownTasks', {
                  embed: settings.ownTasks.embed
                    ? (PROVIDER_NAMES[settings.ownTasks.embed] ??
                      settings.ownTasks.embed)
                    : t('settings.companyAi.ownTaskEmbedOff'),
                  speech: settings.ownTasks.speech
                    ? (PROVIDER_NAMES[settings.ownTasks.speech] ??
                      settings.ownTasks.speech)
                    : t('settings.companyAi.ownTaskSpeechOff'),
                  tts: settings.ownTasks.tts
                    ? (PROVIDER_NAMES[settings.ownTasks.tts] ??
                      settings.ownTasks.tts)
                    : t('settings.companyAi.ownTaskSpeechOff'),
                })}
              </InfoCallout>
              <div
                className="space-y-2"
                role="radiogroup"
                aria-label={t('settings.platform.llmProvider')}
              >
                <p className="text-sm font-medium">
                  {t('settings.platform.llmProvider')}
                </p>
                <ChoiceRow
                  checked={provider === 'gemini'}
                  title={t('settings.platform.llmProviderGemini')}
                  hint={t('settings.platform.llmProviderGeminiHint')}
                  onSelect={() => {
                    keys.patch({ llmProvider: 'gemini' });
                    test.reset();
                  }}
                />
                <ChoiceRow
                  checked={provider === 'deepinfra'}
                  title={t('settings.platform.llmProviderDeepinfra')}
                  hint={t('settings.platform.llmProviderDeepinfraHint')}
                  onSelect={() => {
                    keys.patch({ llmProvider: 'deepinfra' });
                    test.reset();
                  }}
                />
                <ChoiceRow
                  checked={provider === 'anthropic'}
                  title={t('settings.platform.llmProviderAnthropic')}
                  hint={t('settings.platform.llmProviderAnthropicHint')}
                  onSelect={() => {
                    keys.patch({ llmProvider: 'anthropic' });
                    test.reset();
                  }}
                />
              </div>

              <section className="space-y-4 rounded-xl border border-border/70 p-4 sm:p-5">
                {keyField(provider, `company-${provider}-key`)}
                <div className="space-y-2">
                  <label
                    className="text-sm font-medium"
                    htmlFor={`company-${provider}-model`}
                  >
                    {t(
                      provider === 'gemini'
                        ? 'settings.platform.geminiModel'
                        : provider === 'anthropic'
                          ? 'settings.platform.anthropicModel'
                          : 'settings.platform.deepinfraModel',
                    )}
                  </label>
                  <Input
                    id={`company-${provider}-model`}
                    placeholder={DEFAULT_MODEL[provider]}
                    value={form[MODEL_FIELD[provider]]}
                    onChange={(e) => {
                      keys.patch({
                        [MODEL_FIELD[provider]]: e.target.value,
                      } as Partial<KeyDraft>);
                      test.reset();
                    }}
                  />
                  {provider === 'deepinfra' && (
                    <p className="text-xs text-muted-foreground">
                      {t('settings.platform.deepinfraModelHint')}
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={!canTest || test.isPending}
                    onClick={() =>
                      test.mutate({
                        llmProvider: provider,
                        apiKey: form[KEY_FIELD[provider]].trim() || undefined,
                        model: form[MODEL_FIELD[provider]].trim() || undefined,
                      })
                    }
                  >
                    {test.isPending
                      ? t('settings.platform.aiTesting')
                      : t('settings.companyAi.testKey')}
                  </Button>
                  <p className="text-xs text-muted-foreground">
                    {t('settings.companyAi.testKeyHint')}
                  </p>
                </div>
                {test.isSuccess && (
                  <InfoCallout
                    tone="primary"
                    title={t('settings.companyAi.testOk', {
                      model: test.data.model,
                    })}
                  >
                    {test.data.answer}
                  </InfoCallout>
                )}
                {test.isError && (
                  <InfoCallout
                    tone="warning"
                    title={t('settings.companyAi.testFailed')}
                  >
                    {getErrorMessage(test.error) ??
                      t('toast.error.generic')}
                  </InfoCallout>
                )}
              </section>

              {provider !== 'gemini' && (
                <section className="space-y-3 rounded-xl border border-border/70 p-4 sm:p-5">
                  <InfoCallout tone="info">
                    {t('settings.companyAi.claudeGeminiHint')}
                  </InfoCallout>
                  {keyField('gemini', 'company-gemini-key-opt')}
                </section>
              )}

              <section className="space-y-3 rounded-xl border border-border/70 p-4 sm:p-5">
                <p className="text-sm font-medium">{PROVIDER_NAMES.azure}</p>
                <p className="text-xs text-muted-foreground">
                  {t('settings.platform.aiPage.keyAbout.azure')}
                </p>
                <PasswordInput
                  id="company-azure-key"
                  autoComplete="off"
                  placeholder={
                    settings.azureSpeechApiKeyHint ??
                    t('settings.platform.aiPage.keyPlaceholder')
                  }
                  value={form.azureKey}
                  onChange={(e) => keys.patch({ azureKey: e.target.value })}
                />
                <Input
                  aria-label={t('settings.platform.aiPage.azureRegion')}
                  placeholder="eastus"
                  value={form.azureRegion}
                  onChange={(e) => keys.patch({ azureRegion: e.target.value })}
                  autoComplete="off"
                />
                {settings.azureSpeechApiKeyConfigured && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={update.isPending}
                    onClick={() =>
                      void update
                        .mutateAsync({ clearAzureSpeechApiKey: true })
                        .then(() => {
                          keys.reset();
                        })
                    }
                  >
                    {t('settings.platform.aiPage.clearKey')}
                  </Button>
                )}
              </section>
            </>
          )}

          {!isOwn && !settings.platformReady && (
            <InfoCallout tone="warning">
              {t('settings.companyAi.sourcePlatformMissing')}
            </InfoCallout>
          )}
        </CardContent>
      </Card>

      {dirty && (
        <UnsavedChangesBar
          saving={saving}
          onCancel={() => {
            keys.reset();
            roles.reset();
            test.reset();
          }}
          onSave={() => void handleSave()}
        />
      )}
    </div>
  );
}

/**
 * Ovoz namunasi keshi: `ovoz|til` → blob. Birinchi «Eshitish» bosishda TTS
 * chaqiruvi ketadi, keyingi bosishlar shu keshdan (so'rovsiz, tekin).
 */
const previewCache = new Map<string, Blob>();

/**
 * «Tinglash» ovozi — bir marta shu yerda tanlanadi (localStorage),
 * avval har bir javob ostida Select turardi va UI ni buzyotgan edi.
 * TTS sozlanmagan bo'lsa karta ko'rinmaydi. Yonidagi «Eshitish» tugmasi
 * tanlangan ovozni namunada eshitiradi (kesh bilan).
 */
function VoicePickCard() {
  const { t, locale } = useTranslation();
  const { data: options } = useQuery({
    queryKey: ['ai-assistant', 'voice-options'],
    queryFn: () => aiAssistantApi.voiceOptions(),
    staleTime: 60_000,
  });
  // Tanlov localStorage da saqlanadi; saqlanmagan bo'lsa — server defaulti.
  const [pickedVoice, setPickedVoice] = useState<string | null>(() =>
    savedTtsVoice(),
  );
  const voices = options?.voices ?? FALLBACK_TTS_VOICES;
  const wanted = pickedVoice ?? options?.defaultVoice ?? DEFAULT_TTS_VOICE;
  // Provayder almashganda saqlangan ovoz yangisiga tegishli bo'lmasligi
  // mumkin (Madina ↔ Kore) — ro'yxatda yo'q bo'lsa, provayder defaulti.
  const voice = voices.includes(wanted)
    ? wanted
    : (options?.defaultVoice ?? voices[0]);

  const [previewPhase, setPreviewPhase] = useState<
    'idle' | 'loading' | 'playing'
  >('idle');
  const audioRef = useRef<HTMLAudioElement | null>(null);

  if (options?.ttsReady !== true) return null;

  const change = (next: string) => {
    setPickedVoice(next);
    writeSavedTtsVoice(next);
  };

  const playBlob = (blob: Blob) => {
    audioRef.current?.pause();
    const url = URL.createObjectURL(blob);
    const audio = new Audio(url);
    audioRef.current = audio;
    audio.onended = () => {
      URL.revokeObjectURL(url);
      setPreviewPhase('idle');
    };
    audio.onerror = () => {
      URL.revokeObjectURL(url);
      setPreviewPhase('idle');
    };
    setPreviewPhase('playing');
    void audio.play().catch(() => setPreviewPhase('idle'));
  };

  // Tanlangan ovozni namunada eshitirish: keshda bor — darhol, yo'q — TTS.
  const preview = async () => {
    if (previewPhase === 'loading') return;
    const key = `${voice}|${locale}`;
    const cached = previewCache.get(key);
    if (cached) {
      playBlob(cached);
      return;
    }
    setPreviewPhase('loading');
    try {
      const blob = await aiAssistantApi.speak(
        t('settings.companyAi.voice.sample'),
        locale,
        voice,
      );
      previewCache.set(key, blob);
      playBlob(blob);
    } catch (err) {
      // Xato jim yutilmaydi — sabab ko'rinadi (masalan: kvota tugagan).
      setPreviewPhase('idle');
      appToast.fromError(err);
    }
  };

  // Ovoz nomi + xarakteristikasi (Gemini ovozlari uchun — Google tavsifi).
  const VOICE_DESC: Record<string, string> = {
    Kore: 'assistant.voice.descKore',
    Puck: 'assistant.voice.descPuck',
    Zephyr: 'assistant.voice.descZephyr',
    Charon: 'assistant.voice.descCharon',
    Leda: 'assistant.voice.descLeda',
    Sulafat: 'assistant.voice.descSulafat',
  };
  const label = (v: string) => {
    const base = v.includes('Madina')
      ? t('assistant.voice.speakMadina')
      : v.includes('Sardor')
        ? t('assistant.voice.speakSardor')
        : v;
    const desc = VOICE_DESC[v];
    return desc ? `${base} — ${t(desc)}` : base;
  };

  return (
    <Card>
      <SectionHeader
        icon={Volume2}
        title={t('settings.companyAi.voice.title')}
        description={t('settings.companyAi.voice.description')}
      />
      <CardContent className="space-y-2">
        <div className="flex items-center gap-2">
          <Select value={voice} onValueChange={change}>
            <SelectTrigger
              aria-label={t('assistant.voice.speakVoice')}
              className="w-48"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {voices.map((v) => (
                <SelectItem key={v} value={v}>
                  {label(v)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button
            type="button"
            variant="outline"
            size="icon"
            onClick={() => void preview()}
            disabled={previewPhase === 'loading'}
            aria-label={t('settings.companyAi.voice.preview')}
            title={t('settings.companyAi.voice.preview')}
          >
            {previewPhase === 'loading' ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <Play className="size-4" />
            )}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

/** Bitta provayder kaliti: holat belgisi, maydon va «o'chirish». */
function ProviderKeyField({
  id,
  label,
  placeholder,
  configured,
  value,
  onChange,
  clearLabel,
  onClear,
  busy,
}: {
  id: string;
  label: string;
  placeholder: string;
  configured: boolean;
  value: string;
  onChange: (v: string) => void;
  clearLabel: string;
  onClear: () => void;
  busy: boolean;
}) {
  const { t } = useTranslation();
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <label className="text-sm font-medium" htmlFor={id}>
          {label}
        </label>
        {configured ? (
          <Badge variant="success">{t('settings.platform.configured')}</Badge>
        ) : (
          <Badge variant="muted">{t('settings.platform.notConfigured')}</Badge>
        )}
      </div>
      <PasswordInput
        id={id}
        autoComplete="off"
        placeholder={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
      {configured && (
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={onClear}
          disabled={busy}
        >
          {clearLabel}
        </Button>
      )}
    </div>
  );
}
