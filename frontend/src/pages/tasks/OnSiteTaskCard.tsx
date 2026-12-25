import { HandoverCheckFields } from "@/components/quality/HandoverCheckFields";
import { useHandoverCheck } from "@/components/quality/use-handover-check";
import { complaintPickItems } from "@/modules/quality-complaints";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { HintTooltip } from "@/components/common/HintTooltip";
import { FormProvider, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  Banknote,
  Calendar,
  Camera,
  CheckCircle2,
  Droplets,
  MapPin,
  Pencil,
  Percent,
  Plus,
  Route,
  StickyNote,
  ClipboardList,
  Undo2,
  WashingMachine,
  RefreshCw,
} from "lucide-react";
import { useOnValueChange } from "@/hooks/useOnValueChange";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { StatusBadge } from "@/components/ui/badge";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { MoneyInput } from "@/components/ui/money-input";
import { SearchableMultiSelect } from "@/components/ui/searchable-multi-select";
import {
  TimeCountdownBadge,
  ConfirmDialog,
  InfoCallout,
  MultiImageUpload,
} from "@/components/common";
import { CustomerLocationLinks } from "@/components/customers/CustomerLocationLinks";
import { OrderHighlightStrip } from "@/components/orders/OrderHighlightStrip";
import { DeadlineBadge } from "@/components/orders/DeadlineBadge";
import { TeamShareList } from "@/components/orders/TeamShareList";
import { PaymentCollectFields, defaultCollectTenderLines } from "@/components/orders/PaymentCollectFields";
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
  orderCardHighlightClass,
} from "@/lib/utils";
import { useFormatDate, useTranslation } from "@/i18n";
import { useCompanyBranding, useWaiverSettings } from "@/modules/companies";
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
  useReleaseOnSiteClaim,
  useUndoOnSiteEnRoute,
  useUndoOnSiteStartWork,
  useCorrectOrderItem,
  useJoinOnSite,
  useOrderFormData,
  useRejectOnSiteWasher,
  useSetOnSiteWashers,
  useAddOnSiteItems,
  useSetPickupItemEvidence,
  useStartOnSiteWork,
  useStartOnSiteRewashWork,
} from "@/modules/orders";
import { catalogForFulfillment } from "@/modules/services";
import { expectedMissing } from "@/modules/orders/utils/expected-items";
import { liveItems } from "@/modules/orders/utils/terminal-item";
import { PickupLinesEditor } from "./PickupLinesEditor";
import {
  buildPickupPayload,
  createPickupLine,
  type PickupLine,
} from "./pickup-lines";
import {
  InfoRow,
  InfoPanel,
  ExpectedItemsRow,
  ExpectedMissingNote,
  ReadyOrderItemsSummary,
  TaskCardNotice,
  TaskCardOrderRef,
  TaskCardPhoneRow,
  TaskCardPricingFooter,
} from "./taskCardParts";
import { TaskCardFooter, type TaskCardSecondaryAction } from "./TaskCardFooter";
import {
  defaultUnitPriceInput,
  isUnitPriceAboveAgreed,
  needsPhysicalMeasure,
} from "@/lib/order-pricing";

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
  const releaseClaim = useReleaseOnSiteClaim();
  const enRoute = useConfirmOnSiteEnRoute();
  const undoEnRoute = useUndoOnSiteEnRoute();
  const undoStartWork = useUndoOnSiteStartWork();
  const addItems = useAddOnSiteItems();
  const setPickupEvidence = useSetPickupItemEvidence();
  const startWork = useStartOnSiteWork();
  const startRewash = useStartOnSiteRewashWork();
  const joinOnSite = useJoinOnSite();
  const approveOnSite = useApproveOnSiteWasher();
  const rejectOnSite = useRejectOnSiteWasher();
  const setOnSiteWashers = useSetOnSiteWashers();
  const complete = useCompleteOnSite();
  const correctItem = useCorrectOrderItem(task.id);
  const { data: formData } = useOrderFormData();
  const catalogServices = useMemo(
    () => catalogForFulfillment(formData?.services ?? [], "on_site"),
    [formData?.services],
  );
  const [lines, setLines] = useState<PickupLine[]>([createPickupLine()]);
  const [addItemsOpen, setAddItemsOpen] = useState(false);
  const [addLines, setAddLines] = useState<PickupLine[]>([createPickupLine()]);
  const [evidenceItem, setEvidenceItem] = useState<OnSiteTaskItem | null>(null);
  const [defectPhotos, setDefectPhotos] = useState<string[]>([]);
  const [defectNote, setDefectNote] = useState("");
  const [paymentOpen, setPaymentOpen] = useState(false);
  const handover = useHandoverCheck(paymentOpen);
  const [manageOpen, setManageOpen] = useState(false);
  const [confirmJoin, setConfirmJoin] = useState(false);
  const [confirmClaim, setConfirmClaim] = useState(false);
  const [confirmEnRoute, setConfirmEnRoute] = useState(false);
  const [confirmArrive, setConfirmArrive] = useState(false);
  const [confirmRewash, setConfirmRewash] = useState(false);
  const [confirmReleaseClaim, setConfirmReleaseClaim] = useState(false);
  const [confirmUndoEnRoute, setConfirmUndoEnRoute] = useState(false);
  const [confirmUndoStartWork, setConfirmUndoStartWork] = useState(false);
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
  const isRewashVisit = task.items.some((item) => item.isRewash);
  const canComplete =
    stage === "working" &&
    (isLead || isMyWash) &&
    task.items.length > 0;
  const canEditItems = stage === "working" && (isLead || isMyWash);
  const canManage = stage === "working" && isLead && task.items.length > 0;
  const canReleaseClaim = stage === "assigned";
  const canUndoEnRoute = stage === "en_route";
  const canAddItems = stage === "working" && isLead && task.items.length > 0;
  const catalogingItems = stage === "working" && isLead && task.items.length === 0;
  const canUndoStartWork =
    stage === "working" && isLead && task.items.length === 0;

  const pricedItems = useMemo(
    () =>
      task.items.map((item) => ({
        id: item.id,
        shortId: item.shortId,
        itemStatus: item.itemStatus,
        serviceName: item.service?.name ?? item.serviceName ?? "—",
        serviceId: item.service?.id ?? item.serviceId,
        unitType: item.service?.unitType ?? item.unitType,
        servicePricePerUnit: item.service?.pricePerUnit ?? null,
        unitPrice: item.unitPrice,
        area: item.area,
        quantity: item.quantity,
        width: item.width,
        length: item.length,
        defectPhotos: item.defectPhotos,
        defectNote: item.defectNote,
      })),
    [task.items],
  );

  const hasPendingMeasure = useMemo(
    () =>
      task.items.some(
        (item) =>
          item.itemStatus !== "completed" &&
          needsPhysicalMeasure(
            item.service?.unitType ?? item.unitType,
            item.area,
          ),
      ),
    [task.items],
  );

  const helperOptions = useMemo(
    () =>
      (formData?.onSiteWashers ?? []).map((w) => ({
        value: w.id,
        label: w.fullName,
      })),
    [formData?.onSiteWashers],
  );

  const savePayload = buildPickupPayload(lines);
  const addPayload = buildPickupPayload(addLines);
  const savePriceOk = !lines.some((line) =>
    isUnitPriceAboveAgreed(
      line.unitPrice,
      line.serviceId,
      task.servicePriceOverrides,
    ),
  );
  const addPriceOk = !addLines.some((line) =>
    isUnitPriceAboveAgreed(
      line.unitPrice,
      line.serviceId,
      task.servicePriceOverrides,
    ),
  );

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
  const { data: branding } = useCompanyBranding();
  const onlineClick = Boolean(branding?.clickOnlineReady);
  const waiverSettings = useWaiverSettings();
  const paymentSchema = useMemo(
    () => makeCompletePaymentSchema(waiverSettings.autoLimit),
    [waiverSettings.autoLimit],
  );
  const paymentForm = useForm<CompletePaymentFormData>({
    resolver: zodResolver(paymentSchema),
    defaultValues: {
      lines: [],
      debtDueAt: "",
      waiveAmount: "",
      waiveReason: "",
      waiveType: undefined,
    },
  });

  useEffect(() => {
    if (!paymentOpen) return;
    paymentForm.reset({
      lines: defaultCollectTenderLines(remaining, onlineClick),
      debtDueAt: "",
      waiveAmount: "",
      waiveReason: "",
      waiveType: undefined,
    });
  }, [paymentOpen, remaining, paymentForm, onlineClick]);

  const submitSaveItems = async () => {
    if (!savePayload.length || !savePriceOk) return;
    await addItems.mutateAsync({ orderId: task.id, lines: savePayload });
    setLines([createPickupLine()]);
  };

  const submitAddItems = async () => {
    if (!addPayload.length || !addPriceOk) return;
    await addItems.mutateAsync({ orderId: task.id, lines: addPayload });
    setAddItemsOpen(false);
    setAddLines([createPickupLine()]);
  };

  const openEvidence = (item: OnSiteTaskItem) => {
    setEvidenceItem(item);
    setDefectPhotos(item.defectPhotos ?? []);
    setDefectNote(item.defectNote ?? "");
  };

  const saveEvidence = async () => {
    if (!evidenceItem) return;
    await setPickupEvidence.mutateAsync({
      itemId: evidenceItem.id,
      photos: defectPhotos,
      note: defectNote.trim() || undefined,
    });
    setEvidenceItem(null);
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
    if (!handover.guard()) return;
    await complete.mutateAsync({ orderId: task.id, payment: data });
    await handover.send(task.id);
    setPaymentOpen(false);
  });

  const openEditItem = (item: OnSiteTaskItem) => {
    setEditItem(item);
    setEditUnitPrice(
      item.unitPrice ||
        defaultUnitPriceInput(
          item.service?.id ?? item.serviceId,
          item.service?.pricePerUnit,
          task.servicePriceOverrides,
        ),
    );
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

  const secondaryActions: TaskCardSecondaryAction[] = [];
  if (canReleaseClaim) {
    secondaryActions.push({
      key: "release-claim",
      label: t("tasks.onSite.actions.releaseClaim"),
      icon: Undo2,
      destructive: true,
      onClick: () => setConfirmReleaseClaim(true),
      disabled: releaseClaim.isPending,
    });
  }
  if (canUndoEnRoute) {
    secondaryActions.push({
      key: "undo-en-route",
      label: t("tasks.onSite.actions.undoEnRoute"),
      icon: Undo2,
      destructive: true,
      onClick: () => setConfirmUndoEnRoute(true),
      disabled: undoEnRoute.isPending,
    });
  }
  if (canUndoStartWork) {
    secondaryActions.push({
      key: "undo-start-work",
      label: t("tasks.onSite.actions.undoStartWork"),
      icon: Undo2,
      destructive: true,
      onClick: () => setConfirmUndoStartWork(true),
      disabled: undoStartWork.isPending,
    });
  }
  if (canAddItems) {
    secondaryActions.push({
      key: "add-items",
      label: t("tasks.onSite.actions.addItems"),
      icon: Plus,
      onClick: () => {
        setAddLines([createPickupLine()]);
        setAddItemsOpen(true);
      },
      disabled: addItems.isPending,
    });
  }

  let primaryAction: ReactNode = null;
  if (stage === "pool") {
    primaryAction = (
      <>
        <Button
          size="sm"
          onClick={() => setConfirmClaim(true)}
          disabled={claim.isPending}
        >
          <WashingMachine className="size-4" />
          {t("tasks.onSite.actions.claim")}
        </Button>
        <Button
          size="sm"
          variant="outline"
          onClick={() => setConfirmEnRoute(true)}
          disabled={enRoute.isPending}
        >
          <Route className="size-4" />
          {t("tasks.onSite.actions.enRoute")}
        </Button>
      </>
    );
  } else if (stage === "assigned") {
    primaryAction = (
      <Button
        size="sm"
        onClick={() => setConfirmEnRoute(true)}
        disabled={enRoute.isPending}
      >
        <Route className="size-4" />
        {t("tasks.onSite.actions.enRoute")}
      </Button>
    );
  } else if (stage === "en_route") {
    primaryAction = isRewashVisit ? (
      <Button
        size="sm"
        onClick={() => setConfirmRewash(true)}
        disabled={startRewash.isPending}
      >
        <RefreshCw className="size-4" />
        {t("tasks.onSite.actions.startRewashWork")}
      </Button>
    ) : (
      <Button
        size="sm"
        onClick={() => setConfirmArrive(true)}
        disabled={startWork.isPending}
      >
        <MapPin className="size-4" />
        {t("tasks.onSite.actions.arrived")}
      </Button>
    );
  } else if (catalogingItems) {
    primaryAction = (
      <Button
        size="sm"
        onClick={() => void submitSaveItems()}
        disabled={
          addItems.isPending || savePayload.length === 0 || !savePriceOk
        }
      >
        <Plus className="size-4" />
        {t("tasks.actions.savePickupItems")}
      </Button>
    );
  } else if (stage === "working" && canComplete) {
    primaryAction = (
      <>
        <Button
          size="sm"
          onClick={() => setPaymentOpen(true)}
          disabled={complete.isPending || hasPendingMeasure}
          title={
            hasPendingMeasure
              ? t("tasks.onSite.actions.completeNeedsMeasure")
              : undefined
          }
        >
          <CheckCircle2 className="size-4" />
          {t("tasks.onSite.actions.complete")}
        </Button>
        {hasPendingMeasure ? (
          <InfoCallout tone="warning">
            {t("tasks.onSite.actions.completeNeedsMeasure")}
          </InfoCallout>
        ) : null}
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
    );
  }

  return (
    <>
      <Card
        className={orderCardHighlightClass({
          // Tur ham, shoshilinch ham yo'q — faqat «bekor qilingan» ohangi
          // qoladi. Ustuvorlikni tashrif vaqti aytadi (ro'yxat shu bo'yicha
          // saralangan, yuqorida esa qolgan vaqt sanog'i turadi).
          status: task.status,
        })}
      >
        <CardHeader className="space-y-3 pb-3">
          <OrderHighlightStrip status={task.status} />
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
              {/* Muddat matni «Tashrif» deb yozilsin: joyida yuvishda
                  va'da aynan tashrif vaqti, alohida sana yo'q.
                  Tezkor badge YO'Q — joyida yuvishda tur bo'lmaydi,
                  shoshilinchni esa yuqoridagi strip aytadi. */}
              <DeadlineBadge
                promisedAt={task.promisedAt}
                status={task.status}
                fulfillmentMode="on_site"
                pickedUpAt={task.pickedUpAt}
              />
              <StatusBadge status={stage} labels={stageLabels} />
            </div>
          </div>

          <div className="space-y-2">
            <TaskCardPhoneRow phone={task.customer?.phoneNumber} />
            <CustomerLocationLinks
              address={task.customer?.address}
              locationLat={task.customer?.locationLat}
              locationLng={task.customer?.locationLng}
              locationSource={task.customer?.locationSource}
              prominent
            />
          </div>

          <InfoPanel>
            {/* Ish tugaguncha turadi: yuvuvchi yana nima qolganini shundan biladi. */}
            {stage === "done" ? null : <ExpectedItemsRow items={task.expectedItems} />}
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

          {pricedItems.length > 0 && stage !== "en_route" && (
            <ReadyOrderItemsSummary
              title={t("tasks.fields.items")}
              servicePriceOverrides={task.servicePriceOverrides}
              showLocations={false}
              items={pricedItems}
              renderRowActions={
                canEditItems
                  ? (itemId) => {
                      const item = task.items.find((row) => row.id === itemId);
                      if (!item) return null;
                      const hasEvidence =
                        (item.defectPhotos?.length ?? 0) > 0 ||
                        !!item.defectNote;
                      return (
                        <div className="flex gap-1">
                          <HintTooltip label={t("tasks.onSite.editItem.action")}>
                            <Button
                              type="button"
                              size="icon"
                              variant="outline"
                              className="size-8 max-sm:size-9"
                              onClick={() => openEditItem(item)}
                              aria-label={t("tasks.onSite.editItem.action")}
                            >
                              <Pencil className="size-3.5" />
                            </Button>
                          </HintTooltip>
                          <HintTooltip label={hasEvidence ? t("orderDetail.correction.editDefect") : t("tasks.driver.addDefect")}>
                            <Button
                              type="button"
                              size="icon"
                              variant={hasEvidence ? "secondary" : "outline"}
                              className="size-8 max-sm:size-9"
                              onClick={() => openEvidence(item)}
                              aria-label={
                                hasEvidence
                                  ? t("orderDetail.correction.editDefect")
                                  : t("tasks.driver.addDefect")
                              }
                            >
                              <Camera className="size-3.5" />
                            </Button>
                          </HintTooltip>
                        </div>
                      );
                    }
                  : undefined
              }
              footer={
                <TaskCardPricingFooter
                  items={pricedItems}
                  servicePriceOverrides={task.servicePriceOverrides}
                  discountType={task.discountType}
                  discountPercent={task.discountPercent}
                  discountValue={task.discountValue}
                  totalAmount={task.totalAmount}
                  paidAmount={task.paidAmount}
                  waivedAmount={task.waivedAmount}
                  paidCashAmount={task.paidCashAmount}
                  paidClickAmount={task.paidClickAmount}
                />
              }
            />
          )}
          {canAddItems ? (
            <ExpectedMissingNote
              names={expectedMissing(task.expectedItems, liveItems(task.items), catalogServices)}
            />
          ) : null}
        </CardHeader>

        {catalogingItems && (
        <CardContent className="space-y-3">
          <PickupLinesEditor
            lines={lines}
            services={catalogServices}
            onChange={setLines}
            variant="on_site"
            servicePriceOverrides={task.servicePriceOverrides}
            disabled={addItems.isPending}
          />
        </CardContent>
        )}

        {((canManage && pendingWashers.length > 0) ||
          (stage === "working" && !isMyWash && !isLead)) && (
        <CardContent className="space-y-3">
          {canManage && pendingWashers.length > 0 && (
            <TaskCardNotice title={t("tasks.washers.pendingRequests")}>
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
            </TaskCardNotice>
          )}

          {stage === "working" &&
            !isMyWash &&
            !isLead &&
            (isMyPending ? (
              <InfoCallout tone="warning">
                {t("tasks.washers.requestPending")}
              </InfoCallout>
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
        )}
        <TaskCardFooter secondary={secondaryActions} primary={primaryAction} />
      </Card>

      <Dialog
        open={addItemsOpen}
        onOpenChange={(open) => {
          setAddItemsOpen(open);
          if (!open) setAddLines([createPickupLine()]);
        }}
      >
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>{t("tasks.onSite.addItemsDialog.title")}</DialogTitle>
            <DialogDescription>
              {t("tasks.onSite.addItemsDialog.description")}
            </DialogDescription>
          </DialogHeader>
          <DialogBody className="space-y-4">
            <PickupLinesEditor
              lines={addLines}
              services={catalogServices}
              onChange={setAddLines}
              variant="on_site"
              servicePriceOverrides={task.servicePriceOverrides}
              disabled={addItems.isPending}
            />
          </DialogBody>
          <DialogFooter>
            <Button variant="outline" onClick={() => setAddItemsOpen(false)}>
              {t("common.actions.cancel")}
            </Button>
            <Button
              onClick={() => void submitAddItems()}
              disabled={
                addItems.isPending || addPayload.length === 0 || !addPriceOk
              }
            >
              {t("orderDetail.addItems.submit")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={!!evidenceItem}
        onOpenChange={(open) => {
          if (!open) setEvidenceItem(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("tasks.driver.defectDialogTitle")}</DialogTitle>
            <DialogDescription>
              {t("tasks.driver.defectDialogDesc", {
                item: evidenceItem?.shortId ?? "",
              })}
            </DialogDescription>
          </DialogHeader>
          <DialogBody className="space-y-3">
            <div className="space-y-1.5">
              <label className="text-sm font-medium">
                {t("tasks.driver.defectPhotos")}
              </label>
              <MultiImageUpload
                value={defectPhotos}
                onChange={setDefectPhotos}
              />
              <p className="text-xs text-muted-foreground">
                {t("tasks.driver.defectPhotoHint")}
              </p>
            </div>
            <Textarea
              value={defectNote}
              onChange={(e) => setDefectNote(e.target.value)}
              placeholder={t("tasks.driver.defectNotePlaceholder")}
              rows={3}
            />
          </DialogBody>
          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setEvidenceItem(null)}>
              {t("common.actions.cancel")}
            </Button>
            <Button
              onClick={() => void saveEvidence()}
              disabled={setPickupEvidence.isPending}
            >
              {t("common.actions.save")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={manageOpen} onOpenChange={setManageOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              № {task.orderNumber} — {t("tasks.washers.editTitle")}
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
                orderId={task.id}
                remaining={remaining}
                cashHandoverHint={t("tasks.onSite.cashHandoverHint")}
                sessionKey={paymentOpen}
                disabled={complete.isPending}
                existingOnlinePayment={task.pendingOnlinePayment}
                customerPhone={task.customer?.phoneNumber}
              />
              <HandoverCheckFields
                state={handover.state}
                onChange={handover.setState}
                items={complaintPickItems(task.items)}
                disabled={complete.isPending}
              />
              {handover.error ? (
                <p className="text-sm text-destructive">
                  {t("qualityComplaints.handover.needReason")}
                </p>
              ) : null}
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
        open={confirmArrive}
        onOpenChange={setConfirmArrive}
        title={t("tasks.confirm.onSiteArrivedTitle")}
        description={t("tasks.confirm.onSiteArrivedDesc")}
        onConfirm={() => {
          startWork.mutate(
            { orderId: task.id },
            { onSuccess: () => setConfirmArrive(false) },
          );
        }}
        isLoading={startWork.isPending}
        confirmLabel={t("tasks.onSite.actions.arrived")}
        confirmVariant="default"
      />
      <ConfirmDialog
        open={confirmRewash}
        onOpenChange={setConfirmRewash}
        title={t("tasks.onSite.actions.startRewashWork")}
        description={t("tasks.onSite.rewashBannerBody")}
        onConfirm={() => {
          startRewash.mutate(
            { orderId: task.id },
            { onSuccess: () => setConfirmRewash(false) },
          );
        }}
        isLoading={startRewash.isPending}
        confirmLabel={t("tasks.onSite.actions.startRewashWork")}
        confirmVariant="default"
      />
      <ConfirmDialog
        open={confirmReleaseClaim}
        onOpenChange={setConfirmReleaseClaim}
        title={t("tasks.confirm.releaseOnSiteClaimTitle")}
        description={t("tasks.confirm.releaseOnSiteClaimDesc")}
        onConfirm={() => {
          releaseClaim.mutate(task.id, {
            onSuccess: () => setConfirmReleaseClaim(false),
          });
        }}
        isLoading={releaseClaim.isPending}
        confirmLabel={t("tasks.onSite.actions.releaseClaim")}
      />
      <ConfirmDialog
        open={confirmUndoEnRoute}
        onOpenChange={setConfirmUndoEnRoute}
        title={t("tasks.confirm.undoOnSiteEnRouteTitle")}
        description={t("tasks.confirm.undoOnSiteEnRouteDesc")}
        onConfirm={() => {
          undoEnRoute.mutate(task.id, {
            onSuccess: () => setConfirmUndoEnRoute(false),
          });
        }}
        isLoading={undoEnRoute.isPending}
        confirmLabel={t("tasks.onSite.actions.undoEnRoute")}
      />
      <ConfirmDialog
        open={confirmUndoStartWork}
        onOpenChange={setConfirmUndoStartWork}
        title={t("tasks.confirm.undoOnSiteStartWorkTitle")}
        description={t("tasks.confirm.undoOnSiteStartWorkDesc")}
        onConfirm={() => {
          undoStartWork.mutate(task.id, {
            onSuccess: () => setConfirmUndoStartWork(false),
          });
        }}
        isLoading={undoStartWork.isPending}
        confirmLabel={t("tasks.onSite.actions.undoStartWork")}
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
