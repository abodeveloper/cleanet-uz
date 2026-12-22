import { printOrderSummaryFor } from "@/components/item-labels/print-order-summary";
import { useLabelGate } from "@/components/item-labels/useLabelGate";
import {
  type OperatorReadyOrder,
  useAssignDeliveryDriver,
  useConfirmCustomerCollect,
  useReleaseWorkshop,
  useUndoWorkshopDispatch,
  useUpdateLogisticsMode,
  useOrderFormData,
  useRequestStorage,
  isOrderInWarehouse,
  makeCompletePaymentSchema,
  physicalLocationIcon,
  type CompletePaymentFormData,
} from "@/modules/orders";
import { useMissingAtDispatchUi } from "./MissingAtDispatchAction";
import { DeadlineBadge } from "@/components/orders/DeadlineBadge";
import { OrderHighlightStrip } from "@/components/orders/OrderHighlightStrip";
import { CustomerLocationLinks } from "@/components/customers/CustomerLocationLinks";
import { ConfirmDialog } from "@/components/common/ConfirmDialog";
import { PaymentCollectFields, defaultCollectTenderLines } from "@/components/orders/PaymentCollectFields";
import { FormDialog } from "@/components/forms";
import { HandoverCheckFields } from "@/components/quality/HandoverCheckFields";
import { useHandoverCheck } from "@/components/quality/use-handover-check";
import { complaintPickItems } from "@/modules/quality-complaints";
import { DateTimeField } from "@/components/ui/date-field";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/ui/badge";
import { Card, CardHeader, CardTitle } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { TimeWindowBadge } from "@/components/orders/TimeWindowBadge";
import { TimeWindowField } from "@/components/orders/TimeWindowField";
import {
  describeTimeWindow,
  orderTimeWindow,
  timeWindowDraftError,
  timeWindowDraftOf,
  type TimeWindowDraft,
} from "@/modules/orders/utils/time-window";
import { orderCardHighlightClass, cn, formatMoney } from "@/lib/utils";
import { useTranslation, useFormatDate } from "@/i18n";
import { usePrintLocale } from "@/components/item-labels/use-print-locale";
import { useLabels } from "@/i18n/useLabels";
import { useAuthStore } from "@/stores/auth-store";
import { canDoAction } from "@/lib/role-access";
import { useCompanyBranding, useWaiverSettings } from "@/modules/companies";
import {
  InfoRow,
  InfoPanel,
  TaskCardOrderRef,
  TaskCardPhoneRow,
  ReadyOrderItemsSummary,
  TaskCardPricingFooter,
  OrderBadges,
  WorkshopDispatchProgress,
} from "./taskCardParts";
import { TaskCardFooter, type TaskCardSecondaryAction } from "./TaskCardFooter";
import { Receipt } from "lucide-react";
import {
  Truck,
  Archive,
  StickyNote,
  CheckCircle2,
  User,
  Pencil,
  Calendar,
  MessageSquare,
  PackageOpen,
  Undo2,
} from "lucide-react";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useManagerAccess } from '@/lib/use-manager-access';

export function OperatorReadyCard({ order }: { order: OperatorReadyOrder }) {
  const { t } = useTranslation();
  const printLocale = usePrintLocale();
  const { formatDateTime } = useFormatDate();
  const { orderStatus } = useLabels();
  const { data: formData } = useOrderFormData();
  const role = useAuthStore((s) => s.user?.role);
  const { data: branding } = useCompanyBranding();
  const onlineClick = Boolean(branding?.clickOnlineReady);
  const managerAccess = useManagerAccess();
  const canManage =
    role === "operator" ||
    role === "company_admin" ||
    (role === "manager" && managerAccess.orders);
  const canDispatch = canDoAction(
    role,
    "warehouse_dispatch",
    branding?.actionPermissions,
    branding?.allowedActions,
  );
  const assignDelivery = useAssignDeliveryDriver(order.id);
  const confirmCustomerCollect = useConfirmCustomerCollect(order.id);
  const releaseWorkshop = useReleaseWorkshop();
  const labelGate = useLabelGate();
  const undoWorkshopDispatch = useUndoWorkshopDispatch();
  const updateLogisticsMode = useUpdateLogisticsMode(order.id);
  const requestStorage = useRequestStorage();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [driverId, setDriverId] = useState("");
  const [deliveryWindow, setDeliveryWindow] = useState<TimeWindowDraft | null>(
    null,
  );
  const [confirmUndoDispatch, setConfirmUndoDispatch] = useState(false);
  const [notes, setNotes] = useState("");
  const [storageOpen, setStorageOpen] = useState(false);
  const [storageReason, setStorageReason] = useState("");
  const [expectedRetrievalAt, setExpectedRetrievalAt] = useState("");
  const [logisticsConfirm, setLogisticsConfirm] = useState<
    | { kind: "deliveryMode"; next: "driver" | "customer" }
    | { kind: "dispatch" }
    | null
  >(null);
  const [paymentOpen, setPaymentOpen] = useState(false);
  const handover = useHandoverCheck(paymentOpen);
  const isScheduled =
    order.status === "ready_for_delivery" || !!order.deliveryScheduledAt;
  const isCustomerDelivery = (order.deliveryMode ?? "driver") === "customer";
  /*
    Buyum ombor javonida turibdimi — belgi joy EMAS, `storedAt`
    (`isOrderInWarehouse`). Aks holda joy maydoni o'chirilgan korxonada
    ombor qatori yo'qolib, kartada eskirgan qadoqlash javoni ko'rinardi.
  */
  const inWarehouse = isOrderInWarehouse(order);
  const needsRelease = !order.workshopReleasedAt;
  const needsStaffConfirm = needsRelease && !order.workshopDispatchStaffAt;
  const driverWaiting =
    needsRelease &&
    !!order.workshopDispatchDriverAt &&
    !order.workshopDispatchStaffAt &&
    !isCustomerDelivery;
  const awaitingDriver =
    needsRelease && !!order.workshopDispatchStaffAt && !isCustomerDelivery;
  const canUndoStaffDispatch =
    canDispatch &&
    !isCustomerDelivery &&
    !!order.workshopDispatchStaffAt &&
    order.status === "ready_for_delivery";

  const missingAtDispatch = useMissingAtDispatchUi();

  const waiverSettings = useWaiverSettings();
  const paymentSchema = useMemo(
    () => makeCompletePaymentSchema(waiverSettings.autoLimit),
    [waiverSettings.autoLimit],
  );
  const paymentForm = useForm<CompletePaymentFormData>({
    resolver: zodResolver(paymentSchema),
    defaultValues: { lines: [] },
  });
  const remaining = Math.max(
    0,
    Number(order.totalAmount ?? 0) -
      Number(order.paidAmount ?? 0) -
      Number(order.waivedAmount ?? 0),
  );

  useEffect(() => {
    if (!paymentOpen) return;
    paymentForm.reset({
      lines: defaultCollectTenderLines(remaining, onlineClick),
    });
  }, [paymentOpen, remaining, paymentForm, onlineClick]);

  const submitCustomerCollect = async (data: CompletePaymentFormData) => {
    if (!handover.guard()) return;
    await confirmCustomerCollect.mutateAsync(data);
    await handover.send(order.id);
    setPaymentOpen(false);
    void printOrderSummaryFor(order.id, printLocale);
  };

  const openDeliveryDialog = () => {
    setDriverId(order.deliveryDriverId ?? "");
    setDeliveryWindow(
      timeWindowDraftOf(orderTimeWindow(order, "delivery")),
    );
    setNotes(order.deliveryNotes ?? "");
    setDialogOpen(true);
  };

  const handleSaveDelivery = async () => {
    await assignDelivery.mutateAsync({
      deliveryDriverId: driverId || undefined,
      deliveryWindow,
      deliveryNotes: notes || undefined,
      toastIntent: isScheduled ? "update" : "schedule",
    });
    setDialogOpen(false);
  };

  const handleRequestStorage = async () => {
    await requestStorage.mutateAsync({
      orderId: order.id,
      storageReason: storageReason || undefined,
      expectedRetrievalAt: expectedRetrievalAt || undefined,
    });
    setStorageOpen(false);
    setStorageReason("");
    setExpectedRetrievalAt("");
  };

  const secondary: TaskCardSecondaryAction[] = [];
  // Qog'oz tiqilsa yoki raqam o'zgarsa: buyurtma yorlig'i shu yerdan.
  if (branding?.itemLabelsEnabled === true) {
    secondary.push({
      key: "order-summary-label",
      label: t("itemLabels.summary.print"),
      icon: Receipt,
      onClick: () => void printOrderSummaryFor(order.id, printLocale, true),
    });
  }
  if (canManage && !isCustomerDelivery && isScheduled) {
    secondary.push({
      key: "edit",
      label: t("tasks.operator.editSchedule"),
      icon: Pencil,
      onClick: openDeliveryDialog,
    });
  }
  if (canManage && !isCustomerDelivery) {
    secondary.push({
      key: "to-customer",
      label: t("orderDetail.actions.switchToCustomerDelivery"),
      icon: User,
      disabled: updateLogisticsMode.isPending,
      onClick: () =>
        setLogisticsConfirm({ kind: "deliveryMode", next: "customer" }),
    });
  }
  if (canManage && isCustomerDelivery) {
    secondary.push({
      key: "to-driver",
      label: t("orderDetail.actions.switchToDriverDelivery"),
      icon: Truck,
      disabled: updateLogisticsMode.isPending,
      onClick: () =>
        setLogisticsConfirm({ kind: "deliveryMode", next: "driver" }),
    });
  }
  if (canManage) {
    secondary.push({
      key: "store",
      label: t("tasks.warehouse.storeAction"),
      icon: Archive,
      onClick: () => setStorageOpen(true),
    });
  }
  // Bekor — asosiy CTA yonida emas (kutish holatida primaryda);
  // boshqa holatlarda yordamchi qatorda ko‘rinadi.
  if (canUndoStaffDispatch && !awaitingDriver) {
    secondary.push({
      key: "undo-dispatch",
      label: t("tasks.operator.undoStaffDispatch"),
      icon: Undo2,
      destructive: true,
      disabled: undoWorkshopDispatch.isPending,
      onClick: () => setConfirmUndoDispatch(true),
    });
  }

  const showDispatchProgress =
    needsRelease &&
    !isCustomerDelivery &&
    (isScheduled ||
      !!order.workshopDispatchStaffAt ||
      !!order.workshopDispatchDriverAt);

  const dispatchHint = driverWaiting
    ? t("tasks.operator.driverWaitingHint")
    : awaitingDriver
      ? t("tasks.operator.awaitingDriverConfirm")
      : t("tasks.operator.dispatchHint");

  let primary: ReactNode = null;
  if (canDispatch && needsStaffConfirm && isScheduled && !isCustomerDelivery) {
    primary = (
      <Button
        onClick={() =>
          void labelGate.guard({ orderId: order.id, step: "dispatch" }, () =>
            setLogisticsConfirm({ kind: "dispatch" }),
          )
        }
        disabled={releaseWorkshop.isPending}
      >
        <PackageOpen />
        {t("tasks.operator.releaseAction")}
      </Button>
    );
  } else if (canDispatch && awaitingDriver) {
    // Kutish matni tepadagi progressda — past faqat bekor tugmasi.
    primary = (
      <Button
        variant="outline"
        disabled={undoWorkshopDispatch.isPending}
        onClick={() => setConfirmUndoDispatch(true)}
      >
        <Undo2 />
        {t("tasks.operator.undoStaffDispatch")}
      </Button>
    );
  } else if (canManage && !isCustomerDelivery && !isScheduled) {
    primary = (
      <Button onClick={openDeliveryDialog}>
        {t("tasks.operator.scheduleDelivery")}
      </Button>
    );
  } else if (canDispatch && isCustomerDelivery) {
    primary = (
      <Button
        onClick={() =>
          void labelGate.guard({ orderId: order.id, step: "dispatch" }, () =>
            setPaymentOpen(true),
          )
        }
        disabled={confirmCustomerCollect.isPending}
      >
        <CheckCircle2 />
        {confirmCustomerCollect.isPending
          ? t("orderDetail.actions.customerCollecting")
          : t("orderDetail.actions.customerCollect")}
      </Button>
    );
  }

  return (
    <Card
      className={cn(
        "overflow-clip",
        orderCardHighlightClass({
          orderType: order.orderType,
          isUrgent: order.isUrgent,
          status: order.status,
        }),
      )}
    >
      <CardHeader className="space-y-3 pb-3">
        <OrderHighlightStrip
          orderType={order.orderType}
          isUrgent={order.isUrgent}
          status={order.status}
          urgentReason={order.urgentReason}
          omitExpress
        />
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CardTitle className="text-base font-normal">
            <TaskCardOrderRef
              orderNumber={order.orderNumber}
              customerName={order.customer?.fullName ?? "—"}
              orderHref={`/orders/${order.id}`}
            />
          </CardTitle>
          <div className="flex flex-wrap items-center gap-2">
            {isScheduled && order.deliveryScheduledAt && (
              <TimeWindowBadge
                window={orderTimeWindow(order, "delivery")}
                purpose="delivery"
              />
            )}
            <DeadlineBadge
              deliveryScheduledAt={order.deliveryScheduledAt}
              deliveryWindowEnd={order.deliveryWindowEnd}
              deliveryWindowKind={order.deliveryWindowKind}
              promisedAt={order.promisedAt}
              readyAt={order.readyAt}
              status={order.status}
            />
            <OrderBadges
              orderType={order.orderType}
              isUrgent={order.isUrgent}
              reason={order.urgentReason}
              status={order.status}
              hideUrgent
            />
            <StatusBadge status={order.status} labels={orderStatus} />
          </div>
        </div>

        {isCustomerDelivery ? (
          <div className="flex items-start gap-2.5 rounded-xl border border-violet-200 bg-violet-50 px-3 py-2.5 text-sm text-violet-900 dark:border-violet-800/50 dark:bg-violet-400/12 dark:text-violet-100">
            <User className="mt-0.5 size-4 shrink-0 text-violet-600 dark:text-violet-300" />
            <p className="leading-snug">
              {t("createOrder.fields.customerDeliveryHint")}
            </p>
          </div>
        ) : null}

        {showDispatchProgress ? (
          <WorkshopDispatchProgress
            staffAt={order.workshopDispatchStaffAt}
            driverAt={order.workshopDispatchDriverAt}
            hint={dispatchHint}
          />
        ) : null}

        <div className="space-y-2">
          <TaskCardPhoneRow phone={order.customer?.phoneNumber} />
          {/* Mijoz o'zi keladi — manzil va «koordinatasiz» ogohlantirishi bekor. */}
          {isCustomerDelivery ? null : (
            <CustomerLocationLinks
              address={order.customer?.address}
              locationLat={order.customer?.locationLat}
              locationLng={order.customer?.locationLng}
            />
          )}
        </div>

        {(order.notes ||
          inWarehouse ||
          (isScheduled && order.deliveryScheduledAt) ||
          (isScheduled && !isCustomerDelivery) ||
          (isScheduled && order.deliveryNotes)) && (
          <InfoPanel>
            {/*
              OMBOR JOYI — birinchi qator. «Sexdan berish» navbatidagi
              odamning birinchi savoli «buyum qayerda?»: u javondan olib
              kelishi kerak. Ilgari bu ma'lumot umuman ko'rinmasdi va
              qatorlardagi QADOQLASH javoni ko'rinardi — buyum esa u
              yerdan allaqachon olingan bo'lardi.

              Qator ombordaligiga qarab chiqadi, JOY yozilganiga emas:
              joy maydoni sozlamada o'chirilgan korxonada buyum javonda
              turadi-yu, kodi bo'lmaydi. «Joy belgilanmagan» deyish
              «gilam sexda» degan yolg'on taassurotdan yaxshi.
            */}
            {inWarehouse ? (
              <InfoRow
                icon={physicalLocationIcon("warehouse_location")}
                iconTone="amber"
                label={t("orderDetail.physicalLocationLabels.warehouse_location")}
                value={
                  order.warehouseLocation?.trim() ||
                  t("orderDetail.physicalState.noLocation")
                }
              />
            ) : null}
            {order.notes ? (
              <InfoRow
                icon={StickyNote}
                iconTone="neutral"
                label={t("common.fields.notes")}
                value={order.notes}
              />
            ) : null}
            {isScheduled && order.deliveryScheduledAt ? (
              <InfoRow
                icon={Calendar}
                iconTone="green"
                label={t("tasks.operator.scheduleLabel")}
                value={
                  describeTimeWindow(t, orderTimeWindow(order, "delivery")) ??
                  formatDateTime(order.deliveryScheduledAt)
                }
              />
            ) : null}
            {isScheduled && !isCustomerDelivery ? (
              <InfoRow
                icon={Truck}
                iconTone="blue"
                label={t("common.fields.driver")}
                value={
                  order.deliveryDriverName
                    ? order.deliveryDriverName
                    : t("tasks.operator.scheduledDriverUnassigned")
                }
              />
            ) : null}
            {isScheduled && order.deliveryNotes ? (
              <InfoRow
                icon={MessageSquare}
                iconTone="purple"
                label={t("orderDetail.deliveryDialog.notesLabel")}
                value={order.deliveryNotes}
              />
            ) : null}
          </InfoPanel>
        )}

        {order.items && order.items.length > 0 ? (
          <ReadyOrderItemsSummary
            items={order.items}
            title={t("tasks.operator.itemsTitle")}
            servicePriceOverrides={order.servicePriceOverrides}
            warehouseLocation={order.warehouseLocation}
            storedAt={order.storedAt}
            renderRowActions={
              canDispatch
                ? (itemId) => {
                    const item = order.items?.find((row) => row.id === itemId);
                    return item ? missingAtDispatch.rowButton(item) : null;
                  }
                : undefined
            }
            footer={
              <TaskCardPricingFooter
                items={order.items}
                servicePriceOverrides={order.servicePriceOverrides}
                discountType={order.discountType}
                discountPercent={order.discountPercent}
                addonPricing={order.addonPricing}
                addonsAmount={order.addonsAmount}
                discountValue={order.discountValue}
                totalAmount={order.totalAmount}
                paidAmount={order.paidAmount}
                waivedAmount={order.waivedAmount}
                paidCashAmount={order.paidCashAmount}
                paidClickAmount={order.paidClickAmount}
              />
            }
          />
        ) : null}
      </CardHeader>

      <TaskCardFooter secondary={secondary} primary={primary} />

      {missingAtDispatch.dialog}
      <Dialog open={storageOpen} onOpenChange={setStorageOpen}>
        <DialogContent className="overflow-x-hidden sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{t("tasks.warehouse.storeTitle")}</DialogTitle>
            <DialogDescription>
              {t("tasks.warehouse.storeHint")}
            </DialogDescription>
          </DialogHeader>
          <DialogBody className="grid gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-muted-foreground">
                {t("tasks.warehouse.reasonLabel")}
              </label>
              <Textarea
                rows={2}
                placeholder={t("tasks.warehouse.reasonPlaceholder")}
                value={storageReason}
                onChange={(e) => setStorageReason(e.target.value)}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-muted-foreground">
                {t("tasks.warehouse.expectedLabel")}
              </label>
              <DateTimeField
                value={expectedRetrievalAt}
                onChange={(next) => setExpectedRetrievalAt(next)}
              />
            </div>
          </DialogBody>
          <DialogFooter>
            <Button variant="outline" onClick={() => setStorageOpen(false)}>
              {t("common.actions.cancel")}
            </Button>
            <Button
              onClick={() => void handleRequestStorage()}
              disabled={requestStorage.isPending}
            >
              {requestStorage.isPending
                ? t("common.actions.saving")
                : t("tasks.warehouse.storeSubmit")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="overflow-x-hidden sm:max-w-md">
          <DialogHeader>
            <DialogTitle>
              {isScheduled
                ? t("tasks.operator.editDialogTitle")
                : t("tasks.operator.scheduleDelivery")}
            </DialogTitle>
            <DialogDescription>
              {isScheduled
                ? t("tasks.operator.editHint")
                : t("tasks.operator.scheduleHint")}
            </DialogDescription>
          </DialogHeader>
          <DialogBody className="grid gap-3">
            <TimeWindowField
              label={t("tasks.operator.scheduleLabel")}
              value={deliveryWindow}
              onChange={setDeliveryWindow}
            />
            <div>
              <label className="mb-1 block text-xs font-medium text-muted-foreground">
                {t("orderDetail.deliveryDialog.driverLabel")}
              </label>
              <select
                className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
                value={driverId}
                onChange={(e) => setDriverId(e.target.value)}
              >
                <option value="">{t("common.options.unselected")}</option>
                {formData?.drivers.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.fullName}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-muted-foreground">
                {t("orderDetail.deliveryDialog.notesLabel")}
              </label>
              <Textarea
                rows={3}
                placeholder={t("tasks.operator.deliveryNotes")}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
              />
            </div>
          </DialogBody>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDialogOpen(false)}>
              {t("common.actions.cancel")}
            </Button>
            <Button
              onClick={() => void handleSaveDelivery()}
              disabled={
                assignDelivery.isPending ||
                (!!deliveryWindow && !!timeWindowDraftError(deliveryWindow))
              }
            >
              {assignDelivery.isPending
                ? t("common.actions.saving")
                : isScheduled
                  ? t("tasks.operator.saveDelivery")
                  : t("orderDetail.deliveryDialog.submit")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={Boolean(logisticsConfirm)}
        onOpenChange={(open) => {
          if (!open) setLogisticsConfirm(null);
        }}
        title={
          logisticsConfirm?.kind === "dispatch"
            ? t("tasks.operator.releaseConfirmTitle")
            : logisticsConfirm?.next === "customer"
              ? t("orderDetail.confirm.customerDeliveryTitle")
              : t("orderDetail.confirm.driverDeliveryTitle")
        }
        description={
          logisticsConfirm?.kind === "dispatch"
            ? t("tasks.operator.releaseConfirmDesc")
            : logisticsConfirm?.next === "customer"
              ? t("orderDetail.confirm.customerDeliveryDesc")
              : t("orderDetail.confirm.driverDeliveryDesc")
        }
        confirmLabel={t("common.actions.confirm")}
        confirmVariant="default"
        isLoading={
          updateLogisticsMode.isPending || releaseWorkshop.isPending
        }
        onConfirm={() => {
          if (!logisticsConfirm) return;
          if (logisticsConfirm.kind === "dispatch") {
            releaseWorkshop.mutate(order.id, {
              onSuccess: () => {
                setLogisticsConfirm(null);
                void printOrderSummaryFor(order.id, printLocale);
              },
            });
            return;
          }
          updateLogisticsMode.mutate(
            { deliveryMode: logisticsConfirm.next },
            { onSuccess: () => setLogisticsConfirm(null) },
          );
        }}
      />

      {labelGate.gate}
      <FormDialog
        open={paymentOpen}
        onOpenChange={setPaymentOpen}
        title={t("tasks.operator.customerCollectPaymentTitle")}
        description={t("tasks.operator.customerCollectPaymentDesc")}
        form={paymentForm}
        onSubmit={submitCustomerCollect}
        submitLabel={t("orderDetail.actions.customerCollect")}
        loadingLabel={t("tasks.driver.paymentSubmitting")}
        isSubmitting={confirmCustomerCollect.isPending}
        error={handover.error ? t("qualityComplaints.handover.needReason") : undefined}
      >
        <p className="rounded-md bg-muted px-3 py-2 text-sm">
          {t("tasks.driver.amountDue")}:{" "}
          <span className="font-semibold">{formatMoney(String(remaining))}</span>
        </p>
        <PaymentCollectFields
          orderId={order.id}
          remaining={remaining}
          cashHandoverHint={t("tasks.driver.cashHandoverHint")}
          sessionKey={paymentOpen}
          disabled={confirmCustomerCollect.isPending}
          existingOnlinePayment={order.pendingOnlinePayment}
          customerPhone={order.customer?.phoneNumber}
        />
        <HandoverCheckFields
          state={handover.state}
          onChange={handover.setState}
          items={complaintPickItems(order.items)}
          disabled={confirmCustomerCollect.isPending}
        />
      </FormDialog>

      <ConfirmDialog
        open={confirmUndoDispatch}
        onOpenChange={setConfirmUndoDispatch}
        title={t("tasks.operator.undoStaffDispatchTitle")}
        description={t("tasks.operator.undoStaffDispatchDesc")}
        confirmLabel={t("tasks.operator.undoStaffDispatch")}
        confirmVariant="destructive"
        isLoading={undoWorkshopDispatch.isPending}
        onConfirm={() => {
          undoWorkshopDispatch.mutate(order.id, {
            onSuccess: () => setConfirmUndoDispatch(false),
          });
        }}
      />
    </Card>
  );
}
