import { useState } from 'react';
import { ChevronLeft, ChevronRight, Gauge } from 'lucide-react';
import { useTranslation } from '@/i18n';
import { InfoCallout, LoadingState, SectionHeader } from '@/components/common';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { useServerDraft } from '@/hooks/useServerDraft';
import { formatNumber } from '@/lib/number-format';
import { useAiUsage } from '@/modules/ai-assistant';
import {
  type PlatformSettingsView,
  useUpdatePlatformSettings,
} from '@/modules/platform-settings';

function currentMonth(): string {
  // Toshkent bo'yicha oy (UTC+5) — serverdagi kun kaliti bilan bir xil.
  return new Date(Date.now() + 5 * 3600_000).toISOString().slice(0, 7);
}

function shiftMonth(month: string, delta: number): string {
  const [y, m] = month.split('-').map(Number);
  const d = new Date(Date.UTC(y, m - 1 + delta, 1));
  return d.toISOString().slice(0, 7);
}

const usd = (value: number) =>
  `$${value.toFixed(value > 0 && value < 0.01 ? 4 : 2)}`;

const numOrNull = (raw: string) => (raw.trim() === '' ? null : Number(raw));

/**
 * AI sarfi: chegaralar (savol soni, oylik $, token narxi) va korxonalar
 * bo'yicha oylik sarf. Savol — asosiy birlik (rahbar tokenni bilmaydi),
 * $ — sug'urta.
 */
export function AiUsageSection({ settings }: { settings: PlatformSettingsView }) {
  const { t } = useTranslation();
  const update = useUpdatePlatformSettings();
  const [month, setMonth] = useState(currentMonth);
  const usage = useAiUsage(month);

  const { value: form, patch, reset } = useServerDraft({
    dailyCompany: String(settings.aiDailyCompanyLimit),
    dailyUser: String(settings.aiDailyUserLimit),
    monthlyUsd: String(settings.aiMonthlyCompanyUsd),
    priceIn: settings.aiPriceInputPerM == null ? '' : String(settings.aiPriceInputPerM),
    priceOut: settings.aiPriceOutputPerM == null ? '' : String(settings.aiPriceOutputPerM),
  });

  const handleSave = async () => {
    await update.mutateAsync({
      aiDailyCompanyLimit: Number(form.dailyCompany) || 0,
      aiDailyUserLimit: Number(form.dailyUser) || 0,
      aiMonthlyCompanyUsd: Number(form.monthlyUsd) || 0,
      aiPriceInputPerM: numOrNull(form.priceIn),
      aiPriceOutputPerM: numOrNull(form.priceOut),
    });
    reset();
  };

  const geminiWithoutPrice =
    settings.llmProvider === 'gemini' &&
    settings.aiPriceInputPerM == null &&
    settings.aiMonthlyCompanyUsd > 0;

  const rows = usage.data?.rows ?? [];
  const total = rows.reduce(
    (acc, r) => ({
      questions: acc.questions + r.questions,
      tokens: acc.tokens + r.inputTokens + r.outputTokens,
      cost: acc.cost + r.costUsd,
    }),
    { questions: 0, tokens: 0, cost: 0 },
  );

  const field = (
    id: string,
    label: string,
    key: keyof typeof form,
    step = '1',
  ) => (
    <div className="space-y-1.5">
      <label className="text-sm font-medium" htmlFor={id}>
        {label}
      </label>
      <Input
        id={id}
        type="number"
        min={0}
        step={step}
        value={form[key]}
        onChange={(e) => patch({ [key]: e.target.value })}
      />
    </div>
  );

  return (
    <Card>
      <SectionHeader
        icon={Gauge}
        title={t('settings.platform.aiUsageTitle')}
        description={t('settings.platform.aiUsageDescription')}
      />
      <CardContent className="space-y-5">
        <div className="grid gap-4 sm:grid-cols-3">
          {field('ai-daily-company', t('settings.platform.aiDailyCompanyLimit'), 'dailyCompany')}
          {field('ai-daily-user', t('settings.platform.aiDailyUserLimit'), 'dailyUser')}
          {field('ai-monthly-usd', t('settings.platform.aiMonthlyCompanyUsd'), 'monthlyUsd', '0.01')}
        </div>
        <p className="text-xs text-muted-foreground">
          {t('settings.platform.aiLimitZeroHint')}
        </p>

        <div className="grid gap-4 sm:grid-cols-2">
          {field('ai-price-in', t('settings.platform.aiPriceInputPerM'), 'priceIn', '0.0001')}
          {field('ai-price-out', t('settings.platform.aiPriceOutputPerM'), 'priceOut', '0.0001')}
        </div>
        <p className="text-xs text-muted-foreground">
          {t('settings.platform.aiPriceHint')}
        </p>

        {geminiWithoutPrice && (
          <InfoCallout tone="warning">
            {t('settings.platform.aiGeminiNoPrice')}
          </InfoCallout>
        )}

        <Button
          type="button"
          disabled={update.isPending}
          onClick={() => void handleSave()}
        >
          {update.isPending
            ? t('common.actions.saving')
            : t('settings.platform.aiSaveLimits')}
        </Button>

        <div className="space-y-3 border-t pt-4">
          <div className="flex items-center justify-between gap-2">
            <p className="text-sm font-medium">
              {t('settings.platform.aiUsageMonth')}
            </p>
            <div className="flex items-center rounded-lg border">
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label={t('settings.platform.aiUsagePrev')}
                onClick={() => setMonth((m) => shiftMonth(m, -1))}
              >
                <ChevronLeft className="size-4" />
              </Button>
              <span className="min-w-20 text-center text-sm tabular-nums">
                {month}
              </span>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label={t('settings.platform.aiUsageNext')}
                disabled={month >= currentMonth()}
                onClick={() => setMonth((m) => shiftMonth(m, 1))}
              >
                <ChevronRight className="size-4" />
              </Button>
            </div>
          </div>

          {usage.isLoading ? (
            <LoadingState />
          ) : rows.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              {t('settings.platform.aiUsageEmpty')}
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t('settings.platform.aiUsageCompany')}</TableHead>
                  <TableHead className="text-right">
                    {t('settings.platform.aiUsageQuestions')}
                  </TableHead>
                  <TableHead className="text-right">
                    {t('settings.platform.aiUsageTokens')}
                  </TableHead>
                  <TableHead className="text-right">
                    {t('settings.platform.aiUsageCost')}
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((r) => (
                  <TableRow key={r.companyId}>
                    <TableCell>{r.companyName}</TableCell>
                    <TableCell className="text-right tabular-nums">
                      {formatNumber(r.questions)}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {formatNumber(r.inputTokens + r.outputTokens)}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {usd(r.costUsd)}
                    </TableCell>
                  </TableRow>
                ))}
                <TableRow className="font-medium">
                  <TableCell>{t('settings.platform.aiUsageTotal')}</TableCell>
                  <TableCell className="text-right tabular-nums">
                    {formatNumber(total.questions)}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {formatNumber(total.tokens)}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {usd(total.cost)}
                  </TableCell>
                </TableRow>
              </TableBody>
            </Table>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
