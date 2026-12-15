import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronRight, Plus, Split, TriangleAlert } from 'lucide-react';
import { EmptyState, LoadingState, PageHeader } from '@/components/common';
import { segmentTabsList, segmentTabsShell, segmentTabsTrigger } from '@/components/common/segment-tabs';
import { WorkshopJobsTable } from '@/components/services/WorkshopJobsTable';
import { WashLineDialog } from '@/components/services/WashLineDialog';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useUrlTabs } from '@/hooks/useUrlTabs';
import { useTranslation } from '@/i18n';
import { LOOSE_LINE, lineWorkers, missingWashLineJobs, useWashLines, type WashLinesOverview } from '@/modules/services';

function LineRow({ data, lineId, title }: { data: WashLinesOverview; lineId: string | null; title: string }) {
  const { t } = useTranslation();
  const kinds = data.categories.filter((c) => c.lineId === lineId).map((c) => c.name);
  const missing = lineId ? missingWashLineJobs(data, lineId) : [];
  return (
    <li>
      <Link
        to={`/workshop/lines/${lineId ?? LOOSE_LINE}`}
        data-line={lineId ? title : ''}
        className="flex items-center gap-4 px-4 py-3.5 transition-colors hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring/40"
      >
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-medium">{title}</span>
          <span className="block truncate text-sm text-muted-foreground">
            {[kinds.join(', ') || t('washLines.noCategories'), t('washLines.people', { count: lineWorkers(data, lineId).length })].join(' · ')}
          </span>
        </span>
        {missing.length ? (
          <span className="flex shrink-0 items-center gap-1.5 text-sm text-amber-700 dark:text-amber-300">
            <TriangleAlert className="size-4" aria-hidden />
            <span className="max-sm:sr-only">{t('washLines.needsStaff')}</span>
          </span>
        ) : null}
        <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
      </Link>
    </li>
  );
}

/**
 * Yuvish bo'limlari ro'yxati: har bo'lim bitta qator, bosilsa o'z sahifasi
 * (`WashLinePage`) — buyum turlari o'z yo'li bilan, joylar, xodimlar.
 * Rad etilgan (egasi, 2026-12-10): hamma narsa shu sahifada kartalar bilan —
 * buyum darajasidagi ma'lumot kartaga sig'masdi, sahifa chalkash bo'lardi.
 */
export function WashLinesPage() {
  const { t } = useTranslation();
  const { data, isError, refetch } = useWashLines();
  const [adding, setAdding] = useState(false);
  const [tab, setTab] = useUrlTabs<'lines' | 'people'>('tab', ['lines', 'people'], 'lines');
  const loose = data?.categories.some((c) => !c.lineId) ?? false;
  const add = (
    <Button onClick={() => setAdding(true)}>
      <Plus size={16} />
      {t('washLines.add')}
    </Button>
  );

  return (
    <div className="space-y-6">
      <PageHeader title={t('washLines.title')} description={t('washLines.description')} icon={Split} action={data?.lines.length && tab === 'lines' ? add : undefined} />
      {isError && !data ? (
        <EmptyState title={t('washLines.loadError')} action={<Button onClick={() => void refetch()}>{t('readiness.retry')}</Button>} />
      ) : !data ? (
        <LoadingState />
      ) : (
        <Tabs value={tab} onValueChange={(v) => setTab(v as typeof tab)} className="space-y-5">
          <div className={segmentTabsShell}>
            <TabsList className={segmentTabsList}>
              <TabsTrigger value="lines" className={segmentTabsTrigger}>
                {t('washLines.open')}
              </TabsTrigger>
              <TabsTrigger value="people" className={segmentTabsTrigger}>
                {t('washLines.whoCan')}
              </TabsTrigger>
            </TabsList>
          </div>
          <TabsContent value="people" className="mt-0">
            <WorkshopJobsTable data={data} />
          </TabsContent>
          <TabsContent value="lines" className="mt-0 space-y-5">
          {data.lines.length ? null : <EmptyState title={t('washLines.empty')} description={t('washLines.emptyHint')} action={add} />}
          {data.lines.length || loose ? (
            <Card className="overflow-hidden">
              <ul className="divide-y divide-border/70">
                {data.lines.map((line) => (
                  <LineRow key={line.id} data={data} lineId={line.id} title={line.name} />
                ))}
                {loose ? <LineRow data={data} lineId={null} title={t(data.lines.length ? 'washLines.loose' : 'washLines.single')} /> : null}
              </ul>
            </Card>
          ) : null}
          </TabsContent>
        </Tabs>
      )}
      {data && adding ? <WashLineDialog data={data} line={null} onClose={() => setAdding(false)} onDelete={() => setAdding(false)} /> : null}
    </div>
  );
}
