import { CreditCard, KeyRound, UserPlus } from 'lucide-react';
import { DetailFacts, DetailLayout, DetailSection } from '@/components/common';
import { Button } from '@/components/ui/button';
import { useFormatDate, useTranslation } from '@/i18n';
import { useLabels } from '@/i18n/useLabels';
import { formatMoney, formatNumber } from '@/lib/number-format';
import { cn } from '@/lib/utils';
import type { CompanyOverview } from '@/modules/companies';
import type { CompanySubscription } from '@/modules/subscription';
import { PhoneLink } from './shared';
import type { SummaryTone } from './subscription-summary';

const HEADLINE_TONE: Record<SummaryTone, string> = {
  success: '',
  info: '',
  neutral: 'text-muted-foreground',
  warning: 'text-amber-700 dark:text-amber-400',
  danger: 'text-red-600 dark:text-red-400',
};

/**
 * «Umumiy» — super admin korxonani ochganda beradigan savollar javobi:
 * pul to'layaptimi, ishlatyaptimi, kim bilan gaplashaman, jamoasi qanday.
 * Har fakt sahifada faqat shu yerda (2026-12-05, egasi: sahifa «tarqoq» —
 * tarif ham «Obuna»da, ham «Imkoniyatlar»da, xodimlar soni ham tepada,
 * ham «Holat»da turardi). Ulangan xizmatlar holati «Imkoniyatlar»da qoladi,
 * buzilgani esa «Diqqat»ga chiqadi.
 */
export function CompanySummaryTab({
  data,
  overview,
  planName,
  summary,
  onOpenSubscription,
  onResetAdmin,
  onCreateAdmin,
}: {
  data: CompanySubscription;
  overview: CompanyOverview;
  planName: string | null;
  summary: { headline: string; sub: string; tone: SummaryTone };
  onOpenSubscription: () => void;
  onResetAdmin: () => void;
  onCreateAdmin: () => void;
}) {
  const { t } = useTranslation();
  const { formatDate, formatDateTime } = useFormatDate();
  const { roles } = useLabels();

  const lastPaid = data.invoices
    .filter((i) => i.status === 'paid')
    .sort((a, b) => (b.paidAt ?? b.createdAt).localeCompare(a.paidAt ?? a.createdAt))[0];

  const fee = data.monthlyFee ? formatMoney(data.monthlyFee) : null;
  const admin = data.primaryAdmin?.fullName?.trim() ? data.primaryAdmin : null;
  const roleRows = Object.entries(overview.users.byRole).sort(([, a], [, b]) => b - a);
  const { activity, usage, users } = overview;

  const activityFacts = [
    {
      label: t('companies.overview.lastLogin'),
      value: activity.lastLoginAt ? formatDateTime(activity.lastLoginAt) : null,
    },
    {
      label: t('companies.overview.lastOrder'),
      value: activity.lastOrderAt ? formatDateTime(activity.lastOrderAt) : null,
    },
    { label: t('nav.orders'), value: formatNumber(usage.orders) },
    { label: t('nav.customers'), value: formatNumber(usage.customers) },
  ];

  return (
    <DetailLayout
      aside={
        <>
          <DetailSection title={t('companies.createDialog.adminSection')}>
            {admin ? (
              <div className="space-y-3">
                <div>
                  <p className="text-sm font-semibold">{admin.fullName.trim()}</p>
                  <p className="text-sm tabular-nums text-muted-foreground">
                    <PhoneLink value={admin.phone} />
                  </p>
                </div>
                <Button variant="outline" size="sm" className="w-full" onClick={onResetAdmin}>
                  <KeyRound className="size-3.5" />
                  {t('companies.admin.resetAction')}
                </Button>
              </div>
            ) : (
              // Rahbarsiz korxonaga hech kim kira olmaydi — «Diqqat»da ham bor,
              // lekin tugma shu kartada ham turadi: odam uni shu yerdan qidiradi.
              <div className="space-y-3">
                <p className="text-sm text-red-600 dark:text-red-400">
                  {t('companies.admin.missing')}
                </p>
                <Button size="sm" className="w-full" onClick={onCreateAdmin}>
                  <UserPlus className="size-3.5" />
                  {t('companies.admin.createAction')}
                </Button>
              </div>
            )}
          </DetailSection>

          <DetailSection
            title={t('companies.detail.summary.team')}
            description={t('companies.detail.summary.teamLine', {
              total: users.total,
              active: users.active,
            })}
          >
            <DetailFacts
              rows={[
                ...roleRows.map(([role, count]) => ({
                  label: roles[role] ?? role,
                  value: <span className="tabular-nums">{count}</span>,
                })),
                {
                  label: t('companies.overview.telegramLinked'),
                  value: <span className="tabular-nums">{users.telegramLinked}</span>,
                },
              ]}
            />
          </DetailSection>
        </>
      }
    >
      <DetailSection
        title={t('subscription.tab')}
        action={
          data.isActive ? (
            <Button variant="outline" size="sm" onClick={onOpenSubscription}>
              <CreditCard className="size-3.5" />
              {t('companies.actions.manage')}
            </Button>
          ) : null
        }
      >
        <p
          className={cn(
            'text-3xl font-semibold tracking-tight tabular-nums',
            HEADLINE_TONE[summary.tone],
          )}
        >
          {summary.headline}
        </p>
        {summary.sub ? (
          <p className="mt-1 text-sm text-muted-foreground">{summary.sub}</p>
        ) : null}
        <div className="mt-4 border-t border-border/60 pt-3">
          <DetailFacts
            rows={[
              {
                label: t('companies.detail.summary.plan'),
                value: planName ?? '—',
              },
              {
                label: t('subscription.fields.monthlyFee'),
                value: fee ?? (
                  <span className="font-normal text-muted-foreground">{t('common.notSet')}</span>
                ),
              },
              {
                label: t('companies.detail.summary.lastPayment'),
                value: lastPaid ? (
                  <>
                    {formatMoney(lastPaid.amount)}
                    <span className="ml-1.5 font-normal text-muted-foreground">
                      {formatDate(lastPaid.paidAt ?? lastPaid.createdAt)}
                    </span>
                  </>
                ) : (
                  <span className="font-normal text-muted-foreground">
                    {t('companies.detail.summary.noPayment')}
                  </span>
                ),
              },
              ...(data.totalPaid > 0
                ? [
                    {
                      label: t('companies.detail.summary.totalPaid'),
                      value: formatMoney(data.totalPaid),
                    },
                  ]
                : []),
            ]}
          />
        </div>
      </DetailSection>

      <DetailSection title={t('companies.detail.summary.activity')}>
        <dl className="grid grid-cols-2 gap-x-6 gap-y-4">
          {activityFacts.map((fact) => (
            <div key={fact.label} className="min-w-0">
              <dt className="text-xs text-muted-foreground">{fact.label}</dt>
              <dd
                className={cn(
                  'mt-1 text-base font-semibold tabular-nums',
                  fact.value === null && 'text-sm font-normal text-muted-foreground',
                )}
              >
                {fact.value ?? t('companies.overview.noActivity')}
              </dd>
            </div>
          ))}
        </dl>
      </DetailSection>
    </DetailLayout>
  );
}
