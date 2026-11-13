import { Link } from 'react-router-dom';
import {
  ArrowRight,
  DollarSign,
  Gauge,
  MessagesSquare,
  ScrollText,
} from 'lucide-react';
import { useTranslation } from '@/i18n';
import { InfoCallout, LoadingState, SectionHeader } from '@/components/common';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { useServerDraft } from '@/hooks/useServerDraft';
import {
  usePlatformSettings,
  useUpdatePlatformSettings,
} from '@/modules/platform-settings';

/** Provayder — brend nomi, tarjima qilinmaydi. */
const PROVIDER_NAMES: Record<string, string> = {
  gemini: 'Gemini',
  anthropic: 'Claude',
  deepinfra: 'DeepInfra',
};

/** «0,03» ham «0.03» ham o‘qilsin — brauzer tiliga qarab vergul yoziladi. */
function parseNum(raw: string): number {
  const n = Number(raw.trim().replace(',', '.'));
  return Number.isFinite(n) ? n : 0;
}

function parseNumOrNull(raw: string): number | null {
  const t = raw.trim().replace(',', '.');
  if (t === '') return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
}

function LimitField({
  id,
  label,
  value,
  onChange,
  suffix,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (next: string) => void;
  suffix?: string;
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
          className={suffix ? 'pr-10' : undefined}
          autoComplete="off"
        />
        {suffix && (
          <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-xs text-muted-foreground">
            {suffix}
          </span>
        )}
      </div>
    </div>
  );
}

function GroupTitle({
  icon: Icon,
  title,
}: {
  icon: typeof MessagesSquare;
  title: string;
}) {
  return (
    <div className="flex items-center gap-2">
      <span className="flex size-7 items-center justify-center rounded-md bg-muted text-muted-foreground">
        <Icon className="size-3.5" />
      </span>
      <h3 className="text-sm font-semibold tracking-tight">{title}</h3>
    </div>
  );
}

/**
 * AI chegaralari: savol limity, oylik $, token narxi, jurnal.
 * Natija — «AI nazorat»da; bu yerda faqat sozlama.
 */
export function PlatformAiLimitsTab() {
  const { t } = useTranslation();
  const { data: settings, isLoading } = usePlatformSettings(true);
  const update = useUpdatePlatformSettings();

  const server = {
    dailyCompany: String(settings?.aiDailyCompanyLimit ?? 100),
    dailyUser: String(settings?.aiDailyUserLimit ?? 30),
    monthlyUsd: String(settings?.aiMonthlyCompanyUsd ?? 5),
    priceIn:
      settings?.aiPriceInputPerM == null
        ? ''
        : String(settings.aiPriceInputPerM),
    priceOut:
      settings?.aiPriceOutputPerM == null
        ? ''
        : String(settings.aiPriceOutputPerM),
    speechIn:
      settings?.aiSpeechPriceInputPerM == null
        ? ''
        : String(settings.aiSpeechPriceInputPerM),
    speechOut:
      settings?.aiSpeechPriceOutputPerM == null
        ? ''
        : String(settings.aiSpeechPriceOutputPerM),
    embedIn:
      settings?.aiEmbedPriceInputPerM == null
        ? ''
        : String(settings.aiEmbedPriceInputPerM),
    logRetentionDays: String(settings?.aiAssistantLogRetentionDays ?? 7),
  };

  const { value: form, patch, reset } = useServerDraft(server);
  const dirty = form !== server;

  if (isLoading || !settings) {
    return <LoadingState kind="data" />;
  }

  const handleSave = async () => {
    await update.mutateAsync({
      aiDailyCompanyLimit: parseNum(form.dailyCompany),
      aiDailyUserLimit: parseNum(form.dailyUser),
      aiMonthlyCompanyUsd: parseNum(form.monthlyUsd),
      aiPriceInputPerM: parseNumOrNull(form.priceIn),
      aiPriceOutputPerM: parseNumOrNull(form.priceOut),
      aiSpeechPriceInputPerM: parseNumOrNull(form.speechIn),
      aiSpeechPriceOutputPerM: parseNumOrNull(form.speechOut),
      aiEmbedPriceInputPerM: parseNumOrNull(form.embedIn),
      aiAssistantLogRetentionDays: Math.max(
        0,
        Math.min(3650, Math.round(parseNum(form.logRetentionDays))),
      ),
    });
    reset();
  };

  const geminiWithoutPrice =
    settings.llmProvider === 'gemini' &&
    parseNumOrNull(form.priceIn) == null &&
    parseNumOrNull(form.priceOut) == null &&
    parseNum(form.monthlyUsd) > 0;

  return (
    <Card>
      <SectionHeader
        icon={Gauge}
        title={t('settings.platform.aiLimitsTitle')}
        description={t('settings.platform.aiLimitsDescription')}
        action={
          <Button type="button" variant="outline" size="sm" asChild>
            <Link to="/platform/ai">
              {t('settings.platform.aiLimitsOpenOversight')}
              <ArrowRight className="size-3.5" />
            </Link>
          </Button>
        }
      />
      <CardContent className="space-y-6">
        <section className="space-y-3">
          <GroupTitle
            icon={MessagesSquare}
            title={t('settings.platform.aiLimitsQuestionsTitle')}
          />
          <div className="grid gap-3 sm:grid-cols-3">
            <LimitField
              id="ai-daily-company"
              label={t('settings.platform.aiDailyCompanyLimit')}
              value={form.dailyCompany}
              onChange={(dailyCompany) => patch({ dailyCompany })}
              suffix={t('settings.platform.aiUnitQuestions')}
            />
            <LimitField
              id="ai-daily-user"
              label={t('settings.platform.aiDailyUserLimit')}
              value={form.dailyUser}
              onChange={(dailyUser) => patch({ dailyUser })}
              suffix={t('settings.platform.aiUnitQuestions')}
            />
            <LimitField
              id="ai-monthly-usd"
              label={t('settings.platform.aiMonthlyCompanyUsd')}
              value={form.monthlyUsd}
              onChange={(monthlyUsd) => patch({ monthlyUsd })}
              suffix="$"
            />
          </div>
          <InfoCallout tone="info">
            {t('settings.platform.aiLimitZeroHint')}
          </InfoCallout>
        </section>

        <section className="space-y-3 border-t border-border/70 pt-5">
          <GroupTitle
            icon={DollarSign}
            title={t('settings.platform.aiLimitsPriceTitle')}
          />
          <p className="text-sm font-medium">
            {t('settings.platform.aiChatPriceTitle', {
              model: settings.aiTasks.chat.model,
            })}
          </p>
          <div className="grid gap-3 sm:grid-cols-2">
            <LimitField
              id="ai-price-in"
              label={t('settings.platform.aiPriceInputPerM')}
              value={form.priceIn}
              onChange={(priceIn) => patch({ priceIn })}
              suffix="$"
            />
            <LimitField
              id="ai-price-out"
              label={t('settings.platform.aiPriceOutputPerM')}
              value={form.priceOut}
              onChange={(priceOut) => patch({ priceOut })}
              suffix="$"
            />
          </div>
          <InfoCallout tone="info">
            {t('settings.platform.aiPriceHint', {
              provider: PROVIDER_NAMES[settings.llmProvider] ?? settings.llmProvider,
            })}
          </InfoCallout>
          {/* Narx ISHGA bog'langan: qidiruv va ovoz o'z modeli narxi bilan.
              Ish o'chiq bo'lsa uning narxi kerak emas — maydon ko'rinmaydi. */}
          {settings.aiTasks.embed.provider !== 'off' && (
            <div className="space-y-3 pt-2">
              <p className="text-sm font-medium">
                {t('settings.platform.aiEmbedPriceTitle', {
                  model: settings.aiTasks.embed.model ?? '',
                })}
              </p>
              <div className="grid gap-3 sm:grid-cols-2">
                <LimitField
                  id="ai-embed-price-in"
                  label={t('settings.platform.aiPriceInputPerM')}
                  value={form.embedIn}
                  onChange={(embedIn) => patch({ embedIn })}
                  suffix="$"
                />
              </div>
            </div>
          )}
          {settings.aiTasks.speech.provider !== 'off' && (
            <div className="space-y-3 pt-2">
              <p className="text-sm font-medium">
                {t('settings.platform.aiSpeechPriceTitle', {
                  model: settings.aiTasks.speech.model ?? '',
                })}
              </p>
              <div className="grid gap-3 sm:grid-cols-2">
                <LimitField
                  id="ai-speech-price-in"
                  label={t('settings.platform.aiPriceInputPerM')}
                  value={form.speechIn}
                  onChange={(speechIn) => patch({ speechIn })}
                  suffix="$"
                />
                <LimitField
                  id="ai-speech-price-out"
                  label={t('settings.platform.aiPriceOutputPerM')}
                  value={form.speechOut}
                  onChange={(speechOut) => patch({ speechOut })}
                  suffix="$"
                />
              </div>
            </div>
          )}
          <InfoCallout tone="info">
            {t('settings.platform.aiTaskPriceHint')}
          </InfoCallout>
          {geminiWithoutPrice && (
            <InfoCallout tone="warning">
              {t('settings.platform.aiGeminiNoPrice')}
            </InfoCallout>
          )}
        </section>

        <section className="space-y-3 border-t border-border/70 pt-5">
          <GroupTitle
            icon={ScrollText}
            title={t('settings.platform.aiLimitsJournalTitle')}
          />
          <div className="max-w-xs">
            <LimitField
              id="ai-log-retention"
              label={t('settings.platform.aiLogRetentionDays')}
              value={form.logRetentionDays}
              onChange={(logRetentionDays) => patch({ logRetentionDays })}
              suffix={t('settings.platform.aiUnitDays')}
            />
          </div>
          <InfoCallout tone="info">
            {t('settings.platform.aiLogRetentionDaysHint')}
          </InfoCallout>
        </section>

        <div className="flex flex-wrap items-center gap-3 border-t border-border/70 pt-4">
          <Button
            type="button"
            disabled={update.isPending || !dirty}
            onClick={() => void handleSave()}
          >
            {update.isPending
              ? t('common.actions.saving')
              : t('settings.platform.aiSaveLimits')}
          </Button>
          {dirty && (
            <button
              type="button"
              className="text-sm text-muted-foreground underline-offset-2 hover:underline"
              onClick={() => reset()}
            >
              {t('common.actions.cancel')}
            </button>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
