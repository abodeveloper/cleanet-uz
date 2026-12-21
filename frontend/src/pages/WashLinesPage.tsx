import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronRight, MapPin, Plus, Split, TriangleAlert } from 'lucide-react';
import { EmptyState, InfoCallout, LoadingState, PageHeader, UserAvatar } from '@/components/common';
import { segmentTabsList, segmentTabsShell, segmentTabsTrigger } from '@/components/common/segment-tabs';
import { ServiceArt } from '@/components/illustrations/ServiceArt';
import { JOB_CHIP, JOB_ICON } from '@/components/services/job-tone';
import { WorkshopJobsTable } from '@/components/services/WorkshopJobsTable';
import { WashLineDialog } from '@/components/services/WashLineDialog';
import { WashLineWorkerDialog } from '@/components/services/WashLineWorkerDialog';
import { Button } from '@/components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useUrlTabs } from '@/hooks/useUrlTabs';
import { useTranslation } from '@/i18n';
import { cn } from '@/lib/utils';
import {
  LOOSE_LINE,
  isSeparateLine,
  lineTeam,
  lineWorkers,
  missingWashLineJobs,
  policyConflicts,
  useWashLines,
  type WashLinesOverview,
} from '@/modules/services';

const AVATARS = 4;

/**
 * Bo‘lim kartasi (maket «Tsex sozlamalari», egasi 2026-12-21: «chiroyliroq»):
 * buyum rasmi, buyum turlari, kim ishlaydi va har ishga necha kishi.
 * Ogohlantirish kartaning o‘zida — ro‘yxatdagi qatorda faqat belgi bor edi.
 */
function LineCard({ data, lineId, title }: { data: WashLinesOverview; lineId: string | null; title: string }) {
  const { t } = useTranslation();
  const kinds = data.categories.filter((c) => c.lineId === lineId);
  const workers = lineWorkers(data, lineId);
  const team = lineTeam(data, lineId).filter((r) => r.people.length);
  const missing = lineId ? missingWashLineJobs(data, lineId) : [];
  const conflicts = lineId ? policyConflicts(data, lineId) : [];
  const loose = lineId === null && data.lines.length > 0;
  const policy = lineId
    ? t(isSeparateLine(data, lineId) ? 'washLines.cardSeparate' : 'washLines.cardAnyone')
    : null;
  return (
    <Link
      to={`/workshop/lines/${lineId ?? LOOSE_LINE}`}
      data-line={lineId ? title : ''}
      className={cn(
        'flex flex-col gap-4 rounded-xl border bg-card p-5 shadow-xs transition-colors hover:border-foreground/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40',
        loose && 'border-dashed',
      )}
    >
      <span className="flex items-start gap-3.5">
        <span className="flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-muted">
          {kinds[0] ? <ServiceArt flat name={kinds[0].name} kind={kinds[0].kind} size={40} /> : <Split className="size-5 text-muted-foreground" />}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-base font-bold leading-snug">{title}</span>
          <span className="mt-0.5 block text-sm text-muted-foreground">
            {loose
              ? t('washLines.looseHint')
              : [t('washLines.itemsCount', { count: kinds.length }), t('washLines.people', { count: workers.length }), policy]
                  .filter(Boolean)
                  .join(' · ')}
          </span>
        </span>
        <ChevronRight className="mt-1 size-5 shrink-0 text-muted-foreground" aria-hidden />
      </span>
      {kinds.length ? (
        <span className="flex flex-wrap gap-1.5">
          {kinds.map((c) => (
            <span key={c.key} className="inline-flex items-center gap-1.5 rounded-lg bg-muted/60 py-1 pl-1 pr-2.5 text-sm">
              <ServiceArt flat name={c.name} kind={c.kind} size={22} />
              {c.name}
            </span>
          ))}
        </span>
      ) : (
        <span className="text-sm text-muted-foreground">{t('washLines.noCategories')}</span>
      )}
      {workers.length ? (
        <span className="flex flex-wrap items-center gap-x-4 gap-y-3 border-t border-border/70 pt-4">
          <span className="flex pl-2">
            {workers.slice(0, AVATARS).map((w) => (
              <UserAvatar key={w.id} fullName={w.fullName} className="-ml-2 size-8 ring-2 ring-card" />
            ))}
            {workers.length > AVATARS ? (
              <span className="-ml-2 flex size-8 items-center justify-center rounded-full bg-muted text-xs font-semibold ring-2 ring-card">
                +{workers.length - AVATARS}
              </span>
            ) : null}
          </span>
          <span className="flex flex-wrap gap-1.5">
            {team.map((r) => {
              const tone = r.kind === 'job' ? r.job : 'work';
              const Icon = JOB_ICON[tone];
              return (
                <span
                  key={r.kind === 'job' ? r.job : r.work.key}
                  className={cn('inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold', JOB_CHIP[tone])}
                >
                  <Icon className="size-3.5" aria-hidden />
                  {r.kind === 'job' ? t(`washLines.jobCount.${r.job}`, { count: r.people.length }) : `${r.work.name} ${r.people.length}`}
                </span>
              );
            })}
          </span>
        </span>
      ) : null}
      {missing.length || conflicts.length ? (
        <span className="flex items-start gap-2 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800 dark:bg-amber-500/10 dark:text-amber-300">
          <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
          {missing.length
            ? t(`washLines.missing.${missing[0]}`)
            : t('washLines.cardConflict', { names: conflicts.map((w) => w.fullName).join(', ') })}
        </span>
      ) : null}
    </Link>
  );
}

/**
 * «Tsex sozlamalari»: «Bo‘limlar» — kartalar, «Xodimlar» — butun tsex
 * jadvali (ko‘rish; ish bo‘lim sahifasida o‘zgartiriladi — bitta joy).
 * Korxona darajasidagi «Vazifalar taqsimoti» olib tashlandi (egasi,
 * 2026-12-21): savol endi faqat bo‘limda.
 */
export function WashLinesPage() {
  const { t } = useTranslation();
  const { data, isError, refetch } = useWashLines();
  const [adding, setAdding] = useState(false);
  const [workerId, setWorkerId] = useState<string | null>(null);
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
      {/*
        «Joylar» hozircha Sozlamalarda qoladi: ombor u yerdagi umumiy forma
        bilan saqlanadi, ko‘chirish — alohida qadam (maketdagi zaxira yo‘l).
      */}
      <PageHeader
        title={t('washLines.title')}
        description={t('washLines.description')}
        icon={Split}
        primary={{ label: t('washLines.placesLink'), icon: MapPin, to: '/settings?tab=rules-places', outline: true }}
      />
      {isError && !data ? (
        <EmptyState title={t('washLines.loadError')} action={<Button onClick={() => void refetch()}>{t('readiness.retry')}</Button>} />
      ) : !data ? (
        <LoadingState />
      ) : (
        <Tabs value={tab} onValueChange={(v) => setTab(v as typeof tab)} className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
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
            {tab === 'lines' && data.lines.length ? add : null}
          </div>
          <TabsContent value="people" className="mt-0 space-y-5">
            {data.workers
              .filter((w) => !w.wash.length && !w.pack.length && !w.works.length)
              .map((w) => (
                <InfoCallout key={w.id} tone="warning">
                  <span className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
                    <span>{t('washLines.noLine', { name: w.fullName })}</span>
                    <Button type="button" variant="outline" size="sm" onClick={() => setWorkerId(w.id)}>
                      {t('washLines.addToLine')}
                    </Button>
                  </span>
                </InfoCallout>
              ))}
            <WorkshopJobsTable data={data} />
          </TabsContent>
          <TabsContent value="lines" className="mt-0 space-y-5">
            {data.lines.length ? null : <EmptyState title={t('washLines.empty')} description={t('washLines.emptyHint')} action={add} />}
            {data.lines.length || loose ? (
              <div className="grid gap-4 lg:grid-cols-2">
                {data.lines.map((line) => (
                  <LineCard key={line.id} data={data} lineId={line.id} title={line.name} />
                ))}
                {loose ? <LineCard data={data} lineId={null} title={t(data.lines.length ? 'washLines.loose' : 'washLines.single')} /> : null}
              </div>
            ) : null}
          </TabsContent>
        </Tabs>
      )}
      {data && workerId ? (
        <WashLineWorkerDialog data={data} worker={data.workers.find((w) => w.id === workerId)!} onClose={() => setWorkerId(null)} />
      ) : null}
      {data && adding ? <WashLineDialog data={data} line={null} onClose={() => setAdding(false)} onDelete={() => setAdding(false)} /> : null}
    </div>
  );
}
