import { useAuthStore } from "@/stores/auth-store";
import { useLabelGate } from '@/components/item-labels/useLabelGate';
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Droplets,
  Package,
  Users,
  User,
  RefreshCw,
  Layers,
  CircleDashed,
  Clock,
  Gauge,
  MapPin,
  TriangleAlert,
} from 'lucide-react';
import {
  PageHeader,
  LoadingState,
  EmptyState,
  segmentTabsShell,
  segmentTabsList,
  segmentTabsTrigger,
  segmentTabsCountBadge,
} from '@/components/common';
import { useOnValueChange } from '@/hooks/useOnValueChange';
import { Badge } from '@/components/ui/badge';
import { ItemPhysicalLocationInline } from '@/components/orders/PhysicalLocationList';
import { collectItemPhysicalLocations } from '@/modules/orders/utils/physical-locations';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { WasherManagerDialog } from '@/components/orders/WasherManagerDialog';
import {
  useWorkshopOps,
  type WorkshopItemCard,
  type WorkshopWorker,
} from '@/modules/operations';
import {
  useOrderFormData,
  useMeasureAndWash,
  useStartPackaging,
  formatShortId,
} from '@/modules/orders';
import { cn } from '@/lib/utils';
import { surfaceWarning } from '@/lib/semantic-surfaces';
import { useTranslation, useFormatDate } from '@/i18n';
import { MetricCard } from '@/pages/dashboard/_components';
import { OrderBadges } from '@/pages/tasks/taskCardParts';
import { DeadlineBadge } from '@/components/orders/DeadlineBadge';
import { LeadStar } from '@/components/orders/TeamShareList';
import { spotlightClass } from './spotlight-card';

function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] ?? ''}${parts[1][0] ?? ''}`.toUpperCase();
}

function formatShareValue(share: string) {
  const n = Number(share);
  if (Number.isNaN(n)) return share;
  return n <= 1 ? `${Math.round(n * 100)}%` : share;
}

function WorkerStatusPills({
  working,
  idle,
}: {
  working: number;
  idle: number;
}) {
  const { t } = useTranslation();
  return (
    <div className="flex flex-wrap gap-1.5">
      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100/90 px-2 py-0.5 text-[11px] font-medium text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200">
        <span className="size-1.5 rounded-full bg-emerald-500" />
        {t('operations.workshop.workingCount', { count: working })}
      </span>
      <span className="inline-flex items-center gap-1 rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
        <span className="size-1.5 rounded-full bg-muted-foreground/45" />
        {t('operations.workshop.idleCount', { count: idle })}
      </span>
    </div>
  );
}

function ItemChip({
  item,
  onAssign,
  onManage,
}: {
  item: WorkshopItemCard;
  onAssign: (item: WorkshopItemCard) => void;
  onManage: (item: WorkshopItemCard) => void;
}) {
  const { t } = useTranslation();
  const isUrgent = Boolean(item.isUrgent);
  const isExpress = item.orderType === 'express';
  const borderAccent = item.isStuck
    ? 'border-l-red-500'
    : item.isRewash
      ? 'border-l-red-500'
      : isUrgent
        ? 'border-l-red-600'
        : isExpress
          ? 'border-l-amber-500'
          : 'border-l-border';

  // Menejer sexda ishlamaydi va jamoani boshqarmaydi — doska faqat nazorat.
  const supervisorOnly = useAuthStore((st) => st.user?.role) === 'manager';
  const canAssign =
    !supervisorOnly &&
    (item.itemStatus === 'queued' || item.itemStatus === 'washed');
  const canManage =
    !supervisorOnly &&
    (item.itemStatus === 'washing' || item.itemStatus === 'packaging');

  const durationLabel =
    item.durationMinutes >= 60
      ? t('operations.workshop.durationHours', {
          count: Math.round(item.durationMinutes / 60),
        })
      : t('operations.workshop.durationMinutes', {
          count: item.durationMinutes,
        });

  const shareLabel = item.share
    ? t('operations.workshop.shareLabel', {
        share: formatShareValue(item.share),
      })
    : null;
  const expressReason =
    isUrgent ? item.urgentReason?.trim() : '';
  const isDueSoon =
    item.urgency === 'today' || item.urgency === 'overdue';
  const hasSignals =
    isUrgent || isExpress || isDueSoon || item.isRewash || item.isStuck;
  const locations = collectItemPhysicalLocations(item, {
    itemStatus: item.itemStatus,
  });

  return (
    <div
      className={cn(
        'min-w-0 overflow-hidden rounded-xl border border-border/80 border-l-[3px] bg-card shadow-sm',
        borderAccent,
      )}
    >
      <div className="space-y-2.5 px-3.5 py-3">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 space-y-1.5">
            <Link
              to={`/orders/${item.orderId}`}
              className="block truncate text-sm font-semibold tabular-nums tracking-tight text-foreground hover:text-primary hover:underline"
            >
              {t('operations.orderNum', { number: item.orderNumber })}
            </Link>
            <p className="truncate text-sm font-medium leading-snug text-foreground">
              {item.serviceName}
              {item.washLineName ? (
                <span className="font-normal text-muted-foreground">
                  {' · '}
                  {item.washLineName}
                </span>
              ) : null}
            </p>
            <p className="flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground">
              <User className="size-3 shrink-0 opacity-70" />
              <span className="truncate">{item.customerName}</span>
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-1.5 pt-0.5">
            {item.shortId ? (
              <span className="inline-flex rounded-md border border-border/70 bg-muted/50 px-1.5 py-0.5 font-mono text-[11px] font-semibold tabular-nums text-foreground">
                {formatShortId(item.shortId)}
              </span>
            ) : null}
            {item.isLead ? <LeadStar /> : null}
          </div>
        </div>

        {hasSignals ? (
          <div className="flex flex-wrap items-center gap-1">
            <OrderBadges
              orderType={item.orderType}
              isUrgent={item.isUrgent}
              reason={item.urgentReason}
            />
            <DeadlineBadge
              urgency={item.urgency}
              deliveryScheduledAt={item.deliveryScheduledAt}
              promisedAt={item.promisedAt}
            />
            {item.isRewash ? (
              <Badge variant="danger" className="text-[10px]">
                {t('operations.workshop.rewash')}
              </Badge>
            ) : null}
            {item.isStuck ? (
              <Badge variant="warning" className="text-[10px]">
                {t('operations.workshop.stuckBadge')}
              </Badge>
            ) : null}
          </div>
        ) : null}

        {expressReason ? (
          <p
            className={surfaceWarning(
              'truncate px-2 py-1 text-[11px] font-medium',
            )}
            title={expressReason}
          >
            {expressReason}
          </p>
        ) : null}

        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted-foreground">
          <span className="inline-flex items-center gap-1">
            <Clock className="size-3 shrink-0" />
            {durationLabel}
          </span>
          {shareLabel ? <span>{shareLabel}</span> : null}
          {locations.length > 0 ? (
            <span className="inline-flex min-w-0 max-w-full items-center gap-1">
              <MapPin className="size-3 shrink-0" />
              <span className="truncate">
                <ItemPhysicalLocationInline
                  item={item}
                  itemStatus={item.itemStatus}
                />
              </span>
            </span>
          ) : null}
        </div>
      </div>

      {canAssign || canManage ? (
        <div className="flex items-center justify-end border-t border-border/60 bg-muted/30 px-2 py-1.5">
          {canAssign ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-7 text-xs"
              onClick={() => onAssign(item)}
            >
              {t('operations.workshop.assign')}
            </Button>
          ) : null}
          {canManage ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-7 text-xs"
              onClick={() => onManage(item)}
            >
              <Users className="size-3.5" />
              {t('operations.workshop.manageTeam')}
            </Button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

function AssignWorkerDialog({
  item,
  onClose,
}: {
  item: WorkshopItemCard | null;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const { data: formData } = useOrderFormData();
  const [workerId, setWorkerId] = useState('');
  const measureAndWash = useMeasureAndWash();
  const startPackaging = useStartPackaging();

  const isWash = item?.itemStatus === 'queued';
  const isPack = item?.itemStatus === 'washed';
  const options = isPack
    ? (formData?.packagers ?? [])
    : (formData?.washers ?? []);
  const pending = measureAndWash.isPending || startPackaging.isPending;

  // Dialog yopilganda (buyum tanlanmaganda) tanlov tozalanadi.
  useOnValueChange(item, (next) => {
    if (!next) setWorkerId('');
  });

  const handleSubmit = () => {
    if (!item || !workerId) return;
    const onSuccess = () => {
      onClose();
      setWorkerId('');
    };
    if (isWash) {
      measureAndWash.mutate(
        { itemId: item.itemId, leadWasherId: workerId },
        { onSuccess },
      );
    } else if (isPack) {
      startPackaging.mutate(
        { itemId: item.itemId, leadPackagerId: workerId },
        { onSuccess },
      );
    }
  };

  return (
    <Dialog
      open={!!item}
      onOpenChange={(open) => {
        if (!open) {
          onClose();
          setWorkerId('');
        }
      }}
    >
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>
            {isPack
              ? t('operations.workshop.assignPackTitle')
              : t('operations.workshop.assignWashTitle')}
          </DialogTitle>
        </DialogHeader>
        <DialogBody className="space-y-3">
          {item ? (
            <p className="text-sm text-muted-foreground">
              {t('operations.orderNum', { number: item.orderNumber })}
              {item.shortId ? ` · ${formatShortId(item.shortId)}` : ''}
              {' · '}
              {item.serviceName}
            </p>
          ) : null}
          <div>
            <label className="mb-1.5 block text-xs font-medium text-muted-foreground">
              {t('operations.workshop.assignWorkerLabel')}
            </label>
            <select
              value={workerId}
              onChange={(e) => setWorkerId(e.target.value)}
              className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-sm"
            >
              <option value="">{t('common.options.unselected')}</option>
              {options.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.fullName}
                </option>
              ))}
            </select>
          </div>
        </DialogBody>
        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              onClose();
              setWorkerId('');
            }}
          >
            {t('common.actions.cancel')}
          </Button>
          <Button
            type="button"
            onClick={handleSubmit}
            disabled={!workerId || pending}
          >
            {t('operations.workshop.assignSubmit')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function ManageTeamDialog({
  item,
  onClose,
}: {
  item: WorkshopItemCard | null;
  onClose: () => void;
}) {
  const { data: formData } = useOrderFormData();
  const isPack = item?.itemStatus === 'packaging';
  const workerOptions = isPack
    ? (formData?.packagers ?? [])
    : (formData?.washers ?? []);

  const washers = (item?.workerIds ?? []).map((id) => ({
    workerId: id,
    isLead: id === item?.leadWorkerId,
    approved: true,
    share:
      item?.workerShares?.find((s) => s.workerId === id)?.share ??
      (item?.workerIds?.length === 1 ? item.share : null),
    worker: {
      fullName:
        workerOptions.find((o) => o.id === id)?.fullName ?? '—',
    },
  }));

  return (
    <WasherManagerDialog
      open={!!item}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      itemId={item?.itemId ?? ''}
      shortId={item?.shortId ?? ''}
      washers={washers}
      washerOptions={workerOptions.map((o) => ({
        id: o.id,
        fullName: o.fullName,
      }))}
      kind={isPack ? 'packager' : 'washer'}
    />
  );
}

function WorkerCard({
  worker,
  onAssign,
  onManage,
}: {
  worker: WorkshopWorker;
  onAssign: (item: WorkshopItemCard) => void;
  onManage: (item: WorkshopItemCard) => void;
}) {
  const { t } = useTranslation();
  const busy = worker.status !== 'idle';

  return (
    <article
      className={cn(
        'flex flex-col overflow-hidden rounded-2xl border bg-card shadow-sm',
        busy
          ? 'border-emerald-200/70 dark:border-emerald-900/40'
          : 'border-border/70 opacity-90',
      )}
    >
      <div className="flex items-start gap-3 border-b border-border/60 px-4 py-3.5">
        <div
          className={cn(
            'flex size-10 shrink-0 items-center justify-center rounded-full text-sm font-semibold',
            busy
              ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-200'
              : 'bg-muted text-muted-foreground',
          )}
        >
          {initials(worker.workerName)}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <h3 className="truncate text-sm font-semibold leading-tight">
                {worker.workerName}
              </h3>
              <p className="mt-0.5 text-xs text-muted-foreground">
                {worker.phone}
              </p>
            </div>
            <span
              className={cn(
                'inline-flex shrink-0 items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-medium',
                busy
                  ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200'
                  : 'bg-muted text-muted-foreground',
              )}
            >
              <span
                className={cn(
                  'size-1.5 rounded-full',
                  busy ? 'bg-emerald-500' : 'bg-muted-foreground/50',
                )}
              />
              {busy
                ? t('operations.status.working')
                : t('operations.status.idle')}
            </span>
          </div>
          {worker.activeCount > 0 ? (
            <p className="mt-1.5 text-xs text-muted-foreground">
              {t('operations.workshop.activeItems', {
                count: worker.activeCount,
              })}
            </p>
          ) : null}
        </div>
      </div>

      <div className="flex-1 space-y-2 bg-muted/30 px-3 py-3">
        {worker.items.length === 0 ? (
          <p className="px-1 py-3 text-center text-sm text-muted-foreground">
            {t('operations.workshop.noActiveItems')}
          </p>
        ) : (
          worker.items.map((item) => (
            <ItemChip
              key={`${worker.workerId}-${item.itemId}`}
              item={item}
              onAssign={onAssign}
              onManage={onManage}
            />
          ))
        )}
      </div>
    </article>
  );
}

function QueuePanel({
  title,
  hint,
  items,
  accent,
  icon: Icon,
  onAssign,
  onManage,
}: {
  title: string;
  hint: string;
  items: WorkshopItemCard[];
  accent: 'amber' | 'violet';
  icon: typeof CircleDashed;
  onAssign: (item: WorkshopItemCard) => void;
  onManage: (item: WorkshopItemCard) => void;
}) {
  const { t } = useTranslation();
  const accentCls =
    accent === 'amber'
      ? 'from-amber-500/15 via-amber-500/5 to-transparent border-amber-200/60 dark:border-amber-900/40'
      : 'from-violet-500/15 via-violet-500/5 to-transparent border-violet-200/60 dark:border-violet-900/40';
  const iconCls =
    accent === 'amber'
      ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/50 dark:text-amber-200'
      : 'bg-violet-100 text-violet-800 dark:bg-violet-950/50 dark:text-violet-200';

  return (
    <section
      className={cn(
        'overflow-hidden rounded-2xl border bg-gradient-to-b shadow-sm',
        accentCls,
      )}
    >
      <div className="flex items-start justify-between gap-3 px-4 pb-2 pt-4">
        <div className="flex min-w-0 items-start gap-3">
          <span
            className={cn(
              'flex size-9 shrink-0 items-center justify-center rounded-xl',
              iconCls,
            )}
          >
            <Icon className="size-4" />
          </span>
          <div className="min-w-0">
            <h2 className="text-sm font-semibold tracking-tight">{title}</h2>
            <p className="mt-0.5 text-xs text-muted-foreground">{hint}</p>
          </div>
        </div>
        <span className="rounded-full bg-background/80 px-2.5 py-0.5 text-xs font-semibold tabular-nums shadow-sm">
          {items.length}
        </span>
      </div>
      <div className="max-h-80 space-y-2 overflow-y-auto px-3 pb-3">
        {items.length === 0 ? (
          <p className="rounded-xl border border-dashed border-border/70 bg-background/50 px-3 py-6 text-center text-sm text-muted-foreground">
            {t('operations.workshop.queueEmpty')}
          </p>
        ) : (
          items.map((item) => (
            <ItemChip
              key={item.itemId}
              item={item}
              onAssign={onAssign}
              onManage={onManage}
            />
          ))
        )}
      </div>
    </section>
  );
}

export function OperationsWorkshopPage({
  department,
  embedded = false,
}: {
  /** Bo‘lim sahifasida faqat yuvish yoki qadoqlash. */
  department?: 'wash' | 'pack';
  /** Bo‘lim ichida — o‘z PageHeader'siz. */
  embedded?: boolean;
} = {}) {
  const { t } = useTranslation();
  const { formatDateTime } = useFormatDate();
  // Bo‘lim filtri: bitta sexda bir nechta yuvish bo‘limi bo‘lsa, rahbar
  // har birini alohida ko‘radi. Filtr serverda — plitkalar ham shu bo‘limniki.
  const [washLine, setWashLine] = useState<string | null>(null);
  const { data, isLoading, isFetching, refetch, dataUpdatedAt } =
    useWorkshopOps(true, washLine);
  const [tab, setTab] = useState<'washers' | 'packagers'>(
    department === 'pack' ? 'packagers' : 'washers',
  );
  const lockedTab =
    department === 'wash'
      ? ('washers' as const)
      : department === 'pack'
        ? ('packagers' as const)
        : null;
  const activeTab = lockedTab ?? tab;
  const [assignItem, setAssignItem] = useState<WorkshopItemCard | null>(null);
  const labelGate = useLabelGate();
  const openAssign = (item: WorkshopItemCard) =>
    void labelGate.guard(
      {
        orderId: item.orderId,
        itemId: item.itemId,
        step: item.itemStatus === 'queued' ? 'wash_start' : 'pack_start',
      },
      () => setAssignItem(item),
    );
  const [manageItem, setManageItem] = useState<WorkshopItemCard | null>(null);

  const refreshedLabel = useMemo(() => {
    const ts =
      data?.refreshedAt ??
      (dataUpdatedAt ? new Date(dataUpdatedAt).toISOString() : null);
    if (!ts) return null;
    return t('operations.workshop.refreshedAt', {
      time: formatDateTime(ts),
    });
  }, [data?.refreshedAt, dataUpdatedAt, formatDateTime, t]);

  if (isLoading) {
    return <LoadingState />;
  }

  if (!data) {
    return <EmptyState title={t('operations.empty')} />;
  }

  const { summary, queues } = data;
  const washLines = data.washLines ?? [];

  const busiestName =
    activeTab === 'washers'
      ? summary.busiestWasherItems > 0 && summary.busiestWasherName
        ? summary.busiestWasherName
        : '—'
      : summary.busiestPackagerItems > 0 && summary.busiestPackagerName
        ? summary.busiestPackagerName
        : '—';

  const busiestPrimarySub =
    activeTab === 'washers'
      ? summary.busiestWasherItems > 0
        ? t('operations.workshop.activeOrdersShort', {
            count: summary.busiestWasherItems,
          })
        : t('operations.workshop.loadHintIdle')
      : summary.busiestPackagerItems > 0
        ? t('operations.workshop.activeOrdersShort', {
            count: summary.busiestPackagerItems,
          })
        : t('operations.workshop.loadHintIdle');

  const busiestHasPerson = busiestName !== '—';
  const showWashMetrics = !department || department === 'wash';
  const showPackMetrics = !department || department === 'pack';

  return (
    <div className="space-y-6">
      {!embedded ? (
        <PageHeader
          title={t('operations.workshop.title')}
          description={t('operations.workshop.description')}
          meta={refreshedLabel}
          action={
            <Button
              type="button"
              variant="outline"
              onClick={() => refetch()}
              disabled={isFetching}
            >
              <RefreshCw className={cn(isFetching && 'animate-spin')} />
              {t('operations.refresh')}
            </Button>
          }
        />
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-2">
          {refreshedLabel ? (
            <p className="text-xs text-muted-foreground">{refreshedLabel}</p>
          ) : (
            <span />
          )}
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => refetch()}
            disabled={isFetching}
          >
            <RefreshCw className={cn(isFetching && 'animate-spin')} />
            {t('operations.refresh')}
          </Button>
        </div>
      )}

      {washLines.length > 0 ? (
        <Tabs
          value={
            washLine === 'none' || washLines.some((l) => l.id === washLine)
              ? (washLine as string)
              : 'all'
          }
          onValueChange={(v) => setWashLine(v === 'all' ? null : v)}
        >
          <div className={segmentTabsShell}>
            <TabsList className={segmentTabsList}>
              <TabsTrigger value="all" className={segmentTabsTrigger}>
                {t('operations.workshop.lineAll')}
              </TabsTrigger>
              {washLines.map((line) => (
                <TabsTrigger
                  key={line.id}
                  value={line.id}
                  className={segmentTabsTrigger}
                >
                  {line.name}
                </TabsTrigger>
              ))}
              <TabsTrigger value="none" className={segmentTabsTrigger}>
                {t('operations.workshop.lineNone')}
              </TabsTrigger>
            </TabsList>
          </div>
        </Tabs>
      ) : null}

      <div className="grid gap-3 sm:grid-cols-3">
        <MetricCard
          label={t('operations.workshop.rewashCount')}
          value={summary.rewashCount}
          icon={RefreshCw}
          tone={summary.rewashCount > 0 ? 'red' : 'default'}
          hint={t('operations.workshop.hints.rewashCount')}
          sub={
            summary.rewashCount > 0
              ? t('operations.workshop.rewashBusy')
              : t('operations.workshop.rewashClear')
          }
          className={spotlightClass(
            summary.rewashCount > 0 ? 'danger' : 'ok',
          )}
        />
        <MetricCard
          label={t('operations.workshop.stuckCount')}
          value={summary.stuckCount}
          icon={TriangleAlert}
          tone={summary.stuckCount > 0 ? 'amber' : 'default'}
          hint={t('operations.workshop.hints.stuckCount')}
          sub={
            summary.stuckCount > 0
              ? t('operations.workshop.stuckBusy')
              : t('operations.workshop.stuckClear')
          }
          className={spotlightClass(
            summary.stuckCount > 0 ? 'warning' : 'ok',
          )}
        />
        <MetricCard
          label={
            activeTab === 'washers'
              ? t('operations.workshop.busiestWasher')
              : t('operations.workshop.busiestPackager')
          }
          value={
            busiestHasPerson ? (
              <span className="flex min-w-0 items-center gap-2.5">
                <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-sky-100 text-xs font-semibold text-sky-800 dark:bg-sky-950/60 dark:text-sky-200">
                  {initials(busiestName)}
                </span>
                <span className="min-w-0 truncate text-base font-semibold leading-snug tracking-tight">
                  {busiestName}
                </span>
              </span>
            ) : (
              '—'
            )
          }
          icon={Gauge}
          tone={busiestHasPerson ? 'blue' : 'default'}
          hint={
            activeTab === 'washers'
              ? t('operations.workshop.hints.busiestWasher')
              : t('operations.workshop.hints.busiestPackager')
          }
          className={spotlightClass(busiestHasPerson ? 'info' : 'ok')}
          sub={busiestPrimarySub}
        />
      </div>

      <div
        className={cn(
          'grid gap-3',
          department ? 'sm:grid-cols-2' : 'sm:grid-cols-2 lg:grid-cols-4',
        )}
      >
        {showWashMetrics ? (
          <>
            <MetricCard
              label={t('operations.workshop.washQueued')}
              value={summary.washQueued}
              icon={CircleDashed}
              tone="amber"
              hint={t('operations.workshop.hints.washQueued')}
            />
            <MetricCard
              label={t('operations.workshop.washing')}
              value={summary.washing}
              icon={Droplets}
              tone="blue"
              hint={t('operations.workshop.hints.washing')}
              sub={
                <WorkerStatusPills
                  working={summary.washersWorking}
                  idle={summary.washersIdle}
                />
              }
            />
          </>
        ) : null}
        {showPackMetrics ? (
          <>
            <MetricCard
              label={t('operations.workshop.packQueued')}
              value={summary.packQueued}
              icon={Layers}
              tone="violet"
              hint={t('operations.workshop.hints.packQueued')}
            />
            <MetricCard
              label={t('operations.workshop.packaging')}
              value={summary.packaging}
              icon={Package}
              tone="teal"
              hint={t('operations.workshop.hints.packaging')}
              sub={
                <WorkerStatusPills
                  working={summary.packagersWorking}
                  idle={summary.packagersIdle}
                />
              }
            />
          </>
        ) : null}
      </div>

      <div>
        <h2 className="mb-3 text-sm font-semibold tracking-tight">
          {t('operations.workshop.teamSection')}
        </h2>
        {lockedTab ? (
          activeTab === 'washers' ? (
            data.washers.length === 0 ? (
              <EmptyState title={t('operations.workshop.noWorkers')} />
            ) : (
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                {data.washers.map((w) => (
                  <WorkerCard
                    key={w.workerId}
                    worker={w}
                    onAssign={openAssign}
                    onManage={setManageItem}
                  />
                ))}
              </div>
            )
          ) : data.packagers.length === 0 ? (
            <EmptyState title={t('operations.workshop.noWorkers')} />
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {data.packagers.map((w) => (
                <WorkerCard
                  key={w.workerId}
                  worker={w}
                  onAssign={openAssign}
                  onManage={setManageItem}
                />
              ))}
            </div>
          )
        ) : (
          <Tabs
            value={activeTab}
            onValueChange={(v) => setTab(v as 'washers' | 'packagers')}
          >
            <div className={segmentTabsShell}>
              <TabsList className={segmentTabsList}>
                <TabsTrigger value="washers" className={segmentTabsTrigger}>
                  <Users className="size-3.5" />
                  {t('operations.workshop.tabWashers')}
                  <span className={segmentTabsCountBadge}>
                    {summary.washersWorking}/{summary.washersTotal}
                  </span>
                </TabsTrigger>
                <TabsTrigger value="packagers" className={segmentTabsTrigger}>
                  <Package className="size-3.5" />
                  {t('operations.workshop.tabPackagers')}
                  <span className={segmentTabsCountBadge}>
                    {summary.packagersWorking}/{summary.packagersTotal}
                  </span>
                </TabsTrigger>
              </TabsList>
            </div>

            <TabsContent value="washers" className="mt-4">
              {data.washers.length === 0 ? (
                <EmptyState title={t('operations.workshop.noWorkers')} />
              ) : (
                <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                  {data.washers.map((w) => (
                    <WorkerCard
                      key={w.workerId}
                      worker={w}
                      onAssign={openAssign}
                      onManage={setManageItem}
                    />
                  ))}
                </div>
              )}
            </TabsContent>

            <TabsContent value="packagers" className="mt-4">
              {data.packagers.length === 0 ? (
                <EmptyState title={t('operations.workshop.noWorkers')} />
              ) : (
                <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                  {data.packagers.map((w) => (
                    <WorkerCard
                      key={w.workerId}
                      worker={w}
                      onAssign={openAssign}
                      onManage={setManageItem}
                    />
                  ))}
                </div>
              )}
            </TabsContent>
          </Tabs>
        )}
      </div>

      <div>
        <h2 className="mb-3 text-sm font-semibold tracking-tight">
          {t('operations.workshop.queuesSection')}
        </h2>
        <div
          className={cn(
            'grid gap-4',
            department ? 'lg:grid-cols-1' : 'lg:grid-cols-2',
          )}
        >
          {showWashMetrics ? (
            <QueuePanel
              title={t('operations.workshop.washQueueHeading')}
              hint={t('operations.workshop.washQueueHint')}
              items={queues.wash}
              accent="amber"
              icon={CircleDashed}
              onAssign={openAssign}
              onManage={setManageItem}
            />
          ) : null}
          {showPackMetrics ? (
            <QueuePanel
              title={t('operations.workshop.packQueueHeading')}
              hint={t('operations.workshop.packQueueHint')}
              items={queues.pack}
              accent="violet"
              icon={Layers}
              onAssign={openAssign}
              onManage={setManageItem}
            />
          ) : null}
        </div>
      </div>

      {labelGate.gate}

      <AssignWorkerDialog
        item={assignItem}
        onClose={() => setAssignItem(null)}
      />
      <ManageTeamDialog
        item={manageItem}
        onClose={() => setManageItem(null)}
      />
    </div>
  );
}
