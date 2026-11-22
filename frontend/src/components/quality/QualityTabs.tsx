import { Link } from 'react-router-dom';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  segmentTabsCountBadge,
  segmentTabsList,
  segmentTabsShell,
  segmentTabsTrigger,
} from '@/components/common';
import { useQualityComplaintCounts } from '@/modules/quality-complaints';
import { useQualityStats } from '@/modules/follow-ups';
import { useTranslation } from '@/i18n';
import { cn } from '@/lib/utils';

export type QualityTab = 'quality' | 'complaints' | 'quality-results';

const HREF: Record<QualityTab, string> = {
  quality: '/follow-ups/quality',
  complaints: '/follow-ups/complaints',
  'quality-results': '/follow-ups/quality-results',
};

/**
 * «Sifat nazorati» — bitta sahifa, uch bo'lim (2026-11-21, rahbar bilan
 * kelishilgan): qo'ng'iroq navbati, shikoyatlar (ISH), natijalar.
 */
export function QualityTabs({ value }: { value: QualityTab }) {
  const { t } = useTranslation();
  const { data: counts } = useQualityComplaintCounts();
  const { data: stats } = useQualityStats();
  const n: Partial<Record<QualityTab, number | undefined>> = {
    quality: stats?.queue ? stats.queue.overdue + stats.queue.today : undefined,
    complaints: counts?.open,
  };
  return (
    <Tabs value={value}>
      <div className={segmentTabsShell}>
        <TabsList className={segmentTabsList}>
          {(Object.keys(HREF) as QualityTab[]).map((tab) => (
            <TabsTrigger key={tab} value={tab} asChild className={segmentTabsTrigger}>
              <Link to={HREF[tab]}>
                {t(`qualityComplaints.tabs.${tab}`)}
                {tab !== 'quality-results' ? (
                  <span className={cn(segmentTabsCountBadge, 'min-w-[1.75rem]')}>
                    {n[tab] ?? ' '}
                  </span>
                ) : null}
              </Link>
            </TabsTrigger>
          ))}
        </TabsList>
      </div>
    </Tabs>
  );
}
