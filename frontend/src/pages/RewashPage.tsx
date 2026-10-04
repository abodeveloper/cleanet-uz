import { useState } from 'react';
import { BarChart3, RefreshCw, ShieldCheck } from 'lucide-react';
import {
  PageHeader,
  segmentTabsList,
  segmentTabsShell,
  segmentTabsTrigger,
} from '@/components/common';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { RewashRuleDialog } from '@/components/payroll/RewashRuleDialog';
import { useUrlTabs } from '@/hooks/useUrlTabs';
import { useTranslation } from '@/i18n';
import { canManageRewashRule } from '@/lib/role-access';
import { useAuthStore } from '@/stores/auth-store';
import { RewashResultsTab } from './rewash/RewashResultsTab';
import { RewashRuleTab } from './rewash/RewashRuleTab';

const TABS = ['results', 'rule'] as const;
type Tab = (typeof TABS)[number];

/**
 * «Qayta yuvish» (`/rewash`) — Moliya guruhida, «Rag'bat» yonida.
 * Rag'batning teskari tomoni: u yaxshi ish uchun qo'shadi, bu xato uchun
 * ayiradi. Ikkalasi ham SOZLAMA emas, boshqaruv ishi.
 *
 * Ikki bo'lim, aralashmaydi: «Natijalar» — har kuni qaraladigan oy
 * kesimi; «Qoida» — kamdan-kam o'zgaradigan shart, uning tarixi va
 * kutilayotgan o'zgarishi. Ilgari qoida natija ustida chiplar qatori
 * bo'lib turardi va «qachondan, kim o'zgartirdi» degan savolga javob
 * yo'q edi.
 */
export function RewashPage() {
  const { t } = useTranslation();
  const role = useAuthStore((s) => s.user?.role);
  const canEdit = canManageRewashRule(role);
  const [tab, setTab] = useUrlTabs<Tab>('tab', TABS, 'results');
  const [editing, setEditing] = useState(false);

  return (
    <div className="space-y-4">
      <PageHeader
        title={t('rewashPage.title')}
        description={t('rewashPage.subtitle')}
        icon={RefreshCw}
      />

      <Tabs value={tab} onValueChange={(v) => setTab(v as Tab)}>
        <div className={segmentTabsShell}>
          <TabsList className={segmentTabsList}>
            <TabsTrigger value="results" className={segmentTabsTrigger}>
              <BarChart3 className="size-4 shrink-0 opacity-70" />
              {t('rewashPage.tabs.results')}
            </TabsTrigger>
            <TabsTrigger value="rule" className={segmentTabsTrigger}>
              <ShieldCheck className="size-4 shrink-0 opacity-70" />
              {t('rewashPage.tabs.rule')}
            </TabsTrigger>
          </TabsList>
        </div>
      </Tabs>

      {tab === 'results' ? (
        <RewashResultsTab onOpenRule={() => setTab('rule')} />
      ) : (
        <RewashRuleTab canEdit={canEdit} onEdit={() => setEditing(true)} />
      )}

      {canEdit ? <RewashRuleDialog open={editing} onOpenChange={setEditing} /> : null}
    </div>
  );
}
