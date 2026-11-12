import { BarChart3 } from 'lucide-react';
import { useLabels, useTranslation } from '@/i18n';
import { InfoCallout, LoadingState, SectionHeader } from '@/components/common';
import { Card, CardContent } from '@/components/ui/card';
import { useCompanyAiUsage } from '@/modules/company-ai';
import { roleToneClass } from '@/lib/role-tone';
import { cn } from '@/lib/utils';

/**
 * Rahbar: shu oy kim qancha so‘radi va hisobning qancha qismi ketdi.
 * Avval xulosa so‘z bilan, ostida odamlar. Cleanet narxi ($) ko‘rsatilmaydi —
 * faqat ulush.
 */
export function CompanyAiUsageCard() {
  const { t } = useTranslation();
  const labels = useLabels();
  const { data, isLoading } = useCompanyAiUsage();

  if (isLoading || !data) {
    return (
      <Card>
        <CardContent className="py-6">
          <LoadingState kind="data" />
        </CardContent>
      </Card>
    );
  }

  const pct = data.budgetUsedPct;
  const budgetLine = data.ownKey
    ? t('settings.companyAi.usage.ownKey')
    : pct == null
      ? null
      : t('settings.companyAi.usage.budget', { pct: String(pct) });
  const budgetTone =
    pct == null ? '' : pct >= 100 ? 'bg-destructive' : pct >= 80 ? 'bg-amber-500' : 'bg-primary';

  return (
    <Card>
      <SectionHeader
        icon={BarChart3}
        title={t('settings.companyAi.usage.title')}
        description={t('settings.companyAi.usage.description')}
      />
      <CardContent className="space-y-4">
        {!data.enabled && (
          <InfoCallout tone="warning">
            {t('settings.companyAi.usage.disabled')}
          </InfoCallout>
        )}

        <div className="space-y-2">
          <p className="text-base font-semibold">
            {data.monthQuestions > 0
              ? t('settings.companyAi.usage.headline', {
                  count: String(data.monthQuestions),
                  today: String(data.todayQuestions),
                })
              : t('settings.companyAi.usage.empty')}
          </p>
          {budgetLine && (
            <p className="text-sm text-muted-foreground">{budgetLine}</p>
          )}
          {pct != null && !data.ownKey && (
            <div className="h-2 overflow-hidden rounded-full bg-muted">
              <div
                className={cn('h-full rounded-full', budgetTone)}
                style={{ width: `${Math.min(100, pct)}%` }}
              />
            </div>
          )}
          {pct != null && pct >= 100 && !data.ownKey && (
            <InfoCallout tone="warning">
              {t('settings.companyAi.usage.exhausted')}
            </InfoCallout>
          )}
        </div>

        {data.people.length > 0 && (
          <ul className="divide-y divide-border/60 rounded-lg border border-border/60">
            {data.people.map((p) => (
              <li
                key={p.userId}
                className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5"
              >
                <div className="flex min-w-0 items-center gap-2">
                  <span className="truncate text-sm font-medium">
                    {p.name ?? t('settings.companyAi.usage.unknownPerson')}
                  </span>
                  {p.role && (
                    <span
                      className={cn(
                        'rounded-md px-1.5 py-0.5 text-xs font-medium',
                        roleToneClass(p.role),
                      )}
                    >
                      {labels.roles[p.role] ?? p.role}
                    </span>
                  )}
                </div>
                <span className="text-sm tabular-nums text-muted-foreground">
                  {p.dailyLimit == null
                    ? t('settings.companyAi.usage.todayNoLimit', {
                        today: String(p.todayQuestions),
                      })
                    : t('settings.companyAi.usage.todayOfLimit', {
                        today: String(p.todayQuestions),
                        limit: String(p.dailyLimit),
                      })}
                  {' · '}
                  {t('settings.companyAi.usage.month', {
                    count: String(p.monthQuestions),
                  })}
                </span>
              </li>
            ))}
          </ul>
        )}

        {data.systemCalls && (
          <p className="text-xs text-muted-foreground">
            {t('settings.companyAi.usage.systemCalls')}
          </p>
        )}
      </CardContent>
    </Card>
  );
}
