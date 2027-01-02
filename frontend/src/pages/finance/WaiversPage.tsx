import { HandHeart } from 'lucide-react';
import { StaffGuideButton } from '@/components/guide/StaffGuideButton';
import { PageHeader } from '@/components/common';
import { useUrlTabs } from '@/hooks/useUrlTabs';
import { useTranslation } from '@/i18n';
import { StatusGlossaryDialog } from '@/components/orders/StatusGlossaryDialog';
import {
  WAIVERS_PAGE_TABS,
  WaiversPageBody,
  type WaiversPageTab,
} from '@/pages/finance/WaiversPageBody';

/** Kechishlar — tasdiq navbati, xodim qarzi, kechilgan summalar va so‘rovlar tarixi. */
export function WaiversPage() {
  const { t } = useTranslation();
  const [tab, setTab] = useUrlTabs(
    'view',
    WAIVERS_PAGE_TABS,
    'queue',
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title={t('finance.waivers.title')}
        description={t('finance.waivers.description')}
        icon={HandHeart}
        help={(compact) => (
          <StaffGuideButton
            now={{ cashier: 'waive' }}
            money
            compact={compact}
            glossary="waiver"
            fallback={<StatusGlossaryDialog compact={compact} variant="waiver" />}
          />
        )}
      />

      <WaiversPageBody
        tab={tab}
        onTabChange={(next) => setTab(next as WaiversPageTab)}
      />
    </div>
  );
}
