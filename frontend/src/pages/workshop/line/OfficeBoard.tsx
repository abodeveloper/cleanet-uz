import { useState } from 'react';
import { queryKeys } from '@/api';
import {
  EmptyState,
  ListToolbar,
  LoadingState,
  PaginatedListView,
  segmentTabsCountBadge,
  segmentTabsList,
  segmentTabsShell,
  segmentTabsTrigger,
} from '@/components/common';
import { useLabelGate } from '@/components/item-labels/useLabelGate';
import { WasherManagerDialog } from '@/components/orders/WasherManagerDialog';
import { Button } from '@/components/ui/button';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useListFilters } from '@/hooks/useListFilters';
import { useUrlTabs } from '@/hooks/useUrlTabs';
import { useTranslation } from '@/i18n';
import { cn } from '@/lib/utils';
import type { WorkshopLineStep } from '@/modules/item-works';
import type { WorkshopItemCard, WorkshopWorker } from '@/modules/operations';
import { useOrderFormData, type QueueItem } from '@/modules/orders';
import { AssignWorkerDialog } from './AssignWorkerDialog';
import { DoneStep } from './DoneStep';
import { DryingOfficeBoard } from './DryingPanel';
import { ItemChip } from './ItemChip';
import { lineParam, useDoneCount, usePackStageCount, WORK_STAGES, type Side } from './labor-query';
import { UNHELD, unheldWorker, useLineTeam } from './use-line-team';

const WASH_TABS = ['team', 'queue', 'done'] as const;
/** Ofis: jamoa (hozir) birinchi; keyin pipeline — qurimoqda → navbat → bajarilgan. */
const PACK_TABS = ['team', 'drying', 'queue', 'done'] as const;
const GRID = 'grid items-start gap-4 sm:grid-cols-2 xl:grid-cols-3';

/**
 * Ofisning yuvish yoki qadoqlash sahifasi: har xodim qo'lidagi buyumlari bilan,
 * navbat va bajarilgan ish. Jamoa doskasi bir kun olib tashlangan edi —
 * egasi qaytartirdi (2026-12-15): kim nimani yuvayotgani ko'rinmay qolgan.
 * «Qurimoqda» — qadoqlashda (yuvishda emas); bo‘lim emas (egasi, 2026-12-17).
 */
export function OfficeBoard({ lineId, side, step }: { lineId: string; side: Side; step: WorkshopLineStep }) {
  const { t } = useTranslation();
  const tabsAllowed = side === 'wash' ? WASH_TABS : PACK_TABS;
  const [tab, setTab] = useUrlTabs('tab', tabsAllowed, 'team');
  const done = useDoneCount(lineId, side);
  const dryingCount = usePackStageCount(lineId, 'drying');
  const packReadyCount = usePackStageCount(lineId, 'queue');
  const [assignItem, setAssignItem] = useState<WorkshopItemCard | null>(null);
  const [manageItem, setManageItem] = useState<WorkshopItemCard | null>(null);
  const labelGate = useLabelGate();
  const onAssign = (item: WorkshopItemCard) =>
    void labelGate.guard(
      { orderId: item.orderId, itemId: item.itemId, step: side === 'wash' ? 'wash_start' : 'pack_start' },
      () => setAssignItem(item),
    );
  const tabs =
    side === 'pack'
      ? [
          { key: 'team' as const, label: t('linePage.packing'), count: step.active },
          { key: 'drying' as const, label: t('linePage.status.drying'), count: dryingCount },
          { key: 'queue' as const, label: t('linePage.queue'), count: packReadyCount },
          { key: 'done' as const, label: t('linePage.done'), count: done },
        ]
      : [
          { key: 'team' as const, label: t('linePage.washing'), count: step.active },
          { key: 'queue' as const, label: t('linePage.queue'), count: step.waiting },
          { key: 'done' as const, label: t('linePage.done'), count: done },
        ];
  return (
    <div className="space-y-5">
      <Tabs value={tab} onValueChange={(v) => setTab(v as (typeof tabsAllowed)[number])}>
        <div className={segmentTabsShell}>
          <TabsList className={segmentTabsList}>
            {tabs.map(({ key, label, count }) => (
              <TabsTrigger key={key} value={key} className={cn(segmentTabsTrigger, 'max-sm:px-2')}>
                {label}
                {typeof count === 'number' ? <span className={segmentTabsCountBadge}>{count}</span> : null}
              </TabsTrigger>
            ))}
          </TabsList>
        </div>
      </Tabs>
      {tab === 'team' ? (
        <TeamBoard lineId={lineId} side={side} onAssign={onAssign} onManage={setManageItem} />
      ) : tab === 'queue' ? (
        <QueueBoard lineId={lineId} side={side} onAssign={onAssign} onManage={setManageItem} />
      ) : tab === 'drying' ? (
        <DryingOfficeBoard lineId={lineId} onAssign={onAssign} onManage={setManageItem} />
      ) : (
        <DoneStep lineId={lineId} side={side} />
      )}
      {labelGate.gate}
      {assignItem ? (
        <AssignWorkerDialog item={assignItem} side={side} lineId={lineId} onClose={() => setAssignItem(null)} />
      ) : null}
      <TeamDialog item={manageItem} side={side} onClose={() => setManageItem(null)} />
    </div>
  );
}

type Actions = { onAssign: (item: WorkshopItemCard) => void; onManage: (item: WorkshopItemCard) => void };

function TeamBoard({ lineId, side, ...actions }: { lineId: string; side: Side } & Actions) {
  const { t } = useTranslation();
  const { data, isError, refetch, busyElsewhere } = useLineTeam(lineId);
  if (isError && !data) {
    return (
      <EmptyState title={t('itemWorks.loadError')} action={<Button onClick={() => void refetch()}>{t('readiness.retry')}</Button>} />
    );
  }
  if (!data) return <LoadingState />;
  const unheld = data.unheld[side];
  const workers = [
    ...(unheld.length ? [unheldWorker(unheld, t('linePage.unheld'))] : []),
    ...(side === 'wash' ? data.washers : data.packagers),
  ];
  if (!workers.length) return <EmptyState title={t('operations.workshop.noWorkers')} />;
  return (
    <div className={GRID}>
      {workers.map((w) => (
        <WorkerCard key={w.workerId} worker={w} elsewhere={busyElsewhere.get(w.workerId) ?? 0} {...actions} />
      ))}
    </div>
  );
}

function WorkerCard({ worker, elsewhere, onAssign, onManage }: { worker: WorkshopWorker; elsewhere: number } & Actions) {
  const { t } = useTranslation();
  // Bloklangan va «xodimi yo'q» — ishlayapti emas: yashil belgi aldardi.
  const unheld = worker.workerId === UNHELD;
  const working = worker.status !== 'idle';
  const busy = working && !unheld && !worker.inactive;
  const initials = (unheld ? '?' : worker.workerName)
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p.charAt(0).toUpperCase())
    .join('');
  return (
    <article
      className={cn(
        'flex flex-col overflow-hidden rounded-2xl border bg-card shadow-sm',
        busy ? 'border-emerald-200/70 dark:border-emerald-900/40' : 'border-border/70',
      )}
    >
      <div className="flex items-start gap-3 border-b border-border/60 px-4 py-3.5">
        <div
          className={cn(
            'flex size-10 shrink-0 items-center justify-center rounded-full text-sm font-semibold',
            busy
              ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-400/15 dark:text-emerald-200'
              : 'bg-muted text-muted-foreground',
          )}
          aria-hidden
        >
          {initials}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <h3 className="truncate text-sm font-semibold leading-tight">{worker.workerName}</h3>
              <p className="mt-0.5 text-xs text-muted-foreground">{worker.phone}</p>
            </div>
            {unheld ? null : <span
              className={cn(
                'inline-flex shrink-0 items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-medium',
                busy
                  ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-400/15 dark:text-emerald-200'
                  : 'bg-muted text-muted-foreground',
              )}
            >
              <span className={cn('size-1.5 rounded-full', busy ? 'bg-emerald-500' : 'bg-muted-foreground/50')} />
              {t(
                worker.inactive
                  ? `linePage.inactive.${worker.inactive}`
                  : busy
                    ? 'operations.status.working'
                    : elsewhere
                      ? 'linePage.elsewhere'
                      : 'operations.status.idle',
              )}
            </span>}
          </div>
          {working ? (
            <p className="mt-1.5 text-xs text-muted-foreground">
              {t('operations.workshop.activeItems', { count: worker.activeCount })}
            </p>
          ) : null}
        </div>
      </div>
      <div className="flex-1 space-y-2 bg-muted/30 px-3 py-3">
        {worker.items.length ? (
          worker.items.map((item) => <ItemChip key={item.itemId} item={item} onAssign={onAssign} onManage={onManage} />)
        ) : (
          <p className="px-1 py-3 text-center text-sm text-muted-foreground">{t('operations.workshop.noActiveItems')}</p>
        )}
      </div>
    </article>
  );
}

/** Navbat qatori doskadagi kartaning o'zida chizilsin. */
function queueCard(item: QueueItem): WorkshopItemCard {
  return {
    itemId: item.id,
    shortId: item.shortId,
    orderId: item.orderId,
    orderNumber: item.orderNumber,
    serviceName: item.serviceName,
    customerName: item.customerFullName,
    itemStatus: item.itemStatus,
    isRewash: Boolean(item.isRewash),
    orderType: item.orderType ?? 'standard',
    isUrgent: Boolean(item.orderIsUrgent),
    urgentReason: item.orderUrgentReason,
    promisedAt: item.orderPromisedAt,
    updatedAt: item.stageStartedAt ?? '',
    durationMinutes: item.stageElapsedMinutes ?? 0,
    isStuck: Boolean(item.isStuck),
    intakeLocation: item.intakeLocation ?? null,
    dryingLocation: item.dryingLocation ?? null,
    rackNumber: item.rackNumber ?? null,
    intakeAreaName: item.intakeAreaName,
    dryingAreaName: item.dryingAreaName,
    rackAreaName: item.rackAreaName,
    area: item.area,
    quantity: item.quantity,
    unitType: item.unitType as WorkshopItemCard['unitType'],
    washedAt: item.washedAt,
    dryReadyAt: item.dryReadyAt,
  };
}

function QueueBoard({ lineId, side, ...actions }: { lineId: string; side: Side } & Actions) {
  const { t } = useTranslation();
  const filters = useListFilters({}, 300, undefined, { persistSearchInUrl: true, keyPrefix: 'queue_' });
  const params = { ...filters.params, department: side, stage: WORK_STAGES[side].waiting, ...lineParam(lineId) };
  return (
    <div className="space-y-4">
      <ListToolbar
        search={filters.search}
        onSearchChange={filters.setSearch}
        searchPlaceholder={t('tasks.queue.searchPlaceholder')}
        onClear={filters.clearAll}
        showClear={filters.hasActiveFilters}
      />
      <PaginatedListView<QueueItem>
        bare
        queryKey={queryKeys.orders.workQueue(params)}
        url="/orders/items/queue"
        params={params}
        emptyTitle={t(side === 'wash' ? 'tasks.queue.emptyQueued' : 'tasks.queue.emptyPackagingQueue')}
        hasActiveFilters={filters.hasActiveFilters}
        onClearFilters={filters.clearAll}
      >
        {(rows) => (
          <div className={GRID}>
            {rows.map((item) => (
              <ItemChip key={item.id} item={queueCard(item)} {...actions} />
            ))}
          </div>
        )}
      </PaginatedListView>
    </div>
  );
}

function TeamDialog({ item, side, onClose }: { item: WorkshopItemCard | null; side: Side; onClose: () => void }) {
  const { data: formData } = useOrderFormData();
  const options = (side === 'wash' ? formData?.washers : formData?.packagers) ?? [];
  return (
    <WasherManagerDialog
      open={Boolean(item)}
      onOpenChange={(open) => !open && onClose()}
      itemId={item?.itemId ?? ''}
      shortId={item?.shortId ?? ''}
      kind={side === 'wash' ? 'washer' : 'packager'}
      washers={(item?.workerIds ?? []).map((id) => ({
        workerId: id,
        isLead: id === item?.leadWorkerId,
        approved: true,
        share: item?.workerShares?.find((s) => s.workerId === id)?.share ?? null,
        worker: { fullName: options.find((o) => o.id === id)?.fullName ?? '—' },
      }))}
      washerOptions={options}
    />
  );
}
