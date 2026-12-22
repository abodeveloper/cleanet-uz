import type { ReactNode } from 'react';
import { CheckCircle2, ListOrdered, Loader2, Package, Wind } from 'lucide-react';
import { queryKeys } from '@/api';
import { DateRangeFilter, ListToolbar, PaginatedListView } from '@/components/common';
import { SceneIllustration, washQueueScene } from '@/components/illustrations';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useListFilters } from '@/hooks/useListFilters';
import { useUrlTabs } from '@/hooks/useUrlTabs';
import { useTranslation } from '@/i18n';
import { cn } from '@/lib/utils';
import type { WorkshopLineStep } from '@/modules/item-works';
import type { QueueItem } from '@/modules/orders';
import { QueueItemCard } from '@/pages/tasks/TaskCards';
import {
  phoneFourTabs,
  taskMainTabsCountBadge,
  taskMainTabsList,
  taskMainTabsShell,
  taskMainTabsTrigger,
} from '@/pages/tasks/TaskTabStyles';
import { DryingPanel } from './DryingPanel';
import { lineParam, useDoneCount, usePackStageCount, WORK_STAGES, type Side } from './labor-query';

const TABS = {
  wash: ['queued', 'washing', 'done'],
  // Pipeline: qurimoqda → navbat → qo‘lda → bajarilgan. Ochilganda «queue»
  // (ish), «drying» birinchi tab emas (egasi, 2026-12-17).
  pack: ['drying', 'queue', 'packaging', 'done'],
} as const;

/**
 * Xodimning yuvish yoki qadoqlash navbati: Navbatda → Yuvilmoqda → Bajarilgan,
 * har buyum TO'LIQ karta (`QueueItemCard`): qabul joyi, qancha vaqtdan beri,
 * o'lcham, narx, jamoa. Ixcham qatorlar bir kun turdi va rad etildi
 * (egasi, 2026-12-15): «hech narsani ko'rib bo'lmaydi».
 * «Qurimoqda» — qadoqlash sahifasida; yuvishda emas (egasi, 2026-12-17).
 */
export function WorkerQueue({ lineId, side, step, handPath }: { lineId: string; side: Side; step: WorkshopLineStep; handPath?: string }) {
  const { t } = useTranslation();
  const keys = TABS[side];
  const wash = side === 'wash';
  // Qadoqlash: tartib pipeline, lekin birinchi ochiladigan — ish navbati.
  const [tab, setTab] = useUrlTabs<string>('tab', keys, wash ? 'queued' : 'queue');
  const doneToday = useDoneCount(lineId, side, 'today');
  const doneTotal = useDoneCount(lineId, side);
  const dryingCount = usePackStageCount(lineId, 'drying');
  const packReadyCount = usePackStageCount(lineId, 'queue');

  const stages: {
    value: string;
    icon: typeof ListOrdered;
    label: string;
    short: string;
    empty: string;
    count: number | undefined;
    illustration?: ReactNode;
  }[] = wash
    ? [
        {
          value: 'queued',
          icon: ListOrdered,
          label: t('tasks.queue.tabQueued'),
          short: t('tasks.queue.tabQueueShort'),
          empty: t('tasks.queue.emptyQueued'),
          count: step.waiting,
          illustration: <SceneIllustration scene={washQueueScene(doneToday)} />,
        },
        {
          value: 'washing',
          icon: Loader2,
          label: t('tasks.queue.tabWashing'),
          short: t('tasks.queue.tabWashing'),
          empty: t('tasks.queue.emptyWashing'),
          count: step.active,
        },
        {
          value: 'done',
          icon: CheckCircle2,
          label: t('tasks.queue.tabDone'),
          short: t('tasks.queue.tabDoneShort'),
          empty: t('tasks.queue.emptyDone'),
          count: doneTotal,
        },
      ]
    : [
        {
          value: 'drying',
          icon: Wind,
          label: t('tasks.queue.tabDrying'),
          short: t('tasks.queue.tabDryingShort'),
          empty: t('tasks.queue.emptyDrying'),
          count: dryingCount,
        },
        {
          value: 'queue',
          icon: Package,
          label: t('tasks.queue.tabPackagingQueue'),
          short: t('tasks.queue.tabQueueShort'),
          empty: t('tasks.queue.emptyPackagingQueue'),
          count: packReadyCount,
        },
        {
          value: 'packaging',
          icon: Loader2,
          label: t('tasks.queue.tabPackaging'),
          short: t('linePage.inWorkShort'),
          empty: t('tasks.queue.emptyPackaging'),
          count: step.active,
        },
        {
          value: 'done',
          icon: CheckCircle2,
          label: t('tasks.queue.tabDone'),
          short: t('tasks.queue.tabDoneShort'),
          empty: t('tasks.queue.emptyDone'),
          count: doneTotal,
        },
      ];

  return (
    <Tabs value={tab} onValueChange={setTab}>
      <div className={taskMainTabsShell}>
        <TabsList className={cn(taskMainTabsList, stages.length > 3 && phoneFourTabs.list)}>
          {stages.map(({ value, icon: Icon, label, short, count }) => (
            <TabsTrigger key={value} value={value} className={cn(taskMainTabsTrigger, stages.length > 3 ? phoneFourTabs.trigger : 'max-sm:gap-1.5 max-sm:px-2')}>
              {/* Telefonda qisqa nom, ikonkasiz: to'liq nomlar bilan uchinchi
                  tab ekrandan chiqib, ko'rinmay qolardi (foydalanuvchi ko'rsatgan). */}
              <Icon className="size-4 max-sm:hidden" />
              <span className="sm:hidden">{short}</span>
              <span className="max-sm:hidden">{label}</span>
              {typeof count === 'number' ? <span className={taskMainTabsCountBadge}>{count}</span> : null}
            </TabsTrigger>
          ))}
        </TabsList>
      </div>
      {stages.map(({ value, empty, illustration }) => (
        <TabsContent key={value} value={value} className="mt-5 space-y-4">
          {value === 'drying' ? (
            <DryingPanel lineId={lineId} onStarted={() => setTab(WORK_STAGES.pack.active)} />
          ) : (
            <StagePanel
              lineId={lineId}
              side={side}
              stage={value}
              empty={empty}
              illustration={illustration}
              handPath={handPath}
              onStarted={() => setTab(WORK_STAGES[side].active)}
            />
          )}
        </TabsContent>
      ))}
    </Tabs>
  );
}

function StagePanel({
  lineId,
  side,
  stage,
  empty,
  illustration,
  handPath,
  onStarted,
}: {
  handPath?: string;
  onStarted: () => void;
  lineId: string;
  side: Side;
  stage: string;
  empty: string;
  /** Bo'sh navbat rasmi — holatga mos bo'lsa (`scene-rules.ts`). */
  illustration?: ReactNode;
}) {
  const { t } = useTranslation();
  const filters = useListFilters({ period: '', dateFrom: '', dateTo: '' }, 300, undefined, {
    persistSearchInUrl: true,
    keyPrefix: `${stage}_`,
  });
  const { period, dateFrom, dateTo } = filters.filters;
  const active = stage === WORK_STAGES[side].active;
  const params = { ...filters.params, stage, department: side, ...lineParam(lineId) };
  const cards = (items: QueueItem[]) => (
    <div className="space-y-4">
      {items.map((item) => (
        <QueueItemCard key={item.id} item={item} laborRole={side === 'wash' ? 'washer' : 'packager'} handPath={handPath} onStarted={onStarted} />
      ))}
    </div>
  );
  return (
    <div className="space-y-4">
      <PaginatedListView<QueueItem>
        above={
          <ListToolbar
            search={filters.search}
            onSearchChange={filters.setSearch}
            searchPlaceholder={t('tasks.queue.searchPlaceholder')}
            dateFilter={
              stage !== 'done' ? undefined : (
                <DateRangeFilter
                  value={{ period, dateFrom, dateTo }}
                  onChange={filters.setFilters}
                  label={t('common.dateFilter.byDone')}
                />
              )
            }
            onClear={filters.clearAll}
            showClear={filters.hasActiveFilters}
          />
        }
        bare
        queryKey={queryKeys.orders.workQueue(params)}
        url="/orders/items/queue"
        params={params}
        emptyTitle={empty}
        emptyDescription={t(`tasks.queue.emptyHints.${stage}`)}
        emptyIllustration={illustration}
        hasActiveFilters={filters.hasActiveFilters}
        onClearFilters={filters.clearAll}
      >
        {(items) => {
          if (!active) return cards(items);
          const isMine = (i: QueueItem) => Boolean(side === 'wash' ? i.isMyWash : i.isMyPackaging);
          const mine = items.filter(isMine);
          const joinable = items.filter((i) => !isMine(i));
          return (
            <div className="space-y-6">
              {mine.length ? (
                <section className="space-y-3">
                  <StageHeading title={t('tasks.queue.sectionMyActive')} count={mine.length} />
                  {cards(mine)}
                </section>
              ) : null}
              {joinable.length ? (
                <section className="space-y-3">
                  <StageHeading title={t('tasks.queue.sectionJoinable')} count={joinable.length} />
                  <p className="text-xs text-muted-foreground">{t('tasks.queue.sectionJoinableHint')}</p>
                  {cards(joinable)}
                </section>
              ) : null}
            </div>
          );
        }}
      </PaginatedListView>
    </div>
  );
}

function StageHeading({ title, count }: { title: string; count: number }) {
  return (
    <h2 className="text-sm font-semibold text-foreground">
      {title}
      <span className="ml-2 text-muted-foreground tabular-nums">({count})</span>
    </h2>
  );
}
