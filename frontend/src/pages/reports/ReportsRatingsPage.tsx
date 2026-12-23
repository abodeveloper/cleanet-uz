import { Star } from 'lucide-react';
import { PageHeader } from '@/components/common';
import { QualityResultsPanel } from '@/components/quality/QualityResultsPanel';
import { useTranslation } from '@/i18n';

/**
 * «Hisobotlar → Baholar bo'yicha» (rahbar, 2026-12-23) — mijoz bahosi va
 * shikoyatlar hisobotining YAGONA uyi, rahbar va menejerga. Ilgari «Sifat
 * nazorati» ichida tab edi: operator ham kimning ishiga shikoyat tushganini
 * ko'rardi.
 */
export function ReportsRatingsPage() {
  const { t } = useTranslation();
  return (
    <div className="space-y-4">
      <PageHeader
        title={t('nav.reportsRatings')}
        description={t('qualityComplaints.results.pageDescription')}
        icon={Star}
      />
      <QualityResultsPanel />
    </div>
  );
}
