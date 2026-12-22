import { DryingPlaceButton } from '@/pages/tasks/DryingPlace';
import { DryingTimeButton } from '@/pages/tasks/DryingTime';
import { useAuthStore } from '@/stores/auth-store';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { queryKeys } from '@/api';
import { ConfirmDialog, ListToolbar, PaginatedListView } from '@/components/common';
import { useLabelGate } from '@/components/item-labels/useLabelGate';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useListFilters } from '@/hooks/useListFilters';
import { useTranslation } from '@/i18n';
import { formatDurationMinutes } from '@/lib/stage-duration';
import { cn } from '@/lib/utils';
import type { WorkshopItemCard } from '@/modules/operations';
import { formatShortId, useStartPackaging, type QueueItem } from '@/modules/orders';
import { placeWithArea } from '@/modules/orders/utils/physical-locations';
import { dryingSignal, dryingState, dryingTimeKey, type DryingSignal } from '@/pages/tasks/drying-state';
import { formatItemMeasure } from '@/pages/tasks/task-card.utils';
import { lineParam } from './labor-query';

type OfficeActions = {
  onAssign: (item: WorkshopItemCard) => void;
  onManage: (item: WorkshopItemCard) => void;
};

type SignalFilter = 'all' | 'soon' | 'drying' | 'none';

const SIGNAL_ORDER: Record<DryingSignal, number> = {
  ready: 0,
  soon: 1,
  drying: 2,
  none: 3,
};

/**
 * Qadoqlash «Qurimoqda» — jadval + ixcham signal chiplari (karta emas — rad,
 * egasi 2026-12-17). Nol ham ko‘rinadi. Vaqt — buyum turi bo‘yicha.
 */
export function DryingPanel({ lineId, onStarted }: { lineId: string; onStarted?: () => void }) {
  return <DryingBoard lineId={lineId} onStarted={onStarted} />;
}

/** Ofis: bir xil jadval + «Xodim tayinlash». */
export function DryingOfficeBoard({ lineId, onAssign, onManage }: { lineId: string } & OfficeActions) {
  return <DryingBoard lineId={lineId} office={{ onAssign, onManage }} />;
}

function DryingBoard({ lineId, office, onStarted }: { lineId: string; office?: OfficeActions; onStarted?: () => void }) {
  const { t } = useTranslation();
  const [packItem, setPackItem] = useState<QueueItem | null>(null);
  const labelGate = useLabelGate();
  const startPackaging = useStartPackaging();
  const filters = useListFilters({}, 300, undefined, {
    persistSearchInUrl: true,
    keyPrefix: 'drying_',
  });
  const params = {
    ...filters.params,
    department: 'pack',
    stage: 'drying',
    ...lineParam(lineId),
  };
  const askPack = (item: QueueItem) => {
    void labelGate.guard({ orderId: item.orderId, itemId: item.id, step: 'pack_start' }, () =>
      setPackItem(item),
    );
  };
  const dryCheck = packItem
    ? dryingState(packItem.washedAt, packItem.dryReadyAt, Date.now())
    : null;
  const stillDrying = dryCheck && !dryCheck.ready ? dryCheck : null;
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
        emptyTitle={t('tasks.queue.emptyDrying')}
        emptyDescription={t('tasks.queue.emptyHints.drying')}
        hasActiveFilters={filters.hasActiveFilters}
        onClearFilters={filters.clearAll}
      >
        {(items) => (
          <DryingTable
            items={items}
            office={office}
            onStartPack={askPack}
            packPending={startPackaging.isPending}
          />
        )}
      </PaginatedListView>
      <ConfirmDialog
        open={Boolean(packItem)}
        onOpenChange={(open) => {
          if (!open) setPackItem(null);
        }}
        title={
          stillDrying ? t('tasks.drying.confirmTitle') : t('tasks.confirm.startPackagingTitle')
        }
        description={
          stillDrying
            ? t(dryingTimeKey(stillDrying.usual, packItem?.dryingMinutes) === 'usual' ? 'tasks.drying.confirmDesc' : 'tasks.drying.confirmDescSet', {
                passed: formatDurationMinutes(stillDrying.passed, t),
                usual: formatDurationMinutes(stillDrying.usual, t),
              })
            : packItem
              ? `${packItem.serviceName}, ${formatShortId(packItem.shortId)}`
              : ''
        }
        dismissLabel={stillDrying ? t('tasks.drying.wait') : undefined}
        onConfirm={() => {
          if (!packItem) return;
          startPackaging.mutate(
            { itemId: packItem.id },
            {
              onSuccess: () => {
                setPackItem(null);
                onStarted?.();
              },
            },
          );
        }}
        isLoading={startPackaging.isPending}
        confirmLabel={
          stillDrying ? t('tasks.drying.confirmYes') : t('tasks.actions.startPackaging')
        }
        confirmVariant="default"
      />
      {labelGate.gate}
    </div>
  );
}

function DryingTable({
  items,
  office,
  onStartPack,
  packPending,
}: {
  items: QueueItem[];
  office?: OfficeActions;
  onStartPack?: (item: QueueItem) => void;
  packPending?: boolean;
}) {
  const { t } = useTranslation();
  // Joy va vaqtni yuvuvchi, qadoqlovchi va rahbar o'zgartiradi (server ham shunday).
  const role = useAuthStore((x) => x.user?.role);
  const canEdit = !office || role === 'company_admin';
  const [signal, setSignal] = useState<SignalFilter>('all');
  const now = Date.now();
  const counts = { ready: 0, soon: 0, drying: 0, none: 0 };
  for (const item of items) counts[dryingSignal(item.washedAt, item.dryReadyAt, now)] += 1;
  const rows = items
    .map((item) => {
      const sig = dryingSignal(item.washedAt, item.dryReadyAt, now);
      const dry = dryingState(item.washedAt, item.dryReadyAt, now);
      return { item, sig, dry };
    })
    .filter((r) => signal === 'all' || r.sig === signal)
    .sort((a, b) => {
      const bySig = SIGNAL_ORDER[a.sig] - SIGNAL_ORDER[b.sig];
      if (bySig) return bySig;
      const ar = a.dry?.remaining ?? Number.POSITIVE_INFINITY;
      const br = b.dry?.remaining ?? Number.POSITIVE_INFINITY;
      return ar - br;
    });
  const toggle = (key: SignalFilter) => setSignal((s) => (s === key ? 'all' : key));
  // «Tayyor» chipi yo'q: vaqti to'lgan buyum navbatga o'zi o'tadi (egasi, 2026-12-20).
  const chips: { key: SignalFilter; label: string; count: number; tone: 'soon' | 'muted' }[] = [
    { key: 'soon', label: t('linePage.dryingBoard.signalSoon'), count: counts.soon, tone: 'soon' },
    { key: 'drying', label: t('linePage.dryingBoard.signalDrying'), count: counts.drying, tone: 'muted' },
    { key: 'none', label: t('linePage.dryingBoard.signalNone'), count: counts.none, tone: 'muted' },
  ];

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        {chips.map((c) => (
          <button
            key={c.key}
            type="button"
            onClick={() => toggle(c.key)}
            className={cn(
              'inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium shadow-sm transition-colors',
              signal === c.key
                ? c.tone === 'soon'
                  ? 'border-amber-500 bg-amber-500 text-amber-950 shadow-none'
                  : 'border-foreground bg-foreground text-background shadow-none'
                : 'border-border/80 bg-card text-foreground hover:bg-muted/50',
            )}
          >
            <span
              className={cn(
                'size-1.5 rounded-full',
                signal === c.key
                  ? 'bg-current opacity-80'
                  : c.tone === 'soon'
                    ? 'bg-amber-500'
                    : 'bg-muted-foreground/60',
              )}
              aria-hidden
            />
            <span className={signal === c.key ? undefined : 'text-muted-foreground'}>{c.label}</span>
            <span className="tabular-nums font-semibold">{c.count}</span>
          </button>
        ))}
      </div>
      <p className="text-sm text-muted-foreground">{t('linePage.dryingBoard.hint')}</p>

      {!rows.length ? (
        <p className="py-8 text-center text-sm text-muted-foreground">{t('tasks.queue.emptyDrying')}</p>
      ) : (
        <>
          <div className="overflow-hidden rounded-xl bg-card shadow-[var(--shadow-card)] max-md:hidden">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t('linePage.dryingBoard.colPlace')}</TableHead>
                  <TableHead className="w-[1%]">{t('linePage.dryingBoard.colId')}</TableHead>
                  <TableHead>{t('linePage.dryingBoard.colItem')}</TableHead>
                  <TableHead>{t('linePage.dryingBoard.colProgress')}</TableHead>
                  <TableHead>{t('linePage.dryingBoard.colStatus')}</TableHead>
                  <TableHead className="w-[1%] text-right" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map(({ item, sig, dry }) => (
                  <TableRow
                    key={item.id}
                    className={cn(
                      sig === 'ready' && 'bg-primary/5',
                      sig === 'soon' && 'bg-amber-500/5',
                    )}
                  >
                    <TableCell className="align-middle">
                      <PlaceCell item={item} />
                    </TableCell>
                    <TableCell className="align-middle">
                      <IdCell item={item} />
                    </TableCell>
                    <TableCell className="align-middle">
                      <ItemCell item={item} />
                    </TableCell>
                    <TableCell className="align-middle min-w-[10rem]">
                      <ProgressCell item={item} dry={dry} canEdit={canEdit} />
                    </TableCell>
                    <TableCell className="align-middle">
                      <SignalBadge sig={sig} />
                    </TableCell>
                    <TableCell className="align-middle text-right">
                      <RowAction
                        item={item}
                        sig={sig}
                        office={office}
                        onStartPack={onStartPack}
                        packPending={packPending}
                      />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>

          <ul className="space-y-2 md:hidden">
            {rows.map(({ item, sig, dry }) => (
              <li
                key={item.id}
                className={cn(
                  'rounded-xl bg-card p-3 text-sm shadow-[var(--shadow-card)]',
                  sig === 'ready' && 'ring-1 ring-primary/30',
                  sig === 'soon' && 'ring-1 ring-amber-500/30',
                )}
              >
                <div className="flex items-start justify-between gap-2">
                  <PlaceCell item={item} />
                  <SignalBadge sig={sig} />
                </div>
                <div className="mt-3 space-y-2 border-t border-border/60 pt-3">
                  <ItemCell item={item} />
                  <IdRow item={item} />
                </div>
                <div className="mt-3">
                  <ProgressCell item={item} dry={dry} canEdit={canEdit} />
                </div>
                <div className="mt-3 flex justify-end">
                  <RowAction
                    item={item}
                    sig={sig}
                    office={office}
                    onStartPack={onStartPack}
                    packPending={packPending}
                  />
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}

function RowAction({
  item,
  sig,
  office,
  onStartPack,
  packPending,
}: {
  item: QueueItem;
  sig: DryingSignal;
  office?: OfficeActions;
  onStartPack?: (item: QueueItem) => void;
  packPending?: boolean;
}) {
  const { t } = useTranslation();
  const role = useAuthStore((s) => s.user?.role);
  // Tayyor / yaqin — asosiy; erta ham mumkin (vaqt faqat eslatma).
  const packBtn = onStartPack ? (
    <Button
      type="button"
      size="sm"
      variant={sig === 'ready' || sig === 'soon' ? 'default' : 'outline'}
      disabled={packPending}
      onClick={() => onStartPack(item)}
    >
      {t('tasks.actions.startPackaging')}
    </Button>
  ) : null;
  // Joyni yuvuvchi, qadoqlovchi va rahbar yozadi (server ham shunday).
  if (!office) {
    return (
      <div className="flex flex-wrap items-center justify-end gap-2">
        <DryingPlaceButton item={item} />
        {packBtn}
      </div>
    );
  }
  return (
    <div className="flex flex-wrap items-center justify-end gap-2">
      {role === 'company_admin' ? <DryingPlaceButton item={item} /> : null}
      {packBtn}
      <Button type="button" variant="outline" size="sm" onClick={() => office.onAssign(toChip(item))}>
        {t('linePage.assign')}
      </Button>
    </div>
  );
}

function PlaceCell({ item }: { item: QueueItem }) {
  const { t } = useTranslation();
  const place =
    placeWithArea(item.dryingLocation, item.dryingAreaName) || item.dryingLocation?.trim();
  return (
    <span className="inline-flex max-w-[12rem] items-center gap-1.5 font-semibold tabular-nums">
      {place ? (
        <>
          <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary text-xs font-bold text-primary-foreground">
            {(item.dryingLocation ?? '').trim().slice(0, 3)}
          </span>
          <span className="truncate text-sm font-medium">{place}</span>
        </>
      ) : (
        <span className="text-sm font-medium text-amber-700 dark:text-amber-300">{t('tasks.drying.noPlace')}</span>
      )}
    </span>
  );
}

/** Buyum raqami va buyurtma № — alohida ustun, nom bilan aralashmasin. */
function IdCell({ item }: { item: QueueItem }) {
  const { t } = useTranslation();
  return (
    <div className="flex min-w-[4.5rem] flex-col gap-1">
      <span className="font-mono text-sm font-semibold tabular-nums tracking-tight">
        {formatShortId(item.shortId)}
      </span>
      <Link
        to={`/orders/${item.orderId}`}
        className="text-xs tabular-nums text-muted-foreground hover:text-primary hover:underline"
      >
        {t('operations.orderNum', { number: item.orderNumber })}
      </Link>
    </div>
  );
}

/** Telefon: raqamlar alohida qator — badge + buyurtma, nomdan past. */
function IdRow({ item }: { item: QueueItem }) {
  const { t } = useTranslation();
  return (
    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
      <span className="inline-flex rounded-md bg-muted px-2 py-0.5 font-mono text-xs font-semibold tabular-nums">
        {formatShortId(item.shortId)}
      </span>
      <Link
        to={`/orders/${item.orderId}`}
        className="text-xs font-medium tabular-nums text-foreground hover:text-primary hover:underline"
      >
        {t('operations.orderNum', { number: item.orderNumber })}
      </Link>
    </div>
  );
}

function ItemCell({ item }: { item: QueueItem }) {
  const { t } = useTranslation();
  const measure = formatItemMeasure(item, t);
  // Xizmat emas — buyum («Gilam»); №/1-1 — IdCell/IdRow da (egasi, 2026-12-17).
  const name = item.itemName?.trim() || item.serviceName;
  return (
    <div className="min-w-0 space-y-0.5">
      <p className="truncate text-sm font-semibold leading-snug">{name}</p>
      {measure ? (
        <p className="truncate text-xs tabular-nums text-muted-foreground">
          {measure.replace(/ /g, '\u00a0')}
        </p>
      ) : null}
      {item.customerFullName ? (
        <p className="truncate text-xs text-muted-foreground">{item.customerFullName}</p>
      ) : null}
    </div>
  );
}

function ProgressCell({ item, dry, canEdit }: { item: QueueItem; dry: ReturnType<typeof dryingState>; canEdit: boolean }) {
  const { t } = useTranslation();
  const change = canEdit ? <DryingTimeButton variant="link" item={item} /> : null;
  if (!dry) {
    return (
      <div>
        <p className="text-xs text-muted-foreground">{t('linePage.status.dryingNoTimer')}</p>
        {change}
      </div>
    );
  }
  const pct = Math.min(100, Math.round((dry.passed / Math.max(dry.usual, 1)) * 100));
  return (
    <div className="space-y-1.5">
      <p className="flex flex-wrap justify-between gap-x-3 text-xs tabular-nums text-muted-foreground">
        {dry.ready ? (
          <span className="font-medium text-primary">{t('tasks.drying.ready')}</span>
        ) : (
          <>
            <span className="font-medium text-foreground">
              {t('tasks.drying.passed', { time: formatDurationMinutes(dry.passed, t) })}
            </span>
            <span>{t(`tasks.drying.${dryingTimeKey(dry.usual, item.dryingMinutes)}`, { time: formatDurationMinutes(dry.usual, t) })}</span>
          </>
        )}
      </p>
      <div className="h-1.5 overflow-hidden rounded-full bg-border/70" aria-hidden>
        <div
          className={cn('h-full rounded-full', dry.ready ? 'bg-primary' : 'bg-muted-foreground/50')}
          style={{ width: `${pct}%` }}
        />
      </div>
      {change}
    </div>
  );
}

function SignalBadge({ sig }: { sig: DryingSignal }) {
  const { t } = useTranslation();
  if (sig === 'ready') {
    return (
      <Badge variant="success" className="text-[10px]">
        {t('linePage.dryingBoard.signalReady')}
      </Badge>
    );
  }
  if (sig === 'soon') {
    return (
      <Badge variant="warning" className="text-[10px]">
        {t('linePage.dryingBoard.signalSoon')}
      </Badge>
    );
  }
  if (sig === 'none') {
    return (
      <Badge variant="muted" className="text-[10px]">
        {t('linePage.dryingBoard.signalNone')}
      </Badge>
    );
  }
  return (
    <Badge variant="muted" className="text-[10px]">
      {t('linePage.dryingBoard.signalDrying')}
    </Badge>
  );
}

function toChip(item: QueueItem): WorkshopItemCard {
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
