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

export type QualityTab = 'quality' | 'complaints' | 'quality-history';

const HREF: Record<QualityTab, string> = {
  quality: '/follow-ups/quality',
  complaints: '/follow-ups/complaints',
  'quality-history': '/follow-ups/quality-history',
};

/**
 * «Baho va shikoyatlar» — faqat ISH: baho so'rash qo'ng'iroqlari, shikoyatlar
 * va qilingan qo'ng'iroqlar tarixi. Davr hisoboti bu yerda emas (rahbar,
 * 2026-12-23): u «Hisobotlar → Baholar bo'yicha» da, rahbar va menejerga.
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
            <TabsTrigger key={tab} value={tab} asChild className={cn(segmentTabsTrigger, 'max-sm:px-2')}>
              <Link to={HREF[tab]}>
                {t(`qualityComplaints.tabs.${tab}`)}
                {tab !== 'quality-history' ? (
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
