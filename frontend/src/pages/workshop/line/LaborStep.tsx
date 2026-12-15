import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Check, Play, Search, Undo2 } from 'lucide-react';
import { queryKeys } from '@/api';
import { ConfirmDialog, EmptyState, LoadingState, PaginatedListView } from '@/components/common';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useListFilters } from '@/hooks/useListFilters';
import { useTranslation } from '@/i18n';
import {
  useCancelPackagingJoin,
  useCancelWashJoin,
  useUndoPackagingStart,
  useUndoWashStart,
  type QueueItem,
} from '@/modules/orders';
import { ordersApi } from '@/modules/orders/api/orders.api';
import { laborFacts } from './labor-facts';
import { LaborItemDialog } from './LaborItemDialog';
import { LineList, LineRow, LineSection, NowCard } from './LineRows';

type Side = 'wash' | 'pack';

const STAGES = {
  wash: { waiting: 'queued', active: 'washing' },
  pack: { waiting: 'queue', active: 'packaging' },
} as const;

/** Yuvish yoki qadoqlash bosqichi: qo'ldagi ish, boshqalarniki, navbat. */
export function LaborStep({ lineId, side, waiting }: { lineId: string; side: Side; waiting: number }) {
  const { t } = useTranslation();
  const line = lineId === 'all' ? {} : { washLine: lineId };
  const activeParams = { department: side, stage: STAGES[side].active, limit: 100, ...line };
  const active = useQuery({
    queryKey: queryKeys.orders.workQueue(activeParams),
    queryFn: () => ordersApi.getWorkQueue(activeParams),
  });
  const filters = useListFilters({}, 300, undefined, { persistSearchInUrl: true, keyPrefix: 'line_' });
  const waitingParams = { ...filters.params, department: side, stage: STAGES[side].waiting, ...line };

  const items = active.data?.data ?? [];
  const isMine = (i: QueueItem) => Boolean(side === 'wash' ? i.isMyWash : i.isMyPackaging);
  const mine = items.filter(isMine);
  const others = items.filter((i) => !isMine(i));

  // Qo'lda ish turganda pastdagi «buyum yo'q» rasmi faqat joy olardi.
  const queueEmpty = items.length > 0 && waiting === 0 && !filters.hasActiveFilters;

  if (active.isError && !active.data) {
    return (
      <EmptyState
        title={t('itemWorks.loadError')}
        action={<Button onClick={() => void active.refetch()}>{t('readiness.retry')}</Button>}
      />
    );
  }
  if (!active.data) return <LoadingState />;

  return (
    <div className="space-y-6">
      {mine.length ? (
        <div className="space-y-3">
          {mine.map((item) => (
            <MineCard key={item.id} item={item} side={side} />
          ))}
        </div>
      ) : null}

      {others.length ? (
        <LineSection title={t('linePage.others')}>
          <LineList>
            {others.map((item) => (
              <OtherRow key={item.id} item={item} side={side} />
            ))}
          </LineList>
        </LineSection>
      ) : null}

      {queueEmpty ? null : (
      <LineSection
        title={t('linePage.queue')}
        action={
          <div className="relative w-full sm:w-72">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
            <Input
              value={filters.search}
              onChange={(e) => filters.setSearch(e.target.value)}
              placeholder={t('tasks.queue.searchPlaceholder')}
              aria-label={t('tasks.queue.searchPlaceholder')}
              className="bg-card pl-9"
            />
          </div>
        }
      >
        <PaginatedListView<QueueItem>
          bare
          queryKey={queryKeys.orders.workQueue(waitingParams)}
          url="/orders/items/queue"
          params={waitingParams}
          emptyTitle={t(side === 'wash' ? 'tasks.queue.emptyQueued' : 'tasks.queue.emptyPackagingQueue')}
          hasActiveFilters={filters.hasActiveFilters}
          onClearFilters={filters.clearAll}
        >
          {(rows) => (
            <LineList>
              {rows.map((item) => (
                <WaitingRow key={item.id} item={item} side={side} />
              ))}
            </LineList>
          )}
        </PaginatedListView>
      </LineSection>
      )}
    </div>
  );
}

function WaitingRow({ item, side }: { item: QueueItem; side: Side }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  return (
    <LineRow item={laborFacts(item, t)}>
      <Button variant="outline" onClick={() => setOpen(true)}>
        <Play className="size-4" />
        {t('itemWorks.start')}
      </Button>
      {open ? (
        <LaborItemDialog
          item={item}
          side={side}
          title={t(side === 'wash' ? 'tasks.actions.startWash' : 'tasks.actions.startPackaging')}
          onClose={() => setOpen(false)}
        />
      ) : null}
    </LineRow>
  );
}

/** Boshqa xodimdagi ish: kimda ekani va qo'shilish. */
function OtherRow({ item, side }: { item: QueueItem; side: Side }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const team = (side === 'wash' ? item.washers : item.packagers) ?? [];
  const pending = side === 'wash' ? item.isMyPending : item.isMyPendingPackaging;
  const facts = laborFacts(item, t);
  return (
    <LineRow
      item={{
        ...facts,
        note: (
          <>
            <p className="font-medium">{team.map((m) => m.workerName).join(', ')}</p>
            {facts.note}
          </>
        ),
      }}
    >
      <Button variant="outline" onClick={() => setOpen(true)}>
        {t(pending ? 'linePage.requested' : 'linePage.join')}
      </Button>
      {open ? (
        <LaborItemDialog
          item={item}
          side={side}
          title={t(side === 'wash' ? 'tasks.actions.joinWash' : 'tasks.actions.joinPackaging')}
          onClose={() => setOpen(false)}
        />
      ) : null}
    </LineRow>
  );
}

function MineCard({ item, side }: { item: QueueItem; side: Side }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [returning, setReturning] = useState(false);
  const undoWash = useUndoWashStart();
  const leaveWash = useCancelWashJoin();
  const undoPack = useUndoPackagingStart();
  const leavePack = useCancelPackagingJoin();
  const wash = side === 'wash';
  // Yetakchi ishni navbatga qaytaradi, yordamchi faqat jamoadan chiqadi.
  const lead = wash ? item.isLead : item.isPackLead;
  const back = wash ? (lead ? undoWash : leaveWash) : lead ? undoPack : leavePack;
  const confirm = wash
    ? lead
      ? 'undoWashStart'
      : 'cancelWashJoin'
    : lead
      ? 'undoPackagingStart'
      : 'cancelPackagingJoin';
  const asking = lead ? ((wash ? item.pendingWashers : item.pendingPackagers)?.length ?? 0) : 0;
  return (
    <NowCard
      item={laborFacts(item, t)}
      extra={
        asking ? (
          <button
            type="button"
            onClick={() => setOpen(true)}
            className="mt-3 text-sm font-medium underline underline-offset-2"
          >
            {t('linePage.asking', { count: asking })}
          </button>
        ) : null
      }
    >
      <Button variant="outline" disabled={back.isPending} onClick={() => setReturning(true)}>
        <Undo2 className="size-4" />
        {t(lead ? 'itemWorks.toQueue' : 'linePage.leave')}
      </Button>
      <Button onClick={() => setOpen(true)}>
        <Check className="size-4" />
        {t('linePage.finish')}
      </Button>
      {open ? (
        <LaborItemDialog
          item={item}
          side={side}
          title={t(wash ? 'linePage.finishWash' : 'linePage.finishPack')}
          onClose={() => setOpen(false)}
        />
      ) : null}
      <ConfirmDialog
        open={returning}
        onOpenChange={setReturning}
        title={t(`tasks.confirm.${confirm}Title`)}
        description={t(`tasks.confirm.${confirm}Desc`)}
        confirmLabel={t(lead ? 'itemWorks.toQueue' : 'linePage.leave')}
        confirmVariant="destructive"
        isLoading={back.isPending}
        onConfirm={() => back.mutate(item.id, { onSuccess: () => setReturning(false) })}
      />
    </NowCard>
  );
}
