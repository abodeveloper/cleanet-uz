import { Navigate, useLocation } from 'react-router-dom';
import { Banknote, CalendarClock, Layers, ReceiptText } from 'lucide-react';
import {
  PageHeader,
  segmentTabsList,
  segmentTabsShell,
  segmentTabsTrigger,
} from '@/components/common';
import { PlatformPlansTab } from '@/components/platform/PlatformPlansTab';
import { PlatformSubscriptionRulesTab } from '@/components/platform/PlatformSubscriptionRulesTab';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useUrlTabs } from '@/hooks/useUrlTabs';
import { useTranslation } from '@/i18n';
import { PlatformPaymentsTab } from './PlatformPaymentsTab';

const BILLING_TABS = ['payments', 'plans', 'rules'] as const;
type BillingTab = (typeof BILLING_TABS)[number];

const TAB_ICONS = { payments: Banknote, plans: Layers, rules: CalendarClock } as const;

/**
 * «Tariflar va obuna» (2026-12-05, egasi). Obuna bitta mavzu: kim qaysi
 * tarifda, qancha to'ladi, sinov va muhlat qoidalari. Ilgari uch joyda edi:
 * «Obuna to'lovlari» menyusi, «Sozlamalar → Tariflar» va «Sozlamalar → Obuna
 * qoidalari». Rad etilgan: tariflarni «Sozlamalar»da qoldirish — u yerda
 * texnik kalitlar (Click, SMS, Telegram) turadi, tarif esa pul qarori.
 * Birinchi tab — to'lovlar: eng ko'p kiriladigani shu.
 */
export function PlatformBillingPage() {
  const { t } = useTranslation();
  const [tab, setTab] = useUrlTabs<BillingTab>('tab', BILLING_TABS, 'payments');
  const { search } = useLocation();
  // SMS to'ldirishlari «SMS xizmati» ga ko'chdi (2026-12-07) — eski havola
  // (`?kind=sms&status=…`) filtrlari bilan o'sha yerga.
  const params = new URLSearchParams(search);
  if (params.get('kind') === 'sms') {
    params.delete('kind');
    params.set('tab', 'topups');
    return <Navigate to={`/platform/sms?${params.toString()}`} replace />;
  }

  return (
    <div className="space-y-4">
      <PageHeader
        title={t('platformBilling.title')}
        description={t('platformBilling.description')}
        icon={ReceiptText}
      />

      <Tabs value={tab} onValueChange={(v) => setTab(v as BillingTab)}>
        <div className={segmentTabsShell}>
          <TabsList className={segmentTabsList}>
            {BILLING_TABS.map((value) => {
              const Icon = TAB_ICONS[value];
              return (
                <TabsTrigger key={value} value={value} className={segmentTabsTrigger}>
                  <Icon className="size-4 shrink-0 opacity-70" />
                  {t(`platformBilling.tabs.${value}`)}
                </TabsTrigger>
              );
            })}
          </TabsList>
        </div>
      </Tabs>

      {tab === 'payments' ? (
        <PlatformPaymentsTab kind="subscription" />
      ) : tab === 'plans' ? (
        <PlatformPlansTab />
      ) : (
        <PlatformSubscriptionRulesTab variant="subscription" />
      )}
    </div>
  );
}
