import { Sparkles } from 'lucide-react';
import { useTranslation } from '@/i18n';
import {
  ChoiceRow,
  LoadingState,
  SectionHeader,
  InfoCallout,
} from '@/components/common';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { PasswordInput } from '@/components/ui/password-input';
import { useServerDraft } from '@/hooks/useServerDraft';
import {
  type LlmProvider,
  usePlatformSettings,
  useUpdatePlatformSettings,
} from '@/modules/platform-settings';
import { useTestAssistant } from '@/modules/ai-assistant';
import { AiAssistantLogsSection } from './AiAssistantLogsSection';
import { AiUsageSection } from './AiUsageSection';

const DEFAULT_GEMINI_MODEL = 'gemini-3.6-flash';
const DEFAULT_ANTHROPIC_MODEL = 'claude-opus-5-5';

/**
 * AI yordamchi tab: provayder tanlovi (Gemini / Claude), kalitlar va
 * savollar jurnali. Claude tanlansa ham Gemini kaliti ixtiyoriy qoladi —
 * ovozli kiritish va semantik qidiruv faqat Gemini'da.
 */
export function PlatformAiTab() {
  const { t } = useTranslation();
  const { data: settings, isLoading } = usePlatformSettings(true);
  const updatePlatform = useUpdatePlatformSettings();
  const testAssistant = useTestAssistant();

  // Kalitlar serverdan qaytmaydi — maydonlar har doim bo'sh boshlanadi.
  const { value: form, patch, reset } = useServerDraft({
    provider: (settings?.llmProvider ?? 'gemini') as LlmProvider,
    geminiKey: '',
    geminiModel: settings?.geminiModel || DEFAULT_GEMINI_MODEL,
    anthropicKey: '',
    anthropicModel: settings?.anthropicModel || DEFAULT_ANTHROPIC_MODEL,
    logRetentionDays: String(settings?.aiAssistantLogRetentionDays ?? 7),
  });

  if (isLoading || !settings) {
    return <LoadingState />;
  }

  const isClaude = form.provider === 'anthropic';
  const activeConfigured =
    settings.llmProvider === 'anthropic'
      ? settings.anthropicApiKeyConfigured
      : settings.geminiApiKeyConfigured;

  const handleSave = async () => {
    await updatePlatform.mutateAsync({
      llmProvider: form.provider,
      geminiModel: form.geminiModel.trim() || DEFAULT_GEMINI_MODEL,
      anthropicModel: form.anthropicModel.trim() || DEFAULT_ANTHROPIC_MODEL,
      aiAssistantLogRetentionDays: Number(form.logRetentionDays),
      ...(form.geminiKey.trim() ? { geminiApiKey: form.geminiKey.trim() } : {}),
      ...(form.anthropicKey.trim()
        ? { anthropicApiKey: form.anthropicKey.trim() }
        : {}),
    });
    reset();
  };

  const handleClear = async (field: 'geminiApiKey' | 'anthropicApiKey') => {
    await updatePlatform.mutateAsync({ [field]: '' });
    reset();
  };

  const statusBadge = (configured: boolean) =>
    configured ? (
      <Badge variant="success">{t('settings.platform.configured')}</Badge>
    ) : (
      <Badge variant="muted">{t('settings.platform.notConfigured')}</Badge>
    );

  const anthropicBlock = (
    <div className="space-y-4">
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <label className="text-sm font-medium" htmlFor="anthropic-key">
            {t('settings.platform.anthropicKey')}
          </label>
          {statusBadge(settings.anthropicApiKeyConfigured)}
        </div>
        <PasswordInput
          id="anthropic-key"
          autoComplete="off"
          placeholder={
            settings.anthropicApiKeyHint ??
            t('settings.platform.anthropicKeyPlaceholder')
          }
          value={form.anthropicKey}
          onChange={(e) => patch({ anthropicKey: e.target.value })}
        />
        <p className="text-xs text-muted-foreground">
          {t('settings.platform.geminiKeyHint')}
        </p>
      </div>
      <div className="space-y-2">
        <label className="text-sm font-medium" htmlFor="anthropic-model">
          {t('settings.platform.anthropicModel')}
        </label>
        <Input
          id="anthropic-model"
          placeholder={DEFAULT_ANTHROPIC_MODEL}
          value={form.anthropicModel}
          onChange={(e) => patch({ anthropicModel: e.target.value })}
        />
        <p className="text-xs text-muted-foreground">
          {t('settings.platform.anthropicModelHint')}
        </p>
      </div>
      {settings.usingAnthropicEnvFallback && (
        <InfoCallout tone="warning">
          {t('settings.platform.anthropicEnvFallback')}
        </InfoCallout>
      )}
    </div>
  );

  const geminiBlock = (
    <div className="space-y-4">
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <label className="text-sm font-medium" htmlFor="gemini-key">
            {t('settings.platform.geminiKey')}
          </label>
          {statusBadge(settings.geminiApiKeyConfigured)}
        </div>
        <PasswordInput
          id="gemini-key"
          autoComplete="off"
          placeholder={
            settings.geminiApiKeyHint ??
            t('settings.platform.geminiKeyPlaceholder')
          }
          value={form.geminiKey}
          onChange={(e) => patch({ geminiKey: e.target.value })}
        />
        <p className="text-xs text-muted-foreground">
          {t('settings.platform.geminiKeyHint')}
        </p>
      </div>
      {!isClaude && (
        <div className="space-y-2">
          <label className="text-sm font-medium" htmlFor="gemini-model">
            {t('settings.platform.geminiModel')}
          </label>
          <Input
            id="gemini-model"
            placeholder={DEFAULT_GEMINI_MODEL}
            value={form.geminiModel}
            onChange={(e) => patch({ geminiModel: e.target.value })}
          />
          <p className="text-xs text-muted-foreground">
            {t('settings.platform.geminiModelHint')}
          </p>
        </div>
      )}
      {settings.usingGeminiEnvFallback && (
        <InfoCallout tone="warning">
          {t('settings.platform.geminiEnvFallback')}
        </InfoCallout>
      )}
    </div>
  );

  return (
    <div className="space-y-6">
      <Card>
        <SectionHeader
          icon={Sparkles}
          title={t('settings.platform.aiTitle')}
          description={t('settings.platform.aiDescription')}
        />
        <CardContent className="space-y-5">
          <div className="space-y-2" role="radiogroup">
            <p className="text-sm font-medium">
              {t('settings.platform.llmProvider')}
            </p>
            <ChoiceRow
              checked={!isClaude}
              title={t('settings.platform.llmProviderGemini')}
              hint={t('settings.platform.llmProviderGeminiHint')}
              onSelect={() => patch({ provider: 'gemini' })}
            />
            <ChoiceRow
              checked={isClaude}
              title={t('settings.platform.llmProviderAnthropic')}
              hint={t('settings.platform.llmProviderAnthropicHint')}
              onSelect={() => patch({ provider: 'anthropic' })}
            />
          </div>

          {isClaude ? (
            <>
              {anthropicBlock}
              <div className="space-y-3 border-t pt-4">
                <InfoCallout tone="info">
                  {t('settings.platform.geminiOptional')}
                </InfoCallout>
                {geminiBlock}
              </div>
            </>
          ) : (
            geminiBlock
          )}

          <div className="space-y-2">
            <label className="text-sm font-medium" htmlFor="ai-log-retention">
              {t('settings.platform.aiLogRetentionDays')}
            </label>
            <Input
              id="ai-log-retention"
              type="number"
              min={0}
              max={3650}
              value={form.logRetentionDays}
              onChange={(e) => patch({ logRetentionDays: e.target.value })}
            />
            <p className="text-xs text-muted-foreground">
              {t('settings.platform.aiLogRetentionDaysHint')}
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              disabled={updatePlatform.isPending}
              onClick={() => void handleSave()}
            >
              {updatePlatform.isPending
                ? t('common.actions.saving')
                : t('settings.platform.saveAi')}
            </Button>
            <Button
              type="button"
              variant="outline"
              disabled={testAssistant.isPending || !activeConfigured}
              onClick={() => testAssistant.mutate()}
            >
              {testAssistant.isPending
                ? t('settings.platform.aiTesting')
                : t('settings.platform.aiTest')}
            </Button>
            {settings.anthropicApiKeyConfigured &&
              !settings.usingAnthropicEnvFallback && (
                <Button
                  type="button"
                  variant="ghost"
                  disabled={updatePlatform.isPending}
                  onClick={() => void handleClear('anthropicApiKey')}
                >
                  {t('settings.platform.clearAnthropicKey')}
                </Button>
              )}
            {settings.geminiApiKeyConfigured &&
              !settings.usingGeminiEnvFallback && (
                <Button
                  type="button"
                  variant="ghost"
                  disabled={updatePlatform.isPending}
                  onClick={() => void handleClear('geminiApiKey')}
                >
                  {t('settings.platform.clearGeminiKey')}
                </Button>
              )}
          </div>

          {testAssistant.isSuccess && testAssistant.data?.answer && (
            <p className="rounded-md bg-muted/50 px-3 py-2 text-xs text-muted-foreground">
              {testAssistant.data.answer}
            </p>
          )}
        </CardContent>
      </Card>

      <AiUsageSection settings={settings} />

      <AiAssistantLogsSection />
    </div>
  );
}
