import { useEffect, useMemo, useState } from 'react';
import { FormProvider, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  Banknote,
  Calendar,
  CheckCircle2,
  Droplets,
  Pencil,
  Percent,
  Phone,
  Play,
  Route,
  StickyNote,
  WashingMachine,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { StatusBadge } from '@/components/ui/badge';
import { Label } from '@/components/ui/label';
import { MoneyInput } from '@/components/ui/money-input';
import { SearchableMultiSelect } from '@/components/ui/searchable-multi-select';
import { TimeCountdownBadge, ConfirmDialog } from '@/components/common';
import { CustomerLocationLinks } from '@/components/customers/CustomerLocationLinks';
import { TenderLinesInput } from '@/components/orders/TenderLinesInput';
import { WaiverFields } from '@/components/orders/WaiverFields';
import {
  TeamShareFields,
  sharesSumOk,
  percentSum,
} from '@/components/orders/TeamShareFields';
import {
  equalPercents,
  toSharePayload,
  type PercentMap,
} from '@/components/orders/team-shares';
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { formatMoney, formatSqMeterLabel, orderCardHighlightClass } from '@/lib/utils';
import { formatPhoneOrDash } from '@/lib/phone';
import { useFormatDate, useTranslation } from '@/i18n';
import { useWaiverSettings } from '@/modules/companies';
import { useAuthStore } from '@/stores/auth-store';
import {
  makeCompletePaymentSchema,
  type CompletePaymentFormData,
  type OnSiteTask,
  type OnSiteTaskItem,
  useApproveOnSiteWasher,
  useClaimOnSite,
  useCompleteOnSite,
  useConfirmOnSiteEnRoute,
  useCorrectOrderItem,
  useJoinOnSite,
  useOrderFormData,
  useRejectOnSiteWasher,
  useSetOnSiteWashers,
  useStartOnSiteWork,
} from '@/modules/orders';
import {
  PickupLinesEditor,
  buildPickupPayload,
  createPickupLine,
  type PickupLine,
} from './PickupLinesEditor';
import { formatItemMeasure, InfoRow, PriorityBadge } from './taskCardParts';

function onSiteItemMeasure(
  item: OnSiteTaskItem,
  t: (key: string, params?: Record<string, string | number>) => string,
) {
  const unitType = item.service?.unitType ?? item.unitType;
  if (unitType === 'sq_meter') {
    return (
      formatSqMeterLabel({
        width: item.width,
        length: item.length,
        area: item.area,
      }) || t('tasks.fields.measurePending')
    );
  }
  return formatItemMeasure(
    {
      ...item,
      unitType,
      serviceName: item.service?.name ?? item.serviceName,
    },
    t,
  );
}

function onSiteItemPriceLine(item: OnSiteTaskItem) {
  if (!item.unitPrice) return null;
  const unit = item.service?.unitType ?? item.unitType;
  const price = formatMoney(item.unitPrice);
  if (unit === 'sq_meter') return `${price} / m²`;
  if (unit === 'kg') return `${price} / kg`;
  if (unit === 'piece') return `${price} / dona`;
  return price;
}

function onSiteItemLineTotal(item: OnSiteTaskItem): number | null {
  const unitPrice = Number(item.unitPrice);
  if (!Number.isFinite(unitPrice) || unitPrice < 0) return null;
  const unit = item.service?.unitType ?? item.unitType;
  if (unit === 'sq_meter' || unit === 'kg') {
    const qty = Number(item.area);
    if (!Number.isFinite(qty) || qty <= 0) return null;
    return unitPrice * qty;
  }
  const qty = Math.max(1, Number(item.quantity) || 1);
  return unitPrice * qty;
}

function shareToPercent(share?: string | null): number {
  if (share == null || share === '') return 0;
  const n = Number(share);
  if (Number.isNaN(n)) return 0;
  return n <= 1 ? Math.round(n * 1000) / 10 : Math.round(n * 10) / 10;
}

export function OnSiteTaskCard({
  task,
  stage,
}: {
  task: OnSiteTask;
  stage: string;
}) {
  const { t } = useTranslation();
  const { formatDateTime } = useFormatDate();
  const user = useAuthStore((s) => s.user);
  const claim = useClaimOnSite();
  const enRoute = useConfirmOnSiteEnRoute();
  const startWork = useStartOnSiteWork();
  const joinOnSite = useJoinOnSite();
  const approveOnSite = useApproveOnSiteWasher();
  const rejectOnSite = useRejectOnSiteWasher();
  const setOnSiteWashers = useSetOnSiteWashers();
  const complete = useCompleteOnSite();
  const correctItem = useCorrectOrderItem(task.id);
  const { data: formData } = useOrderFormData();
  const [lines, setLines] = useState<PickupLine[]>([createPickupLine()]);
  const [startOpen, setStartOpen] = useState(false);
  const [paymentOpen, setPaymentOpen] = useState(false);
  const [manageOpen, setManageOpen] = useState(false);
  const [confirmJoin, setConfirmJoin] = useState(false);
  const [startHelpers, setStartHelpers] = useState<string[]>([]);
  const [startPercents, setStartPercents] = useState<PercentMap>({});
  const [manageSelection, setManageSelection] = useState<string[]>([]);
  const [managePercents, setManagePercents] = useState<PercentMap>({});
  const [editItem, setEditItem] = useState<OnSiteTaskItem | null>(null);
  const [editUnitPrice, setEditUnitPrice] = useState('');
  const [editWidth, setEditWidth] = useState('');
  const [editLength, setEditLength] = useState('');

  const washers = task.washers ?? [];
  const pendingWashers = task.pendingWashers ?? [];
  const isLead = Boolean(task.isLead);
  const isMyWash = Boolean(task.isMyWash);
  const isMyPending = Boolean(task.isMyPending);
  const canComplete = stage === 'working' && (isLead || isMyWash);
  const canEditItems = stage === 'working' && (isLead || isMyWash);
  const canManage = stage === 'working' && isLead;

  const helperOptions = useMemo(
    () =>
      (formData?.onSiteWashers ?? []).map((w) => ({
        value: w.id,
        label: w.fullName,
      })),
    [formData?.onSiteWashers],
  );

  const startTeamIds = useMemo(() => {
    const leadId = user?.id ?? task.onSiteWasherId ?? '';
    return leadId ? [leadId, ...startHelpers.filter((id) => id !== leadId)] : startHelpers;
  }, [user?.id, task.onSiteWasherId, startHelpers]);

  const startRows = useMemo(
    () =>
      startTeamIds.map((id) => ({
        workerId: id,
        fullName:
          id === user?.id
            ? user.fullName
            : (formData?.onSiteWashers?.find((w) => w.id === id)?.fullName ?? id),
        isLead: id === (user?.id ?? task.onSiteWasherId),
      })),
    [startTeamIds, user, formData?.onSiteWashers, task.onSiteWasherId],
  );

  const startSharesOk =
    startHelpers.length === 0 ||
    sharesSumOk(percentSum(startTeamIds, startPercents));

  useEffect(() => {
    if (startHelpers.length === 0) {
      setStartPercents({});
      return;
    }
    setStartPercents(equalPercents(startTeamIds));
    // startTeamIds lead + helpers — helpers o‘zgaganda tenglashtiramiz
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [startHelpers.join('|')]);

  useEffect(() => {
    if (!manageOpen) return;
    const activeIds = washers.map((w) => w.workerId);
    const helpers = activeIds.filter((id) => id !== task.onSiteWasherId);
    setManageSelection(helpers);
    const allIds = task.onSiteWasherId
      ? [task.onSiteWasherId, ...helpers.filter((id) => id !== task.onSiteWasherId)]
      : helpers;
    const map: PercentMap = {};
    for (const id of allIds) {
      const row = washers.find((w) => w.workerId === id);
      map[id] = shareToPercent(row?.share);
    }
    const sum = Object.values(map).reduce((a, b) => a + b, 0);
    setManagePercents(
      allIds.length === 0 || Math.abs(sum - 100) > 0.5
        ? equalPercents(allIds)
        : map,
    );
  }, [manageOpen, washers, task.onSiteWasherId]);

  const manageTeamIds = useMemo(() => {
    const leadId = task.onSiteWasherId ?? '';
    return leadId
      ? [leadId, ...manageSelection.filter((id) => id !== leadId)]
      : manageSelection;
  }, [task.onSiteWasherId, manageSelection]);

  const manageRows = useMemo(
    () =>
      manageTeamIds.map((id) => ({
        workerId: id,
        fullName:
          washers.find((w) => w.workerId === id)?.workerName ||
          formData?.onSiteWashers?.find((w) => w.id === id)?.fullName ||
          id,
        isLead: id === task.onSiteWasherId,
      })),
    [manageTeamIds, washers, formData?.onSiteWashers, task.onSiteWasherId],
  );

  const manageSharesOk = sharesSumOk(percentSum(manageTeamIds, managePercents));

  const remaining = Math.max(
    0,
    Number(task.totalAmount ?? 0) -
      Number(task.paidAmount ?? 0) -
      Number(task.waivedAmount ?? 0),
  );
  const waiverSettings = useWaiverSettings();
  const paymentSchema = useMemo(
    () => makeCompletePaymentSchema(waiverSettings.commentThreshold),
    [waiverSettings.commentThreshold],
  );
  const paymentForm = useForm<CompletePaymentFormData>({
    resolver: zodResolver(paymentSchema),
    defaultValues: {
      lines: [],
      debtDueAt: '',
      waiveAmount: '',
      waiveReason: '',
    },
  });

  useEffect(() => {
    if (!paymentOpen) return;
    paymentForm.reset({
      lines:
        remaining > 0
          ? [{ paymentMethod: 'cash', amount: String(remaining), receiptUrl: null }]
          : [],
      debtDueAt: '',
      waiveAmount: '',
      waiveReason: '',
    });
  }, [paymentOpen, remaining, paymentForm]);

  const submitStart = async () => {
    const payload = buildPickupPayload(lines);
    if (!payload.length || !startSharesOk) return;
    await startWork.mutateAsync({
      orderId: task.id,
      lines: payload,
      additionalWasherIds: startHelpers.length ? startHelpers : undefined,
      shares:
        startHelpers.length > 0
          ? toSharePayload(startTeamIds, startPercents)
          : undefined,
    });
    setStartOpen(false);
    setStartHelpers([]);
  };

  const submitManage = async () => {
    if (!manageSharesOk) return;
    await setOnSiteWashers.mutateAsync({
      orderId: task.id,
      washerIds: manageTeamIds,
      shares: toSharePayload(manageTeamIds, managePercents),
    });
    setManageOpen(false);
  };

  const submitPayment = paymentForm.handleSubmit(async (data) => {
    await complete.mutateAsync({ orderId: task.id, payment: data });
    setPaymentOpen(false);
  });

  const openEditItem = (item: OnSiteTaskItem) => {
    setEditItem(item);
    setEditUnitPrice(item.unitPrice ?? item.service?.pricePerUnit ?? '');
    setEditWidth(item.width ?? '');
    setEditLength(item.length ?? '');
  };

  const submitEditItem = async () => {
    if (!editItem) return;
    const isSq = editItem.service?.unitType === 'sq_meter';
    await correctItem.mutateAsync({
      itemId: editItem.id,
      unitPrice:
        editUnitPrice !== '' && Number.isFinite(Number(editUnitPrice))
          ? Number(editUnitPrice)
          : undefined,
      width: isSq && editWidth ? Number(editWidth) : undefined,
      length: isSq && editLength ? Number(editLength) : undefined,
      note: 'Joyida yuvuvchi tahrirladi',
    });
    setEditItem(null);
  };

  const stageLabels: Record<string, string> = {
    pool: t('tasks.onSite.stages.pool'),
    assigned: t('tasks.onSite.stages.assigned'),
    en_route: t('tasks.onSite.stages.en_route'),
    working: t('tasks.onSite.stages.working'),
    done: t('tasks.onSite.stages.done'),
  };

  const washersLabel =
    washers.length > 1
      ? t('tasks.washers.countLabel', { count: washers.length })
      : t('orderDetail.fields.washer');

  const washersValue = washers
    .map((w) => {
      const pct = shareToPercent(w.share);
      const name = w.isLead
        ? `${w.workerName} (${t('tasks.washers.lead')})`
        : w.workerName;
      return `${name} ${pct}%`;
    })
    .join(', ');

  const mySharePct = (() => {
    const mine = washers.find((w) => w.workerId === user?.id);
    return mine ? shareToPercent(mine.share) : 0;
  })();

  return (
    <>
      <Card
        className={orderCardHighlightClass({
          priority: task.priority,
          status: task.status,
        })}
      >
        <CardHeader className="space-y-3 pb-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <CardTitle className="text-base">
              #{task.orderNumber} — {task.customer?.fullName ?? '—'}
            </CardTitle>
            <div className="flex flex-wrap items-center gap-2">
              {(task.onSiteScheduledAt ?? task.pickupScheduledAt) &&
                stage !== 'done' &&
                stage !== 'working' && (
                  <TimeCountdownBadge
                    targetAt={
                      (task.onSiteScheduledAt ?? task.pickupScheduledAt)!
                    }
                  />
                )}
              <PriorityBadge priority={task.priority} />
              <StatusBadge status={stage} labels={stageLabels} />
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <Phone className="size-3.5 shrink-0" />
              {task.customer?.phoneNumber ? (
                <a
                  href={`tel:${task.customer.phoneNumber}`}
                  className="text-primary hover:underline"
                >
                  {formatPhoneOrDash(task.customer.phoneNumber)}
                </a>
              ) : (
                formatPhoneOrDash(null)
              )}
            </div>
            <CustomerLocationLinks
              address={task.customer?.address}
              locationLat={task.customer?.locationLat}
              locationLng={task.customer?.locationLng}
              prominent
            />
          </div>

          {task.notes && (
            <InfoRow
              icon={StickyNote}
              label={t('common.fields.notes')}
              value={task.notes}
            />
          )}
          {(task.onSiteNote || task.driverNote) && (
            <InfoRow
              icon={StickyNote}
              label={t('createOrder.fields.onSiteNote')}
              value={(task.onSiteNote || task.driverNote)!}
            />
          )}
          {(task.onSiteScheduledAt || task.pickupScheduledAt) && (
            <InfoRow
              icon={Calendar}
              label={t('tasks.fields.visitAt')}
              value={formatDateTime(
                (task.onSiteScheduledAt || task.pickupScheduledAt)!,
              )}
            />
          )}
          {stage === 'working' && remaining > 0 && (
            <InfoRow
              icon={Banknote}
              label={t('tasks.onSite.amountDue')}
              value={formatMoney(remaining)}
            />
          )}
          {washers.length > 0 && (
            <>
              <InfoRow icon={Droplets} label={washersLabel} value={washersValue} />
              {mySharePct > 0 && mySharePct < 100 && (
                <InfoRow
                  icon={Percent}
                  label={t('tasks.washers.myShare')}
                  value={`${mySharePct}%`}
                />
              )}
            </>
          )}

          {task.items.length > 0 && (
            <div className="rounded-lg border bg-muted/30 p-3">
              <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                {t('tasks.fields.items')} ({task.items.length})
              </p>
              <ul className="space-y-2">
                {task.items.map((item) => {
                  const measure = onSiteItemMeasure(item, t);
                  const priceLine = onSiteItemPriceLine(item);
                  const lineTotal = onSiteItemLineTotal(item);
                  return (
                    <li
                      key={item.id}
                      className="flex flex-wrap items-center justify-between gap-2 text-sm"
                    >
                      <span>
                        <span className="font-mono text-xs text-muted-foreground">
                          {item.shortId}
                        </span>
                        {' · '}
                        {item.service?.name ?? item.serviceName ?? '—'}
                        {' · '}
                        <span className="text-muted-foreground">
                          {[measure, priceLine].filter(Boolean).join(' · ')}
                        </span>
                      </span>
                      <span className="flex items-center gap-1.5">
                        {lineTotal != null && (
                          <span className="font-medium tabular-nums">
                            {formatMoney(lineTotal)}
                          </span>
                        )}
                        {canEditItems && (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => openEditItem(item)}
                          >
                            <Pencil className="size-3.5" />
                            {t('common.actions.edit')}
                          </Button>
                        )}
                      </span>
                    </li>
                  );
                })}
              </ul>
              <div className="mt-2 border-t pt-2 text-right text-sm font-medium">
                {formatMoney(task.totalAmount ?? 0)}
              </div>
            </div>
          )}
        </CardHeader>

        <CardContent className="space-y-3">
          {canManage && pendingWashers.length > 0 && (
            <div className="space-y-2 rounded-lg border border-amber-200 bg-amber-50 p-2.5 dark:border-amber-800/50 dark:bg-amber-950/20">
              <p className="text-xs font-medium text-amber-700 dark:text-amber-400">
                {t('tasks.washers.pendingRequests')}
              </p>
              {pendingWashers.map((w) => (
                <div
                  key={w.workerId}
                  className="flex items-center justify-between gap-2"
                >
                  <span className="text-sm">{w.workerName}</span>
                  <div className="flex gap-1.5">
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-7 px-2"
                      onClick={() =>
                        approveOnSite.mutate({
                          orderId: task.id,
                          workerId: w.workerId,
                        })
                      }
                      disabled={approveOnSite.isPending}
                    >
                      {t('tasks.washers.approve')}
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="h-7 px-2 text-destructive"
                      onClick={() =>
                        rejectOnSite.mutate({
                          orderId: task.id,
                          workerId: w.workerId,
                        })
                      }
                      disabled={rejectOnSite.isPending}
                    >
                      {t('tasks.washers.reject')}
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="flex flex-wrap gap-2">
            {stage === 'pool' && (
              <Button
                size="sm"
                onClick={() => claim.mutate(task.id)}
                disabled={claim.isPending}
              >
                <WashingMachine className="size-4" />
                {t('tasks.onSite.actions.claim')}
              </Button>
            )}
            {(stage === 'pool' || stage === 'assigned') && (
              <Button
                size="sm"
                variant={stage === 'pool' ? 'outline' : 'default'}
                onClick={() => enRoute.mutate(task.id)}
                disabled={enRoute.isPending}
              >
                <Route className="size-4" />
                {t('tasks.onSite.actions.enRoute')}
              </Button>
            )}
            {stage === 'en_route' && (
              <Button size="sm" onClick={() => setStartOpen(true)}>
                <Play className="size-4" />
                {t('tasks.onSite.actions.startWork')}
              </Button>
            )}
            {stage === 'working' && canComplete && (
              <>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => complete.mutate({ orderId: task.id })}
                  disabled={complete.isPending}
                >
                  <CheckCircle2 className="size-4" />
                  {t('tasks.onSite.actions.completeWithoutPayment')}
                </Button>
                <Button size="sm" onClick={() => setPaymentOpen(true)}>
                  <Banknote className="size-4" />
                  {t('tasks.onSite.actions.completeWithPayment')}
                </Button>
                {canManage && (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => setManageOpen(true)}
                  >
                    {t('tasks.washers.edit')}
                  </Button>
                )}
              </>
            )}
          </div>

          {stage === 'working' && !isMyWash && !isLead && (
            isMyPending ? (
              <p className="text-sm font-medium text-amber-600 dark:text-amber-400">
                {t('tasks.washers.requestPending')}
              </p>
            ) : (
              <div className="space-y-2">
                <p className="text-sm text-muted-foreground">
                  {t('tasks.onSite.joinHint')}
                </p>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setConfirmJoin(true)}
                  disabled={joinOnSite.isPending}
                >
                  {t('tasks.onSite.actions.join')}
                </Button>
              </div>
            )
          )}
        </CardContent>
      </Card>

      <Dialog
        open={startOpen}
        onOpenChange={(open) => {
          setStartOpen(open);
          if (!open) setStartHelpers([]);
        }}
      >
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>{t('tasks.onSite.startDialog.title')}</DialogTitle>
            <DialogDescription>
              {t('tasks.onSite.startDialog.description')}
            </DialogDescription>
          </DialogHeader>
          <DialogBody className="space-y-4">
            <PickupLinesEditor
              lines={lines}
              services={formData?.services ?? []}
              onChange={setLines}
              variant="on_site"
            />
            {helperOptions.length > 0 && (
              <div className="space-y-1.5">
                <p className="text-xs text-muted-foreground">
                  {t('tasks.washers.assignHelpers')}
                </p>
                <SearchableMultiSelect
                  values={startHelpers}
                  onValuesChange={setStartHelpers}
                  options={helperOptions}
                  placeholder={t('tasks.washers.selectPlaceholder')}
                  searchPlaceholder={t('common.search.placeholder')}
                  emptyMessage={t('common.search.noResults')}
                />
              </div>
            )}
            {startHelpers.length > 0 && (
              <TeamShareFields
                kind="washer"
                rows={startRows}
                percents={startPercents}
                onPercentsChange={setStartPercents}
                onEqualize={() => setStartPercents(equalPercents(startTeamIds))}
              />
            )}
          </DialogBody>
          <DialogFooter>
            <Button variant="outline" onClick={() => setStartOpen(false)}>
              {t('common.actions.cancel')}
            </Button>
            <Button
              onClick={submitStart}
              disabled={
                startWork.isPending ||
                buildPickupPayload(lines).length === 0 ||
                !startSharesOk
              }
            >
              {t('tasks.onSite.actions.startWork')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={manageOpen} onOpenChange={setManageOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              #{task.orderNumber} — {t('tasks.washers.editTitle')}
            </DialogTitle>
            <DialogDescription>{t('tasks.washers.editDesc')}</DialogDescription>
          </DialogHeader>
          <DialogBody className="space-y-4">
            {helperOptions.length > 0 && (
              <div className="space-y-1.5">
                <p className="text-xs text-muted-foreground">
                  {t('tasks.washers.assignHelpers')}
                </p>
                <SearchableMultiSelect
                  values={manageSelection}
                  onValuesChange={setManageSelection}
                  options={helperOptions}
                  placeholder={t('tasks.washers.selectPlaceholder')}
                  searchPlaceholder={t('common.search.placeholder')}
                  emptyMessage={t('common.search.noResults')}
                />
              </div>
            )}
            <TeamShareFields
              kind="washer"
              rows={manageRows}
              percents={managePercents}
              onPercentsChange={setManagePercents}
              onEqualize={() =>
                setManagePercents(equalPercents(manageTeamIds))
              }
            />
          </DialogBody>
          <DialogFooter>
            <Button variant="outline" onClick={() => setManageOpen(false)}>
              {t('common.actions.cancel')}
            </Button>
            <Button
              onClick={submitManage}
              disabled={setOnSiteWashers.isPending || !manageSharesOk}
            >
              {t('common.actions.save')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={paymentOpen} onOpenChange={setPaymentOpen}>
        <DialogContent className="max-w-xl">
          <DialogHeader>
            <DialogTitle>{t('tasks.onSite.paymentDialog.title')}</DialogTitle>
            <DialogDescription>
              {t('tasks.onSite.paymentDialog.description', {
                amount: formatMoney(remaining),
              })}
            </DialogDescription>
          </DialogHeader>
          <FormProvider {...paymentForm}>
            <DialogBody className="space-y-3">
              <TenderLinesInput
                value={paymentForm.watch('lines') ?? []}
                onChange={(next) =>
                  paymentForm.setValue('lines', next, { shouldValidate: true })
                }
                remaining={remaining}
                disabled={complete.isPending}
              />
              {(() => {
                const sumLines = (paymentForm.watch('lines') ?? []).reduce(
                  (s, l) => s + (Number(l.amount) || 0),
                  0,
                );
                const leftover = Math.max(0, remaining - sumLines);
                const netDebt = Math.max(
                  0,
                  leftover - (Number(paymentForm.watch('waiveAmount')) || 0),
                );
                if (leftover <= 0) return null;
                return (
                  <>
                    <WaiverFields maxWaivable={leftover} />
                    {netDebt > 0 && (
                      <div className="space-y-1">
                        <label className="text-xs text-muted-foreground">
                          {t('orderDetail.paymentDialog.dueDateLabel')}
                        </label>
                        <input
                          type="datetime-local"
                          value={paymentForm.watch('debtDueAt') ?? ''}
                          onChange={(e) =>
                            paymentForm.setValue('debtDueAt', e.target.value)
                          }
                          className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
                        />
                      </div>
                    )}
                  </>
                );
              })()}
              <p className="text-xs text-muted-foreground">
                {t('tasks.onSite.cashHandoverHint')}
              </p>
            </DialogBody>
          </FormProvider>
          <DialogFooter>
            <Button variant="outline" onClick={() => setPaymentOpen(false)}>
              {t('common.actions.cancel')}
            </Button>
            <Button onClick={submitPayment} disabled={complete.isPending}>
              {t('tasks.onSite.actions.complete')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={!!editItem}
        onOpenChange={(open) => {
          if (!open) setEditItem(null);
        }}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{t('tasks.onSite.editItem.title')}</DialogTitle>
            <DialogDescription>
              {t('tasks.onSite.editItem.description', {
                name: editItem?.service?.name ?? editItem?.shortId ?? '',
              })}
            </DialogDescription>
          </DialogHeader>
          <DialogBody className="space-y-3">
            <div className="space-y-1.5">
              <Label>{t('createOrder.item.unitPrice')}</Label>
              <MoneyInput value={editUnitPrice} onChange={setEditUnitPrice} />
            </div>
            {editItem?.service?.unitType === 'sq_meter' && (
              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1.5">
                  <Label>{t('createOrder.fields.width')}</Label>
                  <MoneyInput value={editWidth} onChange={setEditWidth} />
                </div>
                <div className="space-y-1.5">
                  <Label>{t('createOrder.fields.length')}</Label>
                  <MoneyInput value={editLength} onChange={setEditLength} />
                </div>
              </div>
            )}
          </DialogBody>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditItem(null)}>
              {t('common.actions.cancel')}
            </Button>
            <Button
              onClick={submitEditItem}
              disabled={correctItem.isPending || editUnitPrice === ''}
            >
              {t('common.actions.save')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={confirmJoin}
        onOpenChange={setConfirmJoin}
        title={t('tasks.onSite.joinTitle')}
        description={t('tasks.onSite.joinDesc')}
        onConfirm={() => {
          joinOnSite.mutate(task.id);
          setConfirmJoin(false);
        }}
        isLoading={joinOnSite.isPending}
        confirmLabel={t('common.actions.confirm')}
        confirmVariant="default"
      />
    </>
  );
}
