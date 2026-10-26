import { TrendingUp } from 'lucide-react';
import { LoadingState, SectionHeader } from '@/components/common';
import { Card, CardContent } from '@/components/ui/card';
import { useTranslation } from '@/i18n';
import { formatMoney, formatNumber } from '@/lib/number-format';
import { type ForecastRange, useInsightsForecast } from '@/modules/insights';

/**
 * Keyingi 7 / 30 kun prognozi — bitta raqam emas, ORALIQ, va yonida
 * o'tgan shuncha kunning haqiqati (taqqoslash). Tarix kam bo'lsa prognoz
 * ko'rsatilmaydi va nega ekani aytiladi.
 */
export function InsightsForecastCard() {
  const { t } = useTranslation();
  const forecast = useInsightsForecast();

  return (
    <Card>
      <SectionHeader
        icon={TrendingUp}
        title={t('insights.forecast.title')}
        description={t('insights.forecast.description')}
      />
      <CardContent className="space-y-4">
        {forecast.isLoading || !forecast.data ? (
          <LoadingState />
        ) : forecast.data.metrics.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            {t('insights.forecast.notEnough', {
              days: forecast.data.historyDays,
              weeks: Math.ceil(forecast.data.minDays / 7),
            })}
          </p>
        ) : (
          forecast.data.metrics.map((m) => {
            const money = m.metric === 'revenue';
            const fmt = (n: number) =>
              money
                ? formatMoney(n)
                : t('insights.forecast.orders', { count: formatNumber(n) });
            // Birlik oraliqda BIR marta: «63–85 ta», «17 900 000 – 24 900 000 so'm».
            const range = (r: ForecastRange) =>
              money
                ? `${formatNumber(r.low)} – ${formatMoney(r.high)}`
                : t('insights.forecast.orders', {
                    count: `${formatNumber(r.low)}–${formatNumber(r.high)}`,
                  });
            const line = (label: string, r: ForecastRange, actual: number) => (
              <div className="grid grid-cols-[7.5rem_1fr] gap-x-3 text-sm">
                <span className="pt-0.5 text-muted-foreground">{label}</span>
                <div className="min-w-0">
                  <p className="font-semibold tabular-nums">
                    {t('insights.forecast.about', { value: fmt(r.value) })}
                  </p>
                  <p className="text-xs tabular-nums text-muted-foreground">
                    {t('insights.forecast.rangeLine', {
                      range: range(r),
                      actual: fmt(actual),
                    })}
                  </p>
                </div>
              </div>
            );
            return (
              <div key={m.metric} className="space-y-2.5">
                <p className="text-sm font-medium">
                  {t(`insights.forecast.metric.${m.metric}`)}
                </p>
                {line(t('insights.forecast.next7'), m.week, m.lastWeek)}
                {line(t('insights.forecast.next30'), m.month, m.lastMonth)}
              </div>
            );
          })
        )}
      </CardContent>
    </Card>
  );
}
