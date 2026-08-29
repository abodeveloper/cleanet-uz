import { useEffect, useMemo, useState } from "react";
import { FormProvider, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  Banknote,
  Calendar,
  CheckCircle2,
  Droplets,
  Pencil,
  Percent,
  Play,
  Route,
  StickyNote,
  ClipboardList,
  WashingMachine,
} from "lucide-react";
import { useOnValueChange } from "@/hooks/useOnValueChange";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { StatusBadge } from "@/components/ui/badge";
import { Label } from "@/components/ui/label";
import { MoneyInput } from "@/components/ui/money-input";
import { SearchableMultiSelect } from "@/components/ui/searchable-multi-select";
import { TimeCountdownBadge, ConfirmDialog } from "@/components/common";
import { CustomerLocationLinks } from "@/components/customers/CustomerLocationLinks";
import { OrderHighlightStrip } from "@/components/orders/OrderHighlightStrip";
import { TeamShareList } from "@/components/orders/TeamShareList";
import { PaymentCollectFields } from "@/components/orders/PaymentCollectFields";
import { TeamShareFields } from "@/components/orders/TeamShareFields";
import {
  equalPercents,
  sharesSumOk,
  percentSum,
  toSharePayload,
  type PercentMap,
} from "@/components/orders/team-shares";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  formatMoney,
  formatSqMeterLabel,
  orderCardHighlightClass,
} from "@/lib/utils";
import { useFormatDate, useTranslation } from "@/i18n";
import { useWaiverSettings } from "@/modules/companies";
import { useAuthStore } from "@/stores/auth-store";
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
  formatShortId,
} from "@/modules/orders";
import { PickupLinesEditor } from "./PickupLinesEditor";
import {
  buildPickupPayload,
  createPickupLine,
  type PickupLine,
} from "./pickup-lines";
import {
  InfoRow,
  InfoPanel,
  PriorityBadge,
  TaskCardOrderRef,
  TaskCardPhoneRow,
} from "./taskCardParts";
import { formatItemMeasure } from "./task-card.utils";
import { mobileActionRowClass } from "@/components/common/mobile-actions";

function onSiteItemMeasure(
  item: OnSiteTaskItem,
  t: (key: string, params?: Record<string, string | number>) => string,
) {
  const unitType = item.service?.unitType ?? item.unitType;
  if (unitType === "sq_meter") {
    return (
      formatSqMeterLabel({
        width: item.width,
        length: item.length,
        area: item.area,
      }) || t("tasks.fields.measurePending")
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
  if (unit === "sq_meter") return `${price} / m²`;
  if (unit === "kg") return `${price} / kg`;
  if (unit === "piece") return `${price} / dona`;
  return price;
}

function onSiteItemLineTotal(item: OnSiteTaskItem): number | null {
  const unitPrice = Number(item.unitPrice);
  if (!Number.isFinite(unitPrice) || unitPrice < 0) return null;
  const unit = item.service?.unitType ?? item.unitType;
  if (unit === "sq_meter" || unit === "kg") {
    const qty = Number(item.area);
    if (!Number.isFinite(qty) || qty <= 0) return null;
    return unitPrice * qty;
  }
  const qty = Math.max(1, Number(item.quantity) || 1);
  return unitPrice * qty;
}

function shareToPercent(share?: string | null): number {
  if (share == null || share === "") return 0;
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
  const [confirmClaim, setConfirmClaim] = useState(false);
  const [confirmEnRoute, setConfirmEnRoute] = useState(false);
  const [confirmComplete, setConfirmComplete] = useState(false);
  const [startHelpers, setStartHelpers] = useState<string[]>([]);
  const [startPercents, setStartPercents] = useState<PercentMap>({});
  const [manageSelection, setManageSelection] = useState<string[]>([]);
  const [managePercents, setManagePercents] = useState<PercentMap>({});
  const [editItem, setEditItem] = useState<OnSiteTaskItem | null>(null);
  const [editUnitPrice, setEditUnitPrice] = useState("");
  const [editWidth, setEditWidth] = useState("");
  const [editLength, setEditLength] = useState("");

  const washers = useMemo(() => task.washers ?? [], [task.washers]);
  const pendingWashers = useMemo(
    () => task.pendingWashers ?? [],
    [task.pendingWashers],
  );
  const isLead = Boolean(task.isLead);
  const isMyWash = Boolean(task.isMyWash);
  const isMyPending = Boolean(task.isMyPending);
  const canComplete = stage === "working" && (isLead || isMyWash);
  const canEditItems = stage === "working" && (isLead || isMyWash);
  const canManage = stage === "working" && isLead;

  const helperOptions = useMemo(
    () =>
      (formData?.onSiteWashers ?? []).map((w) => ({
        value: w.id,
        label: w.fullName,
      })),
    [formData?.onSiteWashers],
  );

  const startTeamIds = useMemo(() => {
    const leadId = user?.id ?? task.onSiteWasherId ?? "";
    return leadId
      ? [leadId, ...startHelpers.filter((id) => id !== leadId)]
      : startHelpers;
  }, [user?.id, task.onSiteWasherId, startHelpers]);

  const startRows = useMemo(
    () =>
      startTeamIds.map((id) => ({
        workerId: id,
        fullName:
          id === user?.id
            ? user.fullName
            : (formData?.onSiteWashers?.find((w) => w.id === id)?.fullName ??
              id),
        isLead: id === (user?.id ?? task.onSiteWasherId),
      })),
    [startTeamIds, user, formData?.onSiteWashers, task.onSiteWasherId],
  );

  const startSharesOk =
    startHelpers.length === 0 ||
    sharesSumOk(percentSum(startTeamIds, startPercents));

  // Yordamchilar ro'yxati o'zgarganda ulushlar tengdan boshlanadi.
  useOnValueChange(startHelpers.join("|"), () => {
    setStartPercents(
      startHelpers.length === 0 ? {} : equalPercents(startTeamIds),
    );
  });

  // Boshqaruv dialogi ochilganda jamoa va ulushlar serverdagi holatdan olinadi.
  useOnValueChange(manageOpen, (isOpen) => {
    if (!isOpen) return;
    const activeIds = washers.map((w) => w.workerId);
    const helpers = activeIds.filter((id) => id !== task.onSiteWasherId);
    setManageSelection(helpers);
    const allIds = task.onSiteWasherId
      ? [
          task.onSiteWasherId,
          ...helpers.filter((id) => id !== task.onSiteWasherId),
        ]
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
  });

  const manageTeamIds = useMemo(() => {
    const leadId = task.onSiteWasherId ?? "";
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
      debtDueAt: "",
      waiveAmount: "",
      waiveReason: "",
    },
  });

  useEffect(() => {
    if (!paymentOpen) return;
    paymentForm.reset({
      lines:
        remaining > 0
          ? [
              {
                paymentMethod: "cash",
                amount: String(remaining),
                receiptUrl: null,
              },
            ]
          : [],
      debtDueAt: "",
      waiveAmount: "",
      waiveReason: "",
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
    setEditUnitPrice(item.unitPrice ?? item.service?.pricePerUnit ?? "");
    setEditWidth(item.width ?? "");
    setEditLength(item.length ?? "");
  };

  const submitEditItem = async () => {
    if (!editItem) return;
    const isSq = editItem.service?.unitType === "sq_meter";
    await correctItem.mutateAsync({
      itemId: editItem.id,
      unitPrice:
        editUnitPrice !== "" && Number.isFinite(Number(editUnitPrice))
          ? Number(editUnitPrice)
          : undefined,
      width: isSq && editWidth ? Number(editWidth) : undefined,
      length: isSq && editLength ? Number(editLength) : undefined,
      note: "Joyida yuvuvchi tahrirladi",
    });
    setEditItem(null);
  };

  const stageLabels: Record<string, string> = {
    pool: t("tasks.onSite.stages.pool"),
    assigned: t("tasks.onSite.stages.assigned"),
    en_route: t("tasks.onSite.stages.en_route"),
    working: t("tasks.onSite.stages.working"),
    done: t("tasks.onSite.stages.done"),
  };

  const washersLabel =
    washers.length > 1
      ? t("tasks.washers.countLabel", { count: washers.length })
      : t("orderDetail.fields.washer");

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
          <OrderHighlightStrip
            priority={task.priority}
            status={task.status}
            priorityReason={task.priorityReason}
          />
          <div className="flex flex-wrap items-center justify-between gap-2">
            <CardTitle className="text-base font-normal">
              <TaskCardOrderRef
                orderNumber={task.orderNumber}
                customerName={task.customer?.fullName ?? "—"}
                orderHref={`/orders/${task.id}`}
              />
            </CardTitle>
            <div className="flex flex-wrap items-center gap-2">
              {(task.onSiteScheduledAt ?? task.pickupScheduledAt) &&
                stage !== "done" &&
                stage !== "working" && (
                  <TimeCountdownBadge
                    targetAt={
                      (task.onSiteScheduledAt ?? task.pickupScheduledAt)!
                    }
                  />
                )}
              <PriorityBadge priority={task.priority} status={task.status} />
              <StatusBadge status={stage} labels={stageLabels} />
            </div>
          </div>

          <div className="space-y-2">
            <TaskCardPhoneRow phone={task.customer?.phoneNumber} />
            <CustomerLocationLinks
              address={task.customer?.address}
              locationLat={task.customer?.locationLat}
              locationLng={task.customer?.locationLng}
              prominent
            />
          </div>

          <InfoPanel>
            {task.notes && (
              <InfoRow
                icon={StickyNote}
                iconTone="neutral"
                label={t("common.fields.notes")}
                value={task.notes}
              />
            )}
            {(task.onSiteNote || task.driverNote) && (
              <InfoRow
                icon={ClipboardList}
                iconTone="amber"
                label={t("createOrder.fields.onSiteNote")}
                value={(task.onSiteNote || task.driverNote)!}
              />
            )}
            {(task.onSiteScheduledAt || task.pickupScheduledAt) && (
              <InfoRow
                icon={Calendar}
                iconTone="green"
                label={t("tasks.fields.visitAt")}
                value={formatDateTime(
                  (task.onSiteScheduledAt || task.pickupScheduledAt)!,
                )}
              />
            )}
            {stage === "working" && remaining > 0 && (
              <InfoRow
                icon={Banknote}
                iconTone="amber"
                label={t("tasks.onSite.amountDue")}
                value={formatMoney(remaining)}
              />
            )}
            {washers.length > 0 && (
              <>
                <InfoRow
                  icon={Droplets}
                  iconTone="blue"
                  label={washersLabel}
                  value={<TeamShareList members={washers} />}
                />
                {mySharePct > 0 && mySharePct < 100 && (
                  <InfoRow
                    icon={Percent}
                    iconTone="purple"
                    label={t("tasks.washers.myShare")}
                    value={`${mySharePct}%`}
                  />
                )}
              </>
            )}
          </InfoPanel>

          {task.items.length > 0 && (
            <div className="rounded-lg border bg-muted/30 p-3">
              <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                {t("tasks.fields.items")} ({task.items.length})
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
                        <span className="whitespace-nowrap font-mono text-xs text-muted-foreground">
                          {formatShortId(item.shortId)}
                        </span>
                        {" · "}
                        {item.service?.name ?? item.serviceName ?? "—"}
                        {" · "}
                        <span className="text-muted-foreground">
                          {[measure, priceLine].filter(Boolean).join(" · ")}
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
                            {t("tasks.onSite.editItem.action")}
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
                {t("tasks.washers.pendingRequests")}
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
                      {t("tasks.washers.approve")}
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
                      {t("tasks.washers.reject")}
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className={mobileActionRowClass}>
            {stage === "pool" && (
              <Button
                size="sm"
                onClick={() => setConfirmClaim(true)}
                disabled={claim.isPending}
              >
                <WashingMachine className="size-4" />
                {t("tasks.onSite.actions.claim")}
              </Button>
            )}
            {(stage === "pool" || stage === "assigned") && (
              <Button
                size="sm"
                variant={stage === "pool" ? "outline" : "default"}
                onClick={() => setConfirmEnRoute(true)}
                disabled={enRoute.isPending}
              >
                <Route className="size-4" />
                {t("tasks.onSite.actions.enRoute")}
              </Button>
            )}
            {stage === "en_route" && (
              <Button size="sm" onClick={() => setStartOpen(true)}>
                <Play className="size-4" />
                {t("tasks.onSite.actions.startWork")}
              </Button>
            )}
            {stage === "working" && canComplete && (
              <>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setConfirmComplete(true)}
                  disabled={complete.isPending}
                >
                  <CheckCircle2 className="size-4" />
                  {t("tasks.onSite.actions.completeWithoutPayment")}
                </Button>
                <Button size="sm" onClick={() => setPaymentOpen(true)}>
                  <Banknote className="size-4" />
                  {t("tasks.onSite.actions.completeWithPayment")}
                </Button>
                {canManage && (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => setManageOpen(true)}
                  >
                    {t("tasks.washers.edit")}
                  </Button>
                )}
              </>
            )}
          </div>

          {stage === "working" &&
            !isMyWash &&
            !isLead &&
            (isMyPending ? (
              <p className="text-sm font-medium text-amber-600 dark:text-amber-400">
                {t("tasks.washers.requestPending")}
              </p>
            ) : (
              <div className="space-y-2">
                <p className="text-sm text-muted-foreground">
                  {t("tasks.onSite.joinHint")}
                </p>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setConfirmJoin(true)}
                  disabled={joinOnSite.isPending}
                >
                  {t("tasks.onSite.actions.join")}
                </Button>
              </div>
            ))}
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
            <DialogTitle>{t("tasks.onSite.startDialog.title")}</DialogTitle>
            <DialogDescription>
              {t("tasks.onSite.startDialog.description")}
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
                  {t("tasks.washers.assignHelpers")}
                </p>
                <SearchableMultiSelect
                  values={startHelpers}
                  onValuesChange={setStartHelpers}
                  options={helperOptions}
                  placeholder={t("tasks.washers.selectPlaceholder")}
                  searchPlaceholder={t("common.search.placeholder")}
                  emptyMessage={t("common.search.noResults")}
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
              {t("common.actions.cancel")}
            </Button>
            <Button
              onClick={submitStart}
              disabled={
                startWork.isPending ||
                buildPickupPayload(lines).length === 0 ||
                !startSharesOk
              }
            >
              {t("tasks.onSite.actions.startWork")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={manageOpen} onOpenChange={setManageOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              #{task.orderNumber} — {t("tasks.washers.editTitle")}
            </DialogTitle>
            <DialogDescription>{t("tasks.washers.editDesc")}</DialogDescription>
          </DialogHeader>
          <DialogBody className="space-y-4">
            {helperOptions.length > 0 && (
              <div className="space-y-1.5">
                <p className="text-xs text-muted-foreground">
                  {t("tasks.washers.assignHelpers")}
                </p>
                <SearchableMultiSelect
                  values={manageSelection}
                  onValuesChange={setManageSelection}
                  options={helperOptions}
                  placeholder={t("tasks.washers.selectPlaceholder")}
                  searchPlaceholder={t("common.search.placeholder")}
                  emptyMessage={t("common.search.noResults")}
                />
              </div>
            )}
            <TeamShareFields
              kind="washer"
              rows={manageRows}
              percents={managePercents}
              onPercentsChange={setManagePercents}
              onEqualize={() => setManagePercents(equalPercents(manageTeamIds))}
            />
          </DialogBody>
          <DialogFooter>
            <Button variant="outline" onClick={() => setManageOpen(false)}>
              {t("common.actions.cancel")}
            </Button>
            <Button
              onClick={submitManage}
              disabled={setOnSiteWashers.isPending || !manageSharesOk}
            >
              {t("common.actions.save")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={paymentOpen} onOpenChange={setPaymentOpen}>
        <DialogContent className="max-w-xl">
          <DialogHeader>
            <DialogTitle>{t("tasks.onSite.paymentDialog.title")}</DialogTitle>
            <DialogDescription>
              {t("tasks.onSite.paymentDialog.description", {
                amount: formatMoney(remaining),
              })}
            </DialogDescription>
          </DialogHeader>
          <FormProvider {...paymentForm}>
            <DialogBody className="space-y-3">
              <PaymentCollectFields
                remaining={remaining}
                alreadyWaivedAmount={Number(task.waivedAmount ?? 0)}
                cashHandoverHint={t("tasks.onSite.cashHandoverHint")}
                sessionKey={paymentOpen}
                disabled={complete.isPending}
              />
            </DialogBody>
          </FormProvider>
          <DialogFooter>
            <Button variant="outline" onClick={() => setPaymentOpen(false)}>
              {t("common.actions.cancel")}
            </Button>
            <Button onClick={submitPayment} disabled={complete.isPending}>
              {t("tasks.onSite.actions.complete")}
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
            <DialogTitle>{t("tasks.onSite.editItem.title")}</DialogTitle>
            <DialogDescription>
              {t("tasks.onSite.editItem.description", {
                name: editItem?.service?.name ?? editItem?.shortId ?? "",
              })}
            </DialogDescription>
          </DialogHeader>
          <DialogBody className="space-y-3">
            <div className="space-y-1.5">
              <Label>{t("createOrder.item.unitPrice")}</Label>
              <MoneyInput value={editUnitPrice} onChange={setEditUnitPrice} />
            </div>
            {editItem?.service?.unitType === "sq_meter" && (
              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1.5">
                  <Label>{t("createOrder.fields.width")}</Label>
                  <MoneyInput value={editWidth} onChange={setEditWidth} />
                </div>
                <div className="space-y-1.5">
                  <Label>{t("createOrder.fields.length")}</Label>
                  <MoneyInput value={editLength} onChange={setEditLength} />
                </div>
              </div>
            )}
          </DialogBody>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditItem(null)}>
              {t("common.actions.cancel")}
            </Button>
            <Button
              onClick={submitEditItem}
              disabled={correctItem.isPending || editUnitPrice === ""}
            >
              {t("common.actions.save")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={confirmClaim}
        onOpenChange={setConfirmClaim}
        title={t("tasks.confirm.claimTitle")}
        description={t("tasks.confirm.claimDesc")}
        onConfirm={() => {
          claim.mutate(task.id);
          setConfirmClaim(false);
        }}
        isLoading={claim.isPending}
        confirmLabel={t("common.actions.confirm")}
        confirmVariant="default"
      />
      <ConfirmDialog
        open={confirmEnRoute}
        onOpenChange={setConfirmEnRoute}
        title={t("tasks.confirm.enRouteTitle")}
        description={t("tasks.confirm.enRouteDesc")}
        onConfirm={() => {
          enRoute.mutate(task.id);
          setConfirmEnRoute(false);
        }}
        isLoading={enRoute.isPending}
        confirmLabel={t("common.actions.confirm")}
        confirmVariant="default"
      />
      <ConfirmDialog
        open={confirmComplete}
        onOpenChange={setConfirmComplete}
        title={t("tasks.confirm.completeOnSiteTitle")}
        description={t("tasks.confirm.completeOnSiteDesc")}
        onConfirm={() => {
          complete.mutate({ orderId: task.id });
          setConfirmComplete(false);
        }}
        isLoading={complete.isPending}
        confirmLabel={t("tasks.onSite.actions.completeWithoutPayment")}
        confirmVariant="default"
      />
      <ConfirmDialog
        open={confirmJoin}
        onOpenChange={setConfirmJoin}
        title={t("tasks.onSite.joinTitle")}
        description={t("tasks.onSite.joinDesc")}
        onConfirm={() => {
          joinOnSite.mutate(task.id);
          setConfirmJoin(false);
        }}
        isLoading={joinOnSite.isPending}
        confirmLabel={t("common.actions.confirm")}
        confirmVariant="default"
      />
    </>
  );
}
