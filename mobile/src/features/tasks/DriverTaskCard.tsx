import { useRouter } from "expo-router";
import { liveItems } from "@/modules/orders/utils/terminal-item";
import {
  isOrderPricingIncomplete,
  orderItemsForPricingCheck,
  resolveAdvanceRemaining,
} from "@/lib/order-pricing";
import {
  Archive,
  Ban,
  Banknote,
  CheckCircle2,
  Calendar,
  ClipboardList,
  Navigation,
  ChevronDown,
  ChevronUp,
  Package,
  TriangleAlert,
  Truck,
  Undo2,
  Zap,
  Smartphone,
  MapPinCheck,
} from "lucide-react-native";
import { useEffect, useMemo, useState } from "react";
import { View } from "react-native";
import type { DriverTask } from "@/modules/orders";
import type { DriverTaskItem } from "@/modules/orders";
import { resolveOrderHighlightTone } from "@/modules/orders/utils/order-highlight";
import {
  formatDispatchAwaitingLabel,
  formatDispatchDoneElapsed,
  resolveWorkshopDispatchWait,
} from "@/modules/orders/utils/workshop-dispatch-wait";
import {
  useClaimPickup,
  useClaimDelivery,
  useReleaseDeliveryClaim,
  useCompleteDelivery,
  useCompletePickup,
  useUndoCompletePickup,
  useConfirmEnRoute,
  useConfirmPickupInVan,
  useRecordPickupItems,
  useUpdatePickupOrderType,
  useReleaseClaim,
  useReleaseWorkshop,
  useUndoWorkshopDispatch,
  useSetPickupItemEvidence,
  useStartDelivery,
  useMoveDriverStop,
  useUndoDeliveryEnRoute,
  useUndoReturnHandover,
  useUndoEnRoute,
  useUndoPickupInVan,
} from "@/modules/orders";
import {
  resolveAdvanceActions,
  useCancelAdvance,
  type AdvanceDialogMode,
} from "@/modules/payments";
import { useCompanyBranding } from "@/modules/companies";
import { useFormatDate, useTranslation } from "~/i18n";
import { formatMoney } from "~/lib/format";
import {
  Badge,
  Button,
  Card,
  ConfirmSheet,
  IconButton,
  ImagePickerField,
  Sheet,
  StatRow,
  StatPanel,
  Text,
  TextField,
} from "~/components/ui";
import { PaymentSheet } from "~/features/payments/PaymentSheet";
import { needsCustomerMapPin } from "@/modules/orders/utils/customer-map-pin";
import { driverStopState } from "@/modules/orders/utils/driver-stop";
import { isDriverRouteStage } from "@/modules/orders/utils/delivery-route";
import { useMarkArrived } from "@/modules/driver-tracking";
import { getDriverLocation } from "~/features/vehicles/driver-location";
import { CustomerLocationBlock } from "./CustomerLocationBlock";
import { CustomerLocationSheet } from "./CustomerLocationSheet";
import {
  TaskCardOrderRef,
  TaskCardPhoneRow,
  DriverAssignmentHint,
} from "./TaskCardMeta";
import { OrderHighlightStrip } from "~/features/orders/OrderHighlightStrip";
import { DriverAdvanceSheet } from "./DriverAdvanceSheet";
import { DriverReturnSheet } from "./DriverReturnSheet";
import { PickupLinesSheet } from "./PickupLinesSheet";
import { TaskItemsPriceBlock } from "./TaskItemsPriceBlock";
import { PendingClickPayRow } from "./PendingClickPayRow";
import { useThemeColors } from "~/theme/ThemeProvider";

type Phase = "pickup" | "delivery";

/**
 * Haydovchi vazifasi. Pastki: yordamchi (ikonka+matn) + bitta asosiy CTA.
 * Kartani bosish — buyurtmani ochadi (alohida «ko'rish» tugmasi yo'q).
 */
export function DriverTaskCard({
  task,
  phase,
  stage,
  routeIndex,
  routeTotal,
}: {
  task: DriverTask;
  phase: Phase;
  stage: string;
  /** Yetkazish «Mashinada» — reysdagi o‘rin (0-based). */
  routeIndex?: number;
  routeTotal?: number;
}) {
  const { t } = useTranslation();
  const router = useRouter();
  const colors = useThemeColors();
  const { formatDateTime } = useFormatDate();
  const moveRouteStop = useMoveDriverStop(phase);
  const showRouteOrder =
    isDriverRouteStage(phase, stage) &&
    routeIndex != null &&
    (routeTotal ?? 0) > 1;

  const [confirm, setConfirm] = useState<
    | null
    | "claim"
    | "enRoute"
    | "startDelivery"
    | "claimWorkshop"
    | "rejectStaffDispatch"
    | "completePickup"
    | "loadInVan"
    | "undoInVan"
    | "undoCompletePickup"
    | "releaseClaim"
    | "undoEnRoute"
    | "undoDeliveryEnRoute"
    | "undoReturnHandover"
    | "switchOrderType"
  >(null);
  const [pickupOpen, setPickupOpen] = useState(false);
  const [paymentOpen, setPaymentOpen] = useState(false);
  const [advanceOpen, setAdvanceOpen] = useState(false);
  const [advanceMode, setAdvanceMode] = useState<AdvanceDialogMode | "edit">(
    "full",
  );
  const [cancelOnlineOpen, setCancelOnlineOpen] = useState(false);
  const [returnOpen, setReturnOpen] = useState(false);
  const [locationOpen, setLocationOpen] = useState(false);
  const [defectItem, setDefectItem] = useState<DriverTaskItem | null>(null);

  const claimPickup = useClaimPickup();
  const releasePickupClaim = useReleaseClaim();
  const claimDeliveryMut = useClaimDelivery();
  const releaseDeliveryClaimMut = useReleaseDeliveryClaim();
  const claim = phase === "delivery" ? claimDeliveryMut : claimPickup;
  const releaseClaim =
    phase === "delivery" ? releaseDeliveryClaimMut : releasePickupClaim;
  const cancelAdvance = useCancelAdvance();
  const { data: branding } = useCompanyBranding();
  const onlineClick = Boolean(branding?.clickOnlineReady);
  const enRoute = useConfirmEnRoute();
  const undoEnRoute = useUndoEnRoute();
  const loadInVan = useConfirmPickupInVan();
  const undoInVan = useUndoPickupInVan();
  const recordItems = useRecordPickupItems();
  const updatePickupOrderType = useUpdatePickupOrderType();
  const completePickup = useCompletePickup();
  const undoCompletePickup = useUndoCompletePickup();
  const startDelivery = useStartDelivery();
  const releaseWorkshop = useReleaseWorkshop();
  const undoWorkshopDispatch = useUndoWorkshopDispatch();
  const undoDeliveryEnRoute = useUndoDeliveryEnRoute();
  const undoReturnHandover = useUndoReturnHandover();
  /** Sexga qaytardim, sex hali tasdiqlamadi — buyum haydovchida. */
  const awaitingReturnConfirm = Boolean(task.returnHandedAt);
  /**
   * Sexga topshirdim, qabul qiluvchi hali tasdiqlamadi — gilam mashinada
   * bo'lishi mumkin, shuning uchun vazifa haydovchida qoladi.
   */
  const awaitingIntakeConfirm =
    phase === "pickup" &&
    stage === "in_van" &&
    task.status === "pending_intake";
  const completeDelivery = useCompleteDelivery();
  const markArrived = useMarkArrived();
  // Mijoz manzilidagi qadam (web bilan bitta qoida — `driver-stop.ts`):
  // «Yo'lda» da yagona asosiy tugma «Yetib keldim», eshikdagi ishlar
  // (buyumlar, to'lov, tur) faqat yetib kelgach ochiladi.
  const stop =
    phase === "pickup" || phase === "delivery"
      ? driverStopState(task, phase, stage)
      : "other";
  const atDoor = stop === "at_customer";
  const canMarkArrived = stop === "en_route" && task.isAssignedToMe;
  const arrivedButton = (
    <Button
      label={t("tasks.actions.markArrived")}
      icon={MapPinCheck}
      fullWidth
      size="lg"
      haptic="medium"
      loading={markArrived.isPending}
      onPress={() => {
        void getDriverLocation(5_000).then((position) =>
          markArrived.mutate({ orderId: task.id, position }),
        );
      }}
    />
  );


  const needsWorkshopRelease =
    phase === "delivery" &&
    stage === "assigned" &&
    task.status === "ready_for_delivery" &&
    !task.workshopReleasedAt &&
    !task.workshopDispatchDriverAt;
  const awaitingStaffAfterClaim =
    phase === "delivery" &&
    stage === "assigned" &&
    task.status === "ready_for_delivery" &&
    !task.workshopReleasedAt &&
    !!task.workshopDispatchDriverAt;
  const staffAlreadyHanded = !!task.workshopDispatchStaffAt;
  const canRejectStaffDispatch = needsWorkshopRelease && staffAlreadyHanded;
  const showDispatchProgress =
    phase === "delivery" &&
    stage === "assigned" &&
    task.status === "ready_for_delivery" &&
    !task.workshopReleasedAt;
  const [dispatchNow, setDispatchNow] = useState(() => Date.now());
  useEffect(() => {
    if (!showDispatchProgress) return;
    setDispatchNow(Date.now());
    const id = setInterval(() => setDispatchNow(Date.now()), 60_000);
    return () => clearInterval(id);
  }, [
    showDispatchProgress,
    task.workshopDispatchStaffAt,
    task.workshopDispatchDriverAt,
  ]);
  const dispatchWait = useMemo(
    () =>
      resolveWorkshopDispatchWait({
        staffAt: task.workshopDispatchStaffAt,
        driverAt: task.workshopDispatchDriverAt,
        nowMs: dispatchNow,
      }),
    [task.workshopDispatchStaffAt, task.workshopDispatchDriverAt, dispatchNow],
  );
  const canStartDelivery =
    phase === "delivery" &&
    // Sexdan olingan buyurtma «Mashinada» bo'limiga o'tadi.
    stage === "in_van" &&
    task.status === "ready_for_delivery" &&
    !!task.workshopReleasedAt;

  const advanceWindow =
    phase === "pickup" &&
    stage === "en_route" &&
    task.isAssignedToMe &&
    (task.items?.length ?? 0) > 0;
  // Qaysi avans tugmasi chiqishi — web/mobil, haydovchi/sex uchun bitta qoida.
  const advanceActions = resolveAdvanceActions({
    onlineClick,
    window: advanceWindow,
    hasAdvance: !!task.hasAdvance,
    pendingAdvance: !!task.pendingAdvance,
    pendingOnlineAdvance: !!task.pendingOnlineAdvance,
    remaining: resolveAdvanceRemaining(
      task.totalAmount,
      task.paidAmount,
      orderItemsForPricingCheck(task.items ?? []),
    ),
    pricingIncomplete: isOrderPricingIncomplete(
      orderItemsForPricingCheck(task.items ?? []),
    ),
  });
  const hasItems = (task.itemCount ?? 0) > 0;
  const customer = task.customer;
  // Manzil faqat mijozga borish/olib kelish yoki yetkazish paytida.
  const canUpdateLocation =
    Boolean(customer?.id) &&
    ((phase === "pickup" &&
      (stage === "pool" || stage === "assigned" || stage === "en_route")) ||
      (phase === "delivery" &&
        (stage === "assigned" || stage === "in_van" || stage === "en_route")));
  const doorActionNeedsPin =
    needsCustomerMapPin(customer?.locationLat, customer?.locationLng) &&
    ((phase === "pickup" && stage === "en_route" && hasItems) ||
      (phase === "delivery" && stage === "en_route"));
  const openMapPinOr = (next: () => void) => {
    if (doorActionNeedsPin && canUpdateLocation) {
      setLocationOpen(true);
      return;
    }
    next();
  };
  const canReleaseClaim =
    (phase === "pickup" && stage === "assigned" && task.isAssignedToMe) ||
    (phase === "delivery" &&
      stage === "assigned" &&
      task.isAssignedToMe &&
      !task.workshopReleasedAt &&
      !task.workshopDispatchDriverAt &&
      !task.workshopDispatchStaffAt);
  const canUndoEnRoute =
    phase === "pickup" &&
    stage === "en_route" &&
    task.isAssignedToMe &&
    !hasItems;
  const nextOrderType = task.orderType === "express" ? "standard" : "express";
  const canSwitchOrderType =
    phase === "pickup" &&
    stage === "en_route" &&
    atDoor &&
    task.isAssignedToMe &&
    task.status === "in_transit";
  const canUndoDeliveryEnRoute =
    phase === "delivery" &&
    stage === "en_route" &&
    task.isAssignedToMe &&
    task.status === "out_for_delivery" &&
    // Chiqib ketgan buyum yetkazilmaydi — sanoqqa kirmasin, aks holda
    // bitta bekor qilingan buyum «yetkazib bo'lindi» ni buzib, orqaga
    // qaytarish tugmasini ochiq qoldirardi.
    !(() => {
      const live = liveItems(task.items ?? []);
      return (
        live.length > 0 && live.every((item) => item.itemStatus === "completed")
      );
    })();

  const total = Number(task.totalAmount ?? 0);
  const paid = Number(task.paidAmount ?? 0);
  const waived = Number(task.waivedAmount ?? 0);
  const pricingIncomplete = isOrderPricingIncomplete(
    liveItems(task.items ?? []).map((item) => ({
      area: item.area,
      quantity: item.quantity,
      unitType: item.unitType,
      servicePricePerUnit: item.servicePricePerUnit,
    })),
  );
  const due = pricingIncomplete
    ? 0
    : Math.max(0, total - paid - waived);
  const scheduledAt =
    phase === "pickup" ? task.pickupScheduledAt : task.deliveryScheduledAt;

  const primary =
    (phase === "pickup" || phase === "delivery") && stage === "pool" ? (
      <Button
        label={t("tasks.actions.claim")}
        fullWidth
        size="lg"
        haptic="medium"
        onPress={() => setConfirm("claim")}
      />
    ) : phase === "pickup" && stage === "assigned" ? (
      <Button
        label={t("tasks.actions.markEnRoutePickup")}
        icon={Navigation}
        fullWidth
        size="lg"
        haptic="medium"
        onPress={() => setConfirm("enRoute")}
      />
    ) : canMarkArrived ? (
      arrivedButton
    ) : phase === "pickup" && stage === "en_route" ? (
      hasItems ? (
        <Button
          label={
            doorActionNeedsPin
              ? t("customers.location.mapPinRequiredAction")
              : t("tasks.actions.loadPickupInVan")
          }
          icon={Truck}
          fullWidth
          size="lg"
          haptic="medium"
          onPress={() => openMapPinOr(() => setConfirm("loadInVan"))}
        />
      ) : (
        <Button
          label={t("tasks.actions.savePickupItems")}
          icon={ClipboardList}
          fullWidth
          size="lg"
          onPress={() => setPickupOpen(true)}
        />
      )
    ) : phase === "pickup" && stage === "in_van" && !awaitingIntakeConfirm ? (
      <Button
        label={t("tasks.actions.completePickup")}
        icon={CheckCircle2}
        fullWidth
        size="lg"
        haptic="success"
        onPress={() => setConfirm("completePickup")}
      />
    ) : needsWorkshopRelease ? (
      <View className="gap-2">
        <Button
          label={t("tasks.actions.claimWorkshopRelease")}
          icon={Package}
          fullWidth
          size="lg"
          haptic="medium"
          onPress={() => setConfirm("claimWorkshop")}
        />
        {canRejectStaffDispatch ? (
          <Button
            label={t("tasks.actions.rejectStaffDispatch")}
            icon={Undo2}
            fullWidth
            size="lg"
            variant="outline"
            onPress={() => setConfirm("rejectStaffDispatch")}
          />
        ) : null}
      </View>
    ) : awaitingStaffAfterClaim ? (
      <Button
        label={formatDispatchAwaitingLabel(
          t("tasks.actions.awaitingStaffDispatch"),
          task.workshopDispatchDriverAt,
          t,
          dispatchNow,
        )}
        fullWidth
        size="lg"
        variant="outline"
        disabled
      />
    ) : canStartDelivery ? (
      <Button
        label={t("tasks.actions.markEnRouteDelivery")}
        icon={Truck}
        fullWidth
        size="lg"
        haptic="medium"
        onPress={() => setConfirm("startDelivery")}
      />
    ) : phase === "delivery" && stage === "en_route" && atDoor ? (
      <Button
        label={
          doorActionNeedsPin
            ? t("customers.location.mapPinRequiredAction")
            : due > 0
              ? t("tasks.actions.completeDeliveryWithPayment")
              : t("tasks.actions.completeDelivery")
        }
        icon={CheckCircle2}
        fullWidth
        size="lg"
        haptic="success"
        onPress={() => openMapPinOr(() => setPaymentOpen(true))}
      />
    ) : null;

  const hasSecondary =
    canReleaseClaim ||
    canUndoEnRoute ||
    canSwitchOrderType ||
    (phase === "pickup" && stage === "en_route" && hasItems) ||
    (phase === "pickup" && stage === "in_van") ||
    Boolean(advanceActions.open) ||
    advanceActions.edit ||
    Boolean(task.pendingOnlineAdvance) ||
    canUndoDeliveryEnRoute ||
    (phase === "delivery" && stage === "en_route");

  const cardTone = resolveOrderHighlightTone({
    orderType: task.orderType,
    isUrgent: task.isUrgent,
    status: task.status,
  });

  return (
    <>
      <Card
        tone={cardTone}
        onPress={() => router.push(`/orders/${task.id}`)}
        contentClassName="gap-0 p-0"
      >
        <View className="gap-3 p-4">
          <OrderHighlightStrip
            orderType={task.orderType}
            isUrgent={task.isUrgent}
            urgentReason={task.urgentReason}
            status={task.status}
            className="mb-0"
          />
          <View className="flex-row items-start gap-3">
            <View className="flex-1 gap-1">
              <View className="flex-row items-center gap-2">
                <Badge
                  label={
                    phase === "pickup"
                      ? t("tasks.driver.pickupSection")
                      : t("tasks.driver.deliverySection")
                  }
                  tone={phase === "pickup" ? "info" : "primary"}
                />
                {task.isUrgent && cardTone !== "destructive" ? (
                  <TriangleAlert size={14} color={colors.destructive} />
                ) : null}
                {task.orderType === "express" && cardTone !== "destructive" ? (
                  <Zap size={14} color={colors.warning} />
                ) : null}
              </View>
              <TaskCardOrderRef
                orderNumber={task.orderNumber}
                customerName={customer?.fullName ?? "—"}
              />
            </View>
            <View className="items-end gap-1">
              {showRouteOrder ? (
                <View className="flex-row items-center gap-1">
                  <Text variant="caption" tone="muted">
                    {t("tasks.driver.routeStop", {
                      n: routeIndex! + 1,
                      total: routeTotal!,
                    })}
                  </Text>
                  <IconButton
                    icon={ChevronUp}
                    variant="outline"
                    size={36}
                    disabled={routeIndex === 0 || moveRouteStop.isPending}
                    accessibilityLabel={t("tasks.driver.routeMoveUp")}
                    onPress={() =>
                      moveRouteStop.mutate({
                        orderId: task.id,
                        direction: "up",
                      })
                    }
                  />
                  <IconButton
                    icon={ChevronDown}
                    variant="outline"
                    size={36}
                    disabled={
                      routeIndex! >= routeTotal! - 1 ||
                      moveRouteStop.isPending
                    }
                    accessibilityLabel={t("tasks.driver.routeMoveDown")}
                    onPress={() =>
                      moveRouteStop.mutate({
                        orderId: task.id,
                        direction: "down",
                      })
                    }
                  />
                </View>
              ) : null}
              <Text
                variant="subheading"
                tone={pricingIncomplete ? "muted" : "default"}
              >
                {pricingIncomplete
                  ? t("orderDetail.pricing.totalPending")
                  : formatMoney(total)}
              </Text>
              {!pricingIncomplete && due > 0 ? (
                <Text variant="caption" tone="destructive">
                  {t("tasks.onSite.amountDue")}: {formatMoney(due)}
                </Text>
              ) : null}
            </View>
          </View>

          <DriverAssignmentHint task={task} phase={phase} />

          {showDispatchProgress ? (
            <View
              className={`gap-2 rounded-xl border px-3 py-3 ${
                dispatchWait.waitingOn === "staff"
                  ? "border-amber-200 bg-amber-50"
                  : dispatchWait.waitingOn === "driver"
                    ? "border-sky-200 bg-sky-50"
                    : "border-border/70 bg-muted/40"
              }`}
            >
              <View className="flex-row items-center gap-2">
                <View className="min-w-0 flex-1">
                  <Text variant="caption" className="font-medium">
                    {t("tasks.dispatch.staffStep")}
                  </Text>
                  <Text variant="caption" tone="muted">
                    {dispatchWait.staffDone
                      ? t("tasks.dispatch.stepDone")
                      : dispatchWait.waitingOn === "staff"
                        ? t("tasks.dispatch.stepWaiting")
                        : t("tasks.dispatch.stepIdle")}
                  </Text>
                </View>
                <Text variant="caption" tone="muted">
                  →
                </Text>
                <View className="min-w-0 flex-1 items-end">
                  <Text variant="caption" className="font-medium">
                    {t("tasks.dispatch.driverStep")}
                  </Text>
                  <Text variant="caption" tone="muted">
                    {dispatchWait.driverDone
                      ? t("tasks.dispatch.stepDone")
                      : dispatchWait.waitingOn === "driver"
                        ? t("tasks.dispatch.stepWaiting")
                        : t("tasks.dispatch.stepIdle")}
                  </Text>
                </View>
              </View>
              {dispatchWait.waitingMinutes != null ? (
                <View className="items-center">
                  <View
                    className={`rounded-full px-2.5 py-1 ${
                      dispatchWait.waitingOn === "staff"
                        ? "bg-amber-500/15"
                        : "bg-sky-500/15"
                    }`}
                  >
                    <Text variant="caption" className="font-medium">
                      {formatDispatchDoneElapsed(
                        dispatchWait.waitingMinutes,
                        t,
                      )}
                    </Text>
                  </View>
                </View>
              ) : null}
              <Text variant="caption" className="text-center">
                {staffAlreadyHanded && needsWorkshopRelease
                  ? t("tasks.actions.staffWaitingHint")
                  : awaitingStaffAfterClaim
                    ? t("tasks.actions.awaitingStaffDispatch")
                    : needsWorkshopRelease
                      ? t("tasks.actions.driverReadyHint")
                      : t("tasks.actions.awaitingStaffDispatch")}
              </Text>
            </View>
          ) : null}

          <TaskCardPhoneRow phone={customer?.phoneNumber} />

          <CustomerLocationBlock
            address={customer?.address}
            addressDetails={customer?.addressDetails}
            locationLat={customer?.locationLat}
            locationLng={customer?.locationLng}
            onEditLocation={
              canUpdateLocation ? () => setLocationOpen(true) : undefined
            }
          />
          {doorActionNeedsPin && canUpdateLocation ? (
            <View className="rounded-xl border border-amber-300/70 bg-amber-50/40 px-3 py-2 dark:border-amber-800/50 dark:bg-amber-950/20">
              <Text
                variant="caption"
                className="text-amber-800 dark:text-amber-300"
              >
                {t("customers.location.mapPinRequired")}
              </Text>
            </View>
          ) : null}

          {/*
            Buyum hali MASHINADA bo'lishi mumkin: haydovchi qaytardim dedi,
            sex tasdiqlagani yo'q. Vazifa yo'qolmaydi va kutayotgani ochiq
            yozib qo'yiladi.
          */}
          {awaitingReturnConfirm ? (
            <View className="mt-2 rounded-xl border border-warning/40 bg-warning/10 px-3 py-2">
              <Text variant="caption" tone="warning">
                {t("tasks.driver.returnAwaitingConfirm")}
              </Text>
            </View>
          ) : null}

          {/*
            Topshirdim — lekin qabul tasdiqlanmagan. Mas'uliyat hali
            haydovchida, vazifa ro'yxatdan yo'qolmaydi.
          */}
          {awaitingIntakeConfirm ? (
            <View className="mt-2 rounded-xl border border-warning/40 bg-warning/10 px-3 py-2">
              <Text variant="caption" tone="warning">
                {t("tasks.driver.pickupAwaitingIntakeConfirm")}
              </Text>
            </View>
          ) : null}

          <StatPanel className="mt-2">
            <StatRow
              icon={Package}
              iconTone="neutral"
              label={t("tasks.fields.items")}
              value={String(task.itemCount ?? 0)}
            />
            {scheduledAt ? (
              <StatRow
                icon={Calendar}
                iconTone="green"
                label={
                  phase === "pickup"
                    ? t("tasks.fields.pickupAt")
                    : t("tasks.fields.deliveryAt")
                }
                value={formatDateTime(scheduledAt)}
              />
            ) : null}
            {task.notes ? (
              <StatRow
                icon={ClipboardList}
                iconTone="neutral"
                label={t("common.fields.notes")}
                value={task.notes}
              />
            ) : null}
          </StatPanel>

          {(task.items?.length ?? 0) > 0 &&
          !(phase === "pickup" && stage === "pool") ? (
            <View className="mt-3">
              <TaskItemsPriceBlock
                items={task.items}
                servicePriceOverrides={task.servicePriceOverrides}
                discountType={task.discountType}
                discountPercent={task.discountPercent}
                discountValue={task.discountValue}
                totalAmount={task.totalAmount}
                paidAmount={task.paidAmount}
                waivedAmount={task.waivedAmount}
                paidCashAmount={task.paidCashAmount}
                paidClickAmount={task.paidClickAmount}
                renderItemActions={
                  phase === "pickup" && stage === "en_route"
                    ? (item) => (
                        <Button
                          label={
                            (item.defectPhotos?.length ?? 0) > 0 ||
                            item.defectNote
                              ? t("orderDetail.correction.editDefect")
                              : t("tasks.driver.addDefect")
                          }
                          variant={
                            (item.defectPhotos?.length ?? 0) > 0
                              ? "secondary"
                              : "outline"
                          }
                          size="sm"
                          onPress={() => setDefectItem(item as DriverTaskItem)}
                        />
                      )
                    : undefined
                }
              />
            </View>
          ) : null}

          {task.pendingOnlineAdvance?.paymentUrl ? (
            <PendingClickPayRow
              orderId={task.id}
              customerPhone={task.customer?.phoneNumber}
              paymentId={task.pendingOnlineAdvance.id}
              paymentUrl={task.pendingOnlineAdvance.paymentUrl}
              amount={task.pendingOnlineAdvance.amount}
              link={task.pendingOnlineAdvance}
              asAdvance
            />
          ) : null}
          {task.pendingOnlinePayment?.paymentUrl ? (
            <PendingClickPayRow
              orderId={task.id}
              customerPhone={task.customer?.phoneNumber}
              paymentId={task.pendingOnlinePayment.id}
              paymentUrl={task.pendingOnlinePayment.paymentUrl}
              amount={task.pendingOnlinePayment.amount}
              link={task.pendingOnlinePayment}
              asAdvance={false}
            />
          ) : null}
        </View>

        {(hasSecondary || primary) && (
          <View className="gap-3 border-t border-border/70 bg-muted/30 px-4 py-3">
            {hasSecondary ? (
              <View className="gap-2">
                {canReleaseClaim ? (
                  <Button
                    label={t("tasks.actions.releaseClaim")}
                    icon={Undo2}
                    variant="outline"
                    fullWidth
                    onPress={() => setConfirm("releaseClaim")}
                  />
                ) : null}
                {canUndoEnRoute ? (
                  <Button
                    label={t("tasks.actions.undoEnRoute")}
                    icon={Undo2}
                    variant="outline"
                    fullWidth
                    onPress={() => setConfirm("undoEnRoute")}
                  />
                ) : null}
                {canSwitchOrderType ? (
                  <Button
                    label={
                      nextOrderType === "express"
                        ? t("tasks.actions.switchToExpress")
                        : t("tasks.actions.switchToStandard")
                    }
                    icon={Zap}
                    variant="outline"
                    fullWidth
                    onPress={() => setConfirm("switchOrderType")}
                  />
                ) : null}
                {phase === "pickup" && stage === "en_route" && hasItems ? (
                  <Button
                    label={t("tasks.actions.editPickupItems")}
                    icon={ClipboardList}
                    variant="outline"
                    fullWidth
                    onPress={() => setPickupOpen(true)}
                  />
                ) : null}
                {phase === "pickup" &&
                stage === "in_van" &&
                !awaitingIntakeConfirm ? (
                  <Button
                    label={t("tasks.actions.undoPickupInVan")}
                    icon={Undo2}
                    variant="outline"
                    fullWidth
                    onPress={() => setConfirm("undoInVan")}
                  />
                ) : null}
                {awaitingIntakeConfirm ? (
                  <Button
                    label={t("tasks.actions.undoCompletePickup")}
                    icon={Undo2}
                    variant="outline"
                    fullWidth
                    onPress={() => setConfirm("undoCompletePickup")}
                  />
                ) : null}
                {advanceActions.edit ? (
                  <Button
                    label={
                      onlineClick
                        ? t("tasks.driver.editCashAdvance")
                        : t("tasks.driver.editAdvance")
                    }
                    icon={Banknote}
                    variant="outline"
                    fullWidth
                    onPress={() => {
                      setAdvanceMode("edit");
                      setAdvanceOpen(true);
                    }}
                  />
                ) : null}
                {advanceActions.open ? (
                  <Button
                    label={
                      advanceActions.first
                        ? t("tasks.driver.collectAdvance")
                        : advanceActions.open === "cashOnly"
                          ? t("tasks.driver.addCashAdvance")
                          : advanceActions.open === "clickOnly"
                            ? t("tasks.driver.addClickAdvance")
                            : t("tasks.driver.addMoreAdvance")
                    }
                    icon={advanceActions.open === "clickOnly" ? Smartphone : Banknote}
                    variant="outline"
                    fullWidth
                    onPress={() => {
                      setAdvanceMode(advanceActions.open ?? "full");
                      setAdvanceOpen(true);
                    }}
                  />
                ) : null}
                {task.pendingOnlineAdvance ? (
                  <Button
                    label={t("tasks.driver.cancelOnlineAdvance")}
                    icon={Ban}
                    variant="outline"
                    fullWidth
                    onPress={() => setCancelOnlineOpen(true)}
                  />
                ) : null}
                {canUndoDeliveryEnRoute ? (
                  <Button
                    label={t("tasks.actions.undoEnRoute")}
                    icon={Undo2}
                    variant="outline"
                    fullWidth
                    onPress={() => setConfirm("undoDeliveryEnRoute")}
                  />
                ) : null}
                {/*
                  Sexga qaytardim — sex tasdiqlagunicha vazifa haydovchida
                  turadi va u bekor qila oladi (gilam mashinasida).
                */}
                {phase === "delivery" &&
                stage === "en_route" &&
                !awaitingReturnConfirm ? (
                  <Button
                    label={t("tasks.driver.returnSubmit")}
                    icon={Archive}
                    variant="outline"
                    fullWidth
                    onPress={() => setReturnOpen(true)}
                  />
                ) : null}
                {awaitingReturnConfirm ? (
                  <Button
                    label={t("tasks.driver.returnUndoAction")}
                    icon={Undo2}
                    variant="outline"
                    fullWidth
                    onPress={() => setConfirm("undoReturnHandover")}
                  />
                ) : null}
              </View>
            ) : null}
            {primary}
          </View>
        )}
      </Card>

      <ConfirmSheet
        visible={confirm !== null}
        onClose={() => setConfirm(null)}
        destructive={
          confirm === "releaseClaim" ||
          confirm === "undoEnRoute" ||
          confirm === "undoDeliveryEnRoute" ||
          confirm === "undoReturnHandover" ||
          confirm === "rejectStaffDispatch" ||
          confirm === "undoCompletePickup" ||
          confirm === "undoInVan"
        }
        loading={
          claim.isPending ||
          releaseClaim.isPending ||
          enRoute.isPending ||
          undoEnRoute.isPending ||
          undoDeliveryEnRoute.isPending ||
          undoReturnHandover.isPending ||
          loadInVan.isPending ||
          undoInVan.isPending ||
          undoCompletePickup.isPending ||
          startDelivery.isPending ||
          releaseWorkshop.isPending ||
          undoWorkshopDispatch.isPending ||
          completePickup.isPending ||
          updatePickupOrderType.isPending
        }
        title={
          confirm === "claim"
            ? t("tasks.confirm.claimTitle")
            : confirm === "releaseClaim"
              ? t("tasks.confirm.releaseClaimTitle")
              : confirm === "undoEnRoute"
                ? t("tasks.confirm.undoEnRouteTitle")
                : confirm === "undoDeliveryEnRoute"
                  ? t("tasks.confirm.undoDeliveryEnRouteTitle")
                  : confirm === "switchOrderType"
                    ? nextOrderType === "express"
                      ? t("tasks.confirm.switchToExpressTitle")
                      : t("tasks.confirm.switchToStandardTitle")
                    : confirm === "loadInVan"
                      ? t("tasks.confirm.loadPickupInVanTitle")
                      : confirm === "undoInVan"
                        ? t("tasks.confirm.undoPickupInVanTitle")
                        : confirm === "claimWorkshop"
                          ? t("tasks.confirm.claimWorkshopReleaseTitle")
                          : confirm === "rejectStaffDispatch"
                            ? t("tasks.confirm.rejectStaffDispatchTitle")
                            : confirm === "startDelivery"
                              ? t("tasks.confirm.startDeliveryTitle")
                              : confirm === "completePickup"
                                ? t("tasks.confirm.completePickupTitle")
                                : confirm === "undoCompletePickup"
                                  ? t("tasks.confirm.undoCompletePickupTitle")
                                  : t("tasks.confirm.enRouteTitle")
        }
        description={
          confirm === "claim"
            ? t("tasks.confirm.claimDesc")
            : confirm === "releaseClaim"
              ? t("tasks.confirm.releaseClaimDesc")
              : confirm === "undoEnRoute"
                ? t("tasks.confirm.undoEnRouteDesc")
                : confirm === "undoDeliveryEnRoute"
                  ? t("tasks.confirm.undoDeliveryEnRouteDesc")
                  : confirm === "switchOrderType"
                    ? nextOrderType === "express"
                      ? t("tasks.confirm.switchToExpressDesc")
                      : t("tasks.confirm.switchToStandardDesc")
                    : confirm === "loadInVan"
                      ? t("tasks.confirm.loadPickupInVanDesc")
                      : confirm === "undoInVan"
                        ? t("tasks.confirm.undoPickupInVanDesc")
                        : confirm === "claimWorkshop"
                          ? staffAlreadyHanded
                            ? t("tasks.confirm.claimWorkshopReleaseDesc")
                            : t("tasks.confirm.claimWorkshopReadyDesc")
                          : confirm === "rejectStaffDispatch"
                            ? t("tasks.confirm.rejectStaffDispatchDesc")
                            : confirm === "startDelivery"
                              ? t("tasks.confirm.startDeliveryDesc")
                              : confirm === "completePickup"
                                ? t("tasks.confirm.completePickupDesc")
                                : confirm === "undoCompletePickup"
                                  ? t("tasks.confirm.undoCompletePickupDesc")
                                  : t("tasks.confirm.enRouteDesc")
        }
        confirmLabel={
          confirm === "releaseClaim"
            ? t("tasks.actions.releaseClaim")
            : confirm === "undoEnRoute"
              ? t("tasks.actions.undoEnRoute")
              : confirm === "undoDeliveryEnRoute"
                ? t("tasks.actions.undoEnRoute")
                : confirm === "undoReturnHandover"
                  ? t("tasks.driver.returnUndoAction")
                  : confirm === "switchOrderType"
                    ? nextOrderType === "express"
                      ? t("tasks.actions.switchToExpress")
                      : t("tasks.actions.switchToStandard")
                    : confirm === "loadInVan"
                      ? t("tasks.actions.loadPickupInVan")
                      : confirm === "undoInVan"
                        ? t("tasks.actions.undoPickupInVan")
                        : confirm === "claimWorkshop"
                          ? t("tasks.actions.claimWorkshopRelease")
                          : confirm === "rejectStaffDispatch"
                            ? t("tasks.actions.rejectStaffDispatch")
                            : confirm === "undoCompletePickup"
                              ? t("tasks.actions.undoCompletePickup")
                              : undefined
        }
        onConfirm={() => {
          const done = { onSuccess: () => setConfirm(null) };
          if (confirm === "claim") claim.mutate(task.id, done);
          else if (confirm === "releaseClaim")
            releaseClaim.mutate(task.id, done);
          else if (confirm === "enRoute") enRoute.mutate(task.id, done);
          else if (confirm === "undoEnRoute") undoEnRoute.mutate(task.id, done);
          else if (confirm === "undoDeliveryEnRoute")
            undoDeliveryEnRoute.mutate(task.id, done);
          else if (confirm === "undoReturnHandover")
            undoReturnHandover.mutate(task.id, done);
          else if (confirm === "switchOrderType")
            updatePickupOrderType.mutate(
              { orderId: task.id, orderType: nextOrderType },
              done,
            );
          else if (confirm === "loadInVan") loadInVan.mutate(task.id, done);
          else if (confirm === "undoInVan") undoInVan.mutate(task.id, done);
          else if (confirm === "claimWorkshop")
            releaseWorkshop.mutate(task.id, done);
          else if (confirm === "rejectStaffDispatch")
            undoWorkshopDispatch.mutate(task.id, done);
          else if (confirm === "startDelivery")
            startDelivery.mutate(task.id, done);
          else if (confirm === "completePickup")
            completePickup.mutate(task.id, done);
          else if (confirm === "undoCompletePickup")
            undoCompletePickup.mutate(task.id, done);
        }}
      />

      <PickupLinesSheet
        visible={pickupOpen}
        onClose={() => setPickupOpen(false)}
        loading={recordItems.isPending}
        title={t("tasks.actions.savePickupItems")}
        subtitle={[
          task.orderNumber != null ? `#${task.orderNumber}` : null,
          customer?.fullName,
          customer?.address,
        ]
          .filter(Boolean)
          .join(" · ")}
        initialItems={task.items}
        onSubmit={(lines) =>
          recordItems.mutate(
            { orderId: task.id, lines },
            { onSuccess: () => setPickupOpen(false) },
          )
        }
      />

      <DefectSheet item={defectItem} onClose={() => setDefectItem(null)} />

      <DriverAdvanceSheet
        task={task}
        visible={advanceOpen}
        mode={advanceMode}
        onClose={() => setAdvanceOpen(false)}
      />

      <ConfirmSheet
        visible={cancelOnlineOpen}
        onClose={() => setCancelOnlineOpen(false)}
        title={t("tasks.driver.cancelOnlineAdvanceTitle")}
        description={t("tasks.driver.cancelOnlineAdvanceDesc")}
        confirmLabel={t("tasks.driver.cancelOnlineAdvance")}
        destructive
        loading={cancelAdvance.isPending}
        onConfirm={async () => {
          const id = task.pendingOnlineAdvance?.id;
          if (!id) return;
          await cancelAdvance.mutateAsync(id);
          setCancelOnlineOpen(false);
        }}
      />

      {task.customer?.id && canUpdateLocation ? (
        <CustomerLocationSheet
          visible={locationOpen}
          onClose={() => setLocationOpen(false)}
          customerId={task.customer.id}
          orderId={task.id}
          serviceAddressOverride={Boolean(
            task.customer.serviceAddressOverride,
          )}
          address={task.customer.address}
          lat={task.customer.locationLat}
          lng={task.customer.locationLng}
        />
      ) : null}

      <DriverReturnSheet
        task={task}
        visible={returnOpen}
        onClose={() => setReturnOpen(false)}
      />

      <PaymentSheet
        visible={paymentOpen}
        onClose={() => setPaymentOpen(false)}
        amountDue={due}
        loading={completeDelivery.isPending}
        orderId={task.id}
        existingOnlinePayment={task.pendingOnlinePayment}
        customerPhone={task.customer?.phoneNumber}
        onSubmit={(payment) =>
          completeDelivery.mutate(
            { orderId: task.id, payment },
            { onSuccess: () => setPaymentOpen(false) },
          )
        }
      />
    </>
  );
}

/**
 * Nuqson isboti — mijozdan olib kelishda buyumdagi yirtiq/dog'ni rasm va
 * izoh bilan qayd etish. Bu nizoda «buyum shunday keldi» degan dalil.
 */
export function DefectSheet({
  item,
  onClose,
}: {
  item: DriverTaskItem | null;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const setEvidence = useSetPickupItemEvidence();

  const [photos, setPhotos] = useState<string[]>([]);
  const [note, setNote] = useState("");

  useEffect(() => {
    if (!item) return;
    setPhotos(item.defectPhotos ?? []);
    setNote(item.defectNote ?? "");
  }, [item]);

  return (
    <Sheet
      visible={item !== null}
      onClose={onClose}
      title={t("tasks.driver.defectDialogTitle")}
      subtitle={
        item
          ? t("tasks.driver.defectDialogDesc", { item: item.shortId })
          : undefined
      }
      scrollable
    >
      <ImagePickerField
        label={t("tasks.driver.defectPhotos")}
        hint={t("tasks.driver.defectPhotoHint")}
        value={photos}
        onChange={setPhotos}
      />
      <TextField
        placeholder={t("tasks.driver.defectNotePlaceholder")}
        value={note}
        onChangeText={setNote}
        multiline
      />
      <Button
        label={t("common.actions.save")}
        size="lg"
        fullWidth
        haptic="success"
        loading={setEvidence.isPending}
        disabled={!item}
        onPress={() =>
          item &&
          setEvidence.mutate(
            {
              itemId: item.id,
              photos,
              note: note.trim() || undefined,
            },
            { onSuccess: onClose },
          )
        }
      />
    </Sheet>
  );
}
