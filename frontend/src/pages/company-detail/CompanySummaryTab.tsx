import {
  Activity,
  Banknote,
  Briefcase,
  CalendarClock,
  ClipboardList,
  Crown,
  CreditCard,
  Droplets,
  Headset,
  KeyRound,
  LogIn,
  Package,
  Receipt,
  Send,
  ShoppingBag,
  Star,
  Truck,
  UserPlus,
  UserRound,
  Users,
  Wallet,
  WashingMachine,
  type LucideIcon,
} from 'lucide-react';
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

/** Katta javob yonidagi ikonka — rangi obuna holatini aytadi. */
const HEADLINE_ICON_TONE: Record<SummaryTone, string> = {
  success: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-300',
  info: 'bg-sky-500/10 text-sky-600 dark:text-sky-300',
  neutral: 'bg-muted text-muted-foreground',
  warning: 'bg-amber-500/10 text-amber-600 dark:text-amber-300',
  danger: 'bg-red-500/10 text-red-600 dark:text-red-300',
};

const ROLE_ICON: Record<string, LucideIcon> = {
  operator: Headset,
  manager: Briefcase,
  cashier: Wallet,
  driver: Truck,
  on_site_washer: WashingMachine,
  washer: Droplets,
  packager: Package,
  company_admin: Crown,
};

/** Qator nomi oldida kichik rangli ikonka — ko'z qatorni tez topadi. */
function IconLabel({ icon: Icon, tone, children }: { icon: LucideIcon; tone: string; children: React.ReactNode }) {
  return (
    <span className="inline-flex items-center gap-2.5">
      <Icon className={cn('size-4 shrink-0', tone)} aria-hidden />
      {children}
    </span>
  );
}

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
      icon: LogIn,
      tone: 'bg-sky-500/10 text-sky-600 dark:text-sky-300',
    },
    {
      label: t('companies.overview.lastOrder'),
      value: activity.lastOrderAt ? formatDateTime(activity.lastOrderAt) : null,
      icon: ShoppingBag,
      tone: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-300',
    },
    {
      label: t('nav.orders'),
      value: formatNumber(usage.orders),
      icon: ClipboardList,
      tone: 'bg-violet-500/10 text-violet-600 dark:text-violet-300',
    },
    {
      label: t('nav.customers'),
      value: formatNumber(usage.customers),
      icon: Users,
      tone: 'bg-amber-500/10 text-amber-600 dark:text-amber-300',
    },
  ];

  return (
    <DetailLayout
      aside={
        <>
          <DetailSection icon={UserRound} tone="primary" title={t('companies.createDialog.adminSection')}>
            {admin ? (
              <div className="space-y-3">
                <div className="flex items-center gap-3 rounded-xl bg-muted/50 p-3">
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary text-sm font-semibold text-primary-foreground">
                    {admin.fullName.trim().charAt(0).toUpperCase()}
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold">{admin.fullName.trim()}</p>
                    <p className="text-sm tabular-nums text-muted-foreground">
                      <PhoneLink value={admin.phone} />
                    </p>
                  </div>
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
            icon={Users}
            tone="violet"
            title={t('companies.detail.summary.team')}
            description={t('companies.detail.summary.teamLine', {
              total: users.total,
              active: users.active,
            })}
          >
            <DetailFacts
              rows={[
                ...roleRows.map(([role, count]) => ({
                  label: (
                    <IconLabel icon={ROLE_ICON[role] ?? UserRound} tone="text-violet-500">
                      {roles[role] ?? role}
                    </IconLabel>
                  ),
                  value: <span className="tabular-nums">{count}</span>,
                })),
                {
                  label: (
                    <IconLabel icon={Send} tone="text-sky-500">
                      {t('companies.overview.telegramLinked')}
                    </IconLabel>
                  ),
                  value: <span className="tabular-nums">{users.telegramLinked}</span>,
                },
              ]}
            />
          </DetailSection>
        </>
      }
    >
      <DetailSection
        icon={CreditCard}
        tone="primary"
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
        <div className="flex items-center gap-4">
          <span
            className={cn(
              'flex size-14 shrink-0 items-center justify-center rounded-2xl',
              HEADLINE_ICON_TONE[summary.tone],
            )}
          >
            <CalendarClock className="size-7" aria-hidden />
          </span>
          <div className="min-w-0">
            <p
              className={cn(
                'text-3xl font-semibold tracking-tight tabular-nums',
                HEADLINE_TONE[summary.tone],
              )}
            >
              {summary.headline}
            </p>
            {summary.sub ? (
              <p className="mt-0.5 text-sm text-muted-foreground">{summary.sub}</p>
            ) : null}
          </div>
        </div>
        <div className="mt-4 border-t border-border/60 pt-3">
          <DetailFacts
            rows={[
              {
                label: (
                  <IconLabel icon={Star} tone="text-violet-500">
                    {t('companies.detail.summary.plan')}
                  </IconLabel>
                ),
                value: planName ?? '—',
              },
              {
                label: (
                  <IconLabel icon={Banknote} tone="text-emerald-500">
                    {t('subscription.fields.monthlyFee')}
                  </IconLabel>
                ),
                value: fee ?? (
                  <span className="font-normal text-muted-foreground">{t('common.notSet')}</span>
                ),
              },
              {
                label: (
                  <IconLabel icon={Receipt} tone="text-sky-500">
                    {t('companies.detail.summary.lastPayment')}
                  </IconLabel>
                ),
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
                      label: (
                        <IconLabel icon={Wallet} tone="text-amber-500">
                          {t('companies.detail.summary.totalPaid')}
                        </IconLabel>
                      ),
                      value: formatMoney(data.totalPaid),
                    },
                  ]
                : []),
            ]}
          />
        </div>
      </DetailSection>

      <DetailSection icon={Activity} tone="info" title={t('companies.detail.summary.activity')}>
        <dl className="grid gap-3 sm:grid-cols-2">
          {activityFacts.map((fact) => (
            <div key={fact.label} className="flex min-w-0 items-center gap-3 rounded-xl bg-muted/40 p-3">
              <span className={cn('flex size-10 shrink-0 items-center justify-center rounded-xl', fact.tone)}>
                <fact.icon className="size-[1.125rem]" aria-hidden />
              </span>
              <div className="min-w-0">
                <dt className="text-xs text-muted-foreground">{fact.label}</dt>
                <dd
                  className={cn(
                    'mt-0.5 truncate text-base font-semibold tabular-nums',
                    fact.value === null && 'text-sm font-normal text-muted-foreground',
                  )}
                >
                  {fact.value ?? t('companies.overview.noActivity')}
                </dd>
              </div>
            </div>
          ))}
        </dl>
      </DetailSection>
    </DetailLayout>
  );
}
