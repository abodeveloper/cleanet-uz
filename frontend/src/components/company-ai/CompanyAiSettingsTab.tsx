import type { FormEvent } from 'react';
import { Sparkles } from 'lucide-react';
import { useTranslation } from '@/i18n';
import {
  ChoiceRow,
  InfoCallout,
  LoadingState,
  SectionHeader,
} from '@/components/common';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { PasswordInput } from '@/components/ui/password-input';
import { useServerDraft } from '@/hooks/useServerDraft';
import {
  useCompanyAiSettings,
  useUpdateCompanyAiSettings,
  type AiKeySource,
} from '@/modules/company-ai';
import type { LlmProvider } from '@/modules/platform-settings';
import { CompanyAiRoleLimitsCard } from './CompanyAiRoleLimitsCard';
import { CompanyAiUsageCard } from './CompanyAiUsageCard';

const DEFAULT_GEMINI_MODEL = 'gemini-3.6-flash';

/** Provayder — brend nomi, tarjima qilinmaydi. */
const PROVIDER_NAMES: Record<string, string> = {
  gemini: 'Gemini',
  anthropic: 'Claude',
  deepinfra: 'DeepInfra',
};
const DEFAULT_ANTHROPIC_MODEL = 'claude-opus-5-5';
const DEFAULT_DEEPINFRA_MODEL = 'deepseek-ai/DeepSeek-V4-Flash';

/**
 * Korxona AI kaliti: Cleanet yoki o‘z kaliti.
 * Tanlov alohida — Cleanet ga qaytganda kiritilgan kalit o‘chmaydi.
 */
export function CompanyAiSettingsTab() {
  const { t } = useTranslation();
  const { data: settings, isLoading } = useCompanyAiSettings();
  const update = useUpdateCompanyAiSettings();

  const { value: form, patch, reset } = useServerDraft({
    keySource: (settings?.keySource ?? 'platform') as AiKeySource,
    llmProvider: (settings?.llmProvider ?? 'gemini') as LlmProvider,
    geminiKey: '',
    geminiModel: settings?.geminiModel || DEFAULT_GEMINI_MODEL,
    anthropicKey: '',
    anthropicModel: settings?.anthropicModel || DEFAULT_ANTHROPIC_MODEL,
    deepinfraKey: '',
    deepinfraModel: settings?.deepinfraModel || DEFAULT_DEEPINFRA_MODEL,
  });

  if (isLoading || !settings) {
    return <LoadingState kind="data" />;
  }

  const isOwn = form.keySource === 'own';
  const isClaude = form.llmProvider === 'anthropic';
  const isDeepinfra = form.llmProvider === 'deepinfra';

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    await update.mutateAsync({
      keySource: form.keySource,
      llmProvider: form.llmProvider,
      geminiModel: form.geminiModel.trim() || DEFAULT_GEMINI_MODEL,
      anthropicModel: form.anthropicModel.trim() || DEFAULT_ANTHROPIC_MODEL,
      deepinfraModel: form.deepinfraModel.trim() || DEFAULT_DEEPINFRA_MODEL,
      ...(form.geminiKey.trim() ? { geminiApiKey: form.geminiKey.trim() } : {}),
      ...(form.anthropicKey.trim()
        ? { anthropicApiKey: form.anthropicKey.trim() }
        : {}),
      ...(form.deepinfraKey.trim()
        ? { deepinfraApiKey: form.deepinfraKey.trim() }
        : {}),
    });
    reset();
  };

  const handleClear = async (which: 'gemini' | 'anthropic' | 'deepinfra') => {
    await update.mutateAsync(
      which === 'gemini'
        ? { clearGeminiApiKey: true }
        : which === 'anthropic'
          ? { clearAnthropicApiKey: true }
          : { clearDeepinfraApiKey: true },
    );
    reset();
  };

  const statusBadge = (configured: boolean) =>
    configured ? (
      <Badge variant="success">{t('settings.platform.configured')}</Badge>
    ) : (
      <Badge variant="muted">{t('settings.platform.notConfigured')}</Badge>
    );

  return (
    <div className="space-y-6">
      {/* Avval natija (kim qancha), keyin taqsimot, eng pastda kalit —
          kalit bir marta sozlanadi, sarfga esa har oy qaraladi. */}
      <CompanyAiUsageCard />
      <CompanyAiRoleLimitsCard />
      <Card>
        <SectionHeader
          icon={Sparkles}
          title={t('settings.companyAi.title')}
          description={t('settings.companyAi.description')}
        />
        <CardContent>
          <form className="space-y-5" onSubmit={(e) => void handleSave(e)}>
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
                onSelect={() => patch({ keySource: 'platform' })}
              />
              <ChoiceRow
                checked={form.keySource === 'own'}
                title={t('settings.companyAi.sourceOwn')}
                hint={t('settings.companyAi.sourceOwnHint')}
                onSelect={() => patch({ keySource: 'own' })}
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
                    checked={form.llmProvider === 'gemini'}
                    title={t('settings.platform.llmProviderGemini')}
                    hint={t('settings.platform.llmProviderGeminiHint')}
                    onSelect={() => patch({ llmProvider: 'gemini' })}
                  />
                  <ChoiceRow
                    checked={isDeepinfra}
                    title={t('settings.platform.llmProviderDeepinfra')}
                    hint={t('settings.platform.llmProviderDeepinfraHint')}
                    onSelect={() => patch({ llmProvider: 'deepinfra' })}
                  />
                  <ChoiceRow
                    checked={isClaude}
                    title={t('settings.platform.llmProviderAnthropic')}
                    hint={t('settings.platform.llmProviderAnthropicHint')}
                    onSelect={() => patch({ llmProvider: 'anthropic' })}
                  />
                </div>

                <div className="space-y-4">
                  {form.llmProvider === 'gemini' && (
                    <>
                      <div className="space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <label
                            className="text-sm font-medium"
                            htmlFor="company-gemini-key"
                          >
                            {t('settings.platform.geminiKey')}
                          </label>
                          {statusBadge(settings.geminiApiKeyConfigured)}
                        </div>
                        <PasswordInput
                          id="company-gemini-key"
                          autoComplete="off"
                          placeholder={
                            settings.geminiApiKeyHint ??
                            t('settings.platform.geminiKeyPlaceholder')
                          }
                          value={form.geminiKey}
                          onChange={(e) =>
                            patch({ geminiKey: e.target.value })
                          }
                        />
                        {settings.geminiApiKeyConfigured && (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => void handleClear('gemini')}
                            disabled={update.isPending}
                          >
                            {t('settings.companyAi.clearGemini')}
                          </Button>
                        )}
                      </div>
                      <div className="space-y-2">
                        <label
                          className="text-sm font-medium"
                          htmlFor="company-gemini-model"
                        >
                          {t('settings.platform.geminiModel')}
                        </label>
                        <Input
                          id="company-gemini-model"
                          placeholder={DEFAULT_GEMINI_MODEL}
                          value={form.geminiModel}
                          onChange={(e) =>
                            patch({ geminiModel: e.target.value })
                          }
                        />
                      </div>
                    </>
                  )}

                  {isDeepinfra && (
                    <>
                      <div className="space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <label
                            className="text-sm font-medium"
                            htmlFor="company-deepinfra-key"
                          >
                            {t('settings.platform.deepinfraKey')}
                          </label>
                          {statusBadge(settings.deepinfraApiKeyConfigured)}
                        </div>
                        <PasswordInput
                          id="company-deepinfra-key"
                          autoComplete="off"
                          placeholder={
                            settings.deepinfraApiKeyHint ??
                            t('settings.platform.deepinfraKeyPlaceholder')
                          }
                          value={form.deepinfraKey}
                          onChange={(e) =>
                            patch({ deepinfraKey: e.target.value })
                          }
                        />
                        {settings.deepinfraApiKeyConfigured && (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => void handleClear('deepinfra')}
                            disabled={update.isPending}
                          >
                            {t('settings.companyAi.clearDeepinfra')}
                          </Button>
                        )}
                      </div>
                      <div className="space-y-2">
                        <label
                          className="text-sm font-medium"
                          htmlFor="company-deepinfra-model"
                        >
                          {t('settings.platform.deepinfraModel')}
                        </label>
                        <Input
                          id="company-deepinfra-model"
                          placeholder={DEFAULT_DEEPINFRA_MODEL}
                          value={form.deepinfraModel}
                          onChange={(e) =>
                            patch({ deepinfraModel: e.target.value })
                          }
                        />
                        <p className="text-xs text-muted-foreground">
                          {t('settings.platform.deepinfraModelHint')}
                        </p>
                      </div>
                      <InfoCallout tone="info">
                        {t('settings.companyAi.claudeGeminiHint')}
                      </InfoCallout>
                      <div className="space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <label
                            className="text-sm font-medium"
                            htmlFor="company-gemini-key-opt"
                          >
                            {t('settings.platform.geminiKey')}
                          </label>
                          {statusBadge(settings.geminiApiKeyConfigured)}
                        </div>
                        <PasswordInput
                          id="company-gemini-key-opt"
                          autoComplete="off"
                          placeholder={
                            settings.geminiApiKeyHint ??
                            t('settings.platform.geminiKeyPlaceholder')
                          }
                          value={form.geminiKey}
                          onChange={(e) =>
                            patch({ geminiKey: e.target.value })
                          }
                        />
                      </div>
                    </>
                  )}

                  {isClaude && (
                    <>
                      <div className="space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <label
                            className="text-sm font-medium"
                            htmlFor="company-anthropic-key"
                          >
                            {t('settings.platform.anthropicKey')}
                          </label>
                          {statusBadge(settings.anthropicApiKeyConfigured)}
                        </div>
                        <PasswordInput
                          id="company-anthropic-key"
                          autoComplete="off"
                          placeholder={
                            settings.anthropicApiKeyHint ??
                            t('settings.platform.anthropicKeyPlaceholder')
                          }
                          value={form.anthropicKey}
                          onChange={(e) =>
                            patch({ anthropicKey: e.target.value })
                          }
                        />
                        {settings.anthropicApiKeyConfigured && (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => void handleClear('anthropic')}
                            disabled={update.isPending}
                          >
                            {t('settings.companyAi.clearAnthropic')}
                          </Button>
                        )}
                      </div>
                      <div className="space-y-2">
                        <label
                          className="text-sm font-medium"
                          htmlFor="company-anthropic-model"
                        >
                          {t('settings.platform.anthropicModel')}
                        </label>
                        <Input
                          id="company-anthropic-model"
                          placeholder={DEFAULT_ANTHROPIC_MODEL}
                          value={form.anthropicModel}
                          onChange={(e) =>
                            patch({ anthropicModel: e.target.value })
                          }
                        />
                      </div>
                      <InfoCallout tone="info">
                        {t('settings.companyAi.claudeGeminiHint')}
                      </InfoCallout>
                    </>
                  )}
                </div>
              </>
            )}

            {!isOwn && !settings.platformReady && (
              <InfoCallout tone="warning">
                {t('settings.companyAi.sourcePlatformMissing')}
              </InfoCallout>
            )}

            <div className="flex justify-end">
              <Button type="submit" disabled={update.isPending}>
                {update.isPending
                  ? t('common.actions.saving')
                  : t('common.actions.save')}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
