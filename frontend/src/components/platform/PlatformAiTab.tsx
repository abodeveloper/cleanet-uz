import { Sparkles } from 'lucide-react';
import { useTranslation } from '@/i18n';
import { LoadingState, SectionHeader } from '@/components/common';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { PasswordInput } from '@/components/ui/password-input';
import { useServerDraft } from '@/hooks/useServerDraft';
import {
  usePlatformSettings,
  useUpdatePlatformSettings,
} from '@/modules/platform-settings';
import { useTestAssistant } from '@/modules/ai-assistant';
import { AiAssistantLogsSection } from './AiAssistantLogsSection';

const DEFAULT_MODEL = 'gemini-1.5-flash';

/** AI yordamchi tab: Gemini sozlamalari va savollar jurnali. */
export function PlatformAiTab() {
  const { t } = useTranslation();
  const { data: settings, isLoading } = usePlatformSettings(true);
  const updatePlatform = useUpdatePlatformSettings();
  const testAssistant = useTestAssistant();

  // Kalit serverdan qaytmaydi — maydon har doim bo'sh boshlanadi.
  const { value: form, patch, reset } = useServerDraft({
    apiKey: '',
    model: settings?.geminiModel || DEFAULT_MODEL,
    logRetentionDays: String(settings?.aiAssistantLogRetentionDays ?? 7),
  });

  if (isLoading || !settings) {
    return <LoadingState />;
  }

  const handleSave = async () => {
    await updatePlatform.mutateAsync({
      geminiModel: form.model.trim() || DEFAULT_MODEL,
      aiAssistantLogRetentionDays: Number(form.logRetentionDays),
      ...(form.apiKey.trim() ? { geminiApiKey: form.apiKey.trim() } : {}),
    });
    reset();
  };

  const handleClearKey = async () => {
    await updatePlatform.mutateAsync({ geminiApiKey: '' });
    reset();
  };

  return (
    <div className="space-y-6">
      <Card>
        <SectionHeader
          icon={Sparkles}
          title={t('settings.platform.aiTitle')}
          description={t('settings.platform.aiDescription')}
        />
        <CardContent className="space-y-4">
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <label className="text-sm font-medium" htmlFor="gemini-key">
                {t('settings.platform.geminiKey')}
              </label>
              {settings?.geminiApiKeyConfigured ? (
                <Badge variant="success">{t('settings.platform.configured')}</Badge>
              ) : (
                <Badge variant="muted">{t('settings.platform.notConfigured')}</Badge>
              )}
            </div>
            <PasswordInput
              id="gemini-key"
              autoComplete="off"
              placeholder={
                settings?.geminiApiKeyHint ??
                t('settings.platform.geminiKeyPlaceholder')
              }
              value={form.apiKey}
              onChange={(e) => patch({ apiKey: e.target.value })}
            />
            <p className="text-xs text-muted-foreground">
              {t('settings.platform.geminiKeyHint')}
            </p>
          </div>

          <div className="space-y-2">
            <label className="text-sm font-medium" htmlFor="gemini-model">
              {t('settings.platform.geminiModel')}
            </label>
            <Input
              id="gemini-model"
              placeholder={DEFAULT_MODEL}
              value={form.model}
              onChange={(e) => patch({ model: e.target.value })}
            />
            <p className="text-xs text-muted-foreground">
              {t('settings.platform.geminiModelHint')}
            </p>
          </div>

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

          {settings?.usingGeminiEnvFallback && (
            <p className="rounded-md bg-amber-500/10 px-3 py-2 text-xs text-amber-800 dark:text-amber-300">
              {t('settings.platform.geminiEnvFallback')}
            </p>
          )}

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
              disabled={testAssistant.isPending || !settings?.geminiApiKeyConfigured}
              onClick={() => testAssistant.mutate()}
            >
              {testAssistant.isPending
                ? t('settings.platform.aiTesting')
                : t('settings.platform.aiTest')}
            </Button>
            {settings?.geminiApiKeyConfigured && !settings.usingGeminiEnvFallback && (
              <Button
                type="button"
                variant="ghost"
                disabled={updatePlatform.isPending}
                onClick={() => void handleClearKey()}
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

      <AiAssistantLogsSection />
    </div>
  );
}
