import { useRouter } from "expo-router";
import {
  routeStateLabel,
  routeStopLine,
  type RouteStopEstimate,
} from "@/modules/orders/utils/driver-route-plan";
import { formatRemaining } from "@/modules/notifications/lib/notification-format";
import { PhaseChip } from "./PhaseChip";
import { HandBackSheet } from "./HandBackSheet";
import { TransferOrderSheet } from "./TransferOrderSheet";
import { sameSpot } from "@/modules/orders/utils/same-spot";
import {
  describeTimeWindow,
  orderTimeWindow,
  timeWindowStateLabel,
} from "@/modules/orders/utils/time-window";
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
  ArrowDown,
  ArrowUp,
  ChevronUp,
  Package,
  TriangleAlert,
  Truck,
  Undo2,
  Repeat,
  Zap,
  Smartphone,
  MapPinCheck,
  Clock,
} from "lucide-react-native";
import { useEffect, useMemo, useState } from "react";
import { Pressable, View } from "react-native";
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
  useCompleteDelivery,
  useCompletePickup,
  useUndoCompletePickup,
  useConfirmEnRoute,
  useConfirmPickupInVan,
  useRecordPickupItems,
  useUpdatePickupOrderType,
  useReleaseWorkshop,
  useUndoWorkshopDispatch,
  useSetPickupItemEvidence,
  useStartDelivery,
  useMoveDriverStop,
  useTasksSummary,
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

const WINDOW_BADGE_TONE = {
  info: "info",
  open: "success",
  soon: "warning",
  late: "destructive",
} as const;

export function DriverTaskCard({
  task,
  phase,
  stage,
  routeIndex,
  routeTotal,
  routeEstimate,
  onCollapse,
  onRouteMove,
  showPhase = false,
}: {
  task: DriverTask;
  phase: Phase;
  stage: string;
  /** Reysda — kartani yig'ish (ixcham ko'rinishga qaytish). */
  onCollapse?: () => void;
  /** Yetkazish «Mashinada» — reysdagi o‘rin (0-based). */
  routeIndex?: number;
  routeTotal?: number;
  /** Reys taxmini — yetib borish, masofa, ulgurish (`driver-route-plan.ts`). */
  routeEstimate?: RouteStopEstimate;
  /** «Bugungi reys» — o'rin umumiy navbatda (web bilan bir xil). */
  onRouteMove?: (direction: "up" | "down") => void;
  /** «Bugungi reys» — tur belgisi. */
  showPhase?: boolean;
}) {
  const { t } = useTranslation();
  const router = useRouter();
  const colors = useThemeColors();
  const { formatDateTime } = useFormatDate();
  const moveRouteStop = useMoveDriverStop(phase);
  const [itemsOpen, setItemsOpen] = useState(false);
  const tasksSummary = useTasksSummary();
  // «Bugungi reys» da (`onRouteMove`) «Menda» yetkazish ham reysda turadi.
  const showRouteOrder =
    (isDriverRouteStage(phase, stage) || onRouteMove != null) &&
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
  const [handBackOpen, setHandBackOpen] = useState(false);
  const [transferOpen, setTransferOpen] = useState(false);
  const [locationOpen, setLocationOpen] = useState(false);
  const [defectItem, setDefectItem] = useState<DriverTaskItem | null>(null);

  const claimPickup = useClaimPickup();
  const claimDeliveryMut = useClaimDelivery();
  const claim = phase === "delivery" ? claimDeliveryMut : claimPickup;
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
  // Dispetcher biriktirgan (`manual`) — qaytarish faqat so'rov bilan,
  // boshqa haydovchiga berish yo'q (web bilan bir xil qoida).
  const pinned = task.assignSource === "manual";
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
  const takenAtText = (at: string) => {
    const mins = Math.max(0, Math.round((Date.now() - new Date(at).getTime()) / 60_000));
    return t("tasks.driver.takenAt", {
      time: formatDateTime(at),
      ago:
        mins < 1
          ? t("tasks.timing.elapsedJustNow").toLowerCase()
          : t("tasks.driver.agoShort", { time: formatRemaining(mins, t) }),
    });
  };
  // Kelishilgan oraliq holati (`time-window.ts`) — faqat ish hali
  // bajarilmagan bosqichda: olib kelishda haydovchi olmaguncha, yetkazishda
  // topshirilmaguncha.
  const windowState =
    scheduledAt &&
    (phase === "pickup"
      ? task.status === "pending"
      : phase === "delivery" && !task.deliveredAt)
      ? timeWindowStateLabel(
          t,
          orderTimeWindow(task, phase),
          phase,
          (m) => formatRemaining(m, t),
          new Date(),
          true,
        )
      : null;

  // Bir vaqtda bitta mijozga yo'lga chiqiladi (web bilan bir xil): boshqa
  // manzil yo'lda bo'lsa tugma o'rniga O'SHA manzil va unga o'tish.
  const activeStop = tasksSummary.data?.activeStop ?? null;
  const blockedBy =
    ((phase === "pickup" && stage === "assigned") || canStartDelivery) &&
    activeStop &&
    activeStop.orderId !== task.id &&
    // Bitta tashrif: o'sha joydagi ikkinchi ish to'silmaydi (web bilan bir xil).
    !sameSpot(activeStop, {
      lat: task.customer?.locationLat ?? null,
      lng: task.customer?.locationLng ?? null,
    })
      ? activeStop
      : null;
  const blockedView = blockedBy ? (
    <View className="gap-2 rounded-xl border border-border bg-card p-3">
      <Text tone="muted">
        {t(
          blockedBy.leg === "delivery"
            ? "tasks.driver.activeStopDelivery"
            : "tasks.driver.activeStopPickup",
          { number: blockedBy.orderNumber },
        )}
      </Text>
      <Button
        label={t("tasks.driver.activeStopOpen", { number: blockedBy.orderNumber })}
        variant="outline"
        size="sm"
        fullWidth
        onPress={() =>
          router.push({
            pathname: "/tasks",
            params: { phase: blockedBy.leg, stage: "en_route" },
          })
        }
      />
    </View>
  ) : null;

  const primary = blockedView ? blockedView :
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
    showRouteOrder ||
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
          {/* Sarlavha uch qatorda: (1) reysdagi o'rin + belgilar + ↑/↓,
              (2) buyurtma | summa, (3) reys taxmini. Ilgari hammasi bitta
              tor chap ustunda edi va mijoz ismi «K…» bo'lib kesilardi. */}
          <View className="gap-2">
            <View className="flex-row items-center gap-2">
              {showRouteOrder ? (
                <View
                  className={
                    routeIndex === 0
                      ? "size-8 items-center justify-center rounded-full bg-primary"
                      : "size-8 items-center justify-center rounded-full bg-muted"
                  }
                  accessibilityLabel={t("tasks.driver.routeStop", {
                    n: routeIndex! + 1,
                    total: routeTotal!,
                  })}
                >
                  <Text
                    className="font-semibold"
                    style={{
                      color:
                        routeIndex === 0
                          ? colors.primaryForeground
                          : colors.foreground,
                    }}
                  >
                    {routeIndex! + 1}
                  </Text>
                </View>
              ) : null}
              <View className="flex-1 flex-row flex-wrap items-center gap-1.5">
                <Badge
                  label={
                    phase === "pickup"
                      ? t("tasks.driver.pickupSection")
                      : t("tasks.driver.deliverySection")
                  }
                  tone={phase === "pickup" ? "info" : "primary"}
                />
                {windowState ? (
                  <Badge
                    label={windowState.text}
                    tone={WINDOW_BADGE_TONE[windowState.tone]}
                  />
                ) : null}
                {task.isUrgent && cardTone !== "destructive" ? (
                  <TriangleAlert size={14} color={colors.destructive} />
                ) : null}
                {task.orderType === "express" && cardTone !== "destructive" ? (
                  <Zap size={14} color={colors.warning} />
                ) : null}
              </View>
              {onCollapse ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t("tasks.driver.collapseStop")}
                  hitSlop={12}
                  onPress={onCollapse}
                >
                  <ChevronUp size={20} color={colors.mutedForeground} />
                </Pressable>
              ) : null}
            </View>

            <View className="flex-row items-start gap-3">
              <View className="flex-1 gap-1">
                <TaskCardOrderRef
                  orderNumber={task.orderNumber}
                  customerName={customer?.fullName ?? "—"}
                />
                {showPhase ? <PhaseChip phase={phase} /> : null}
              </View>
              <View className="items-end gap-1" style={{ maxWidth: "45%" }}>
                <Text
                  variant="subheading"
                  tone={pricingIncomplete ? "muted" : "default"}
                >
                  {pricingIncomplete
                    ? t("orderDetail.pricing.totalPending")
                    : formatMoney(total)}
                </Text>
                {!pricingIncomplete && due > 0 ? (
                  <Text variant="caption" tone="destructive" className="text-right">
                    {t("tasks.onSite.amountDue")}: {formatMoney(due)}
                  </Text>
                ) : null}
              </View>
            </View>
            {showRouteOrder ? (
              <RouteEstimateLine
                estimate={routeEstimate}
                next={routeIndex === 0}
              />
            ) : null}
          </View>

          {/* Reysda hamma karta haydovchiniki — banner takrorlanmasin. */}
          {showRouteOrder ? null : (
            <DriverAssignmentHint task={task} phase={phase} />
          )}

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
            {/* Reysda soni pastdagi «Buyumlar (N)» qatorida — takrorlanmasin. */}
            {showRouteOrder ? null : (
              <StatRow
                icon={Package}
                iconTone="neutral"
                label={t("tasks.fields.items")}
                value={String(task.itemCount ?? 0)}
              />
            )}
            {/* «Mashinada» — gilam QACHON olingani (web bilan bir xil). */}
            {stage === "in_van" && task.stageStartedAt ? (
              <StatRow
                icon={Clock}
                iconTone="neutral"
                label={t(
                  phase === "pickup"
                    ? "tasks.driver.takenFromCustomer"
                    : "tasks.driver.takenFromWorkshop",
                )}
                value={takenAtText(task.stageStartedAt)}
              />
            ) : null}
            {/* Kelishilgan olib kelish vaqti — gilam OLINGACH o'tgan
                kelishuv, kutilayotgan vaqt emas: ko'rsatilmaydi. */}
            {scheduledAt &&
            !(phase === "pickup" && (stage === "in_van" || stage === "picked_up")) ? (
              <StatRow
                icon={Calendar}
                iconTone="green"
                label={
                  phase === "pickup"
                    ? t("tasks.fields.pickupAt")
                    : t("tasks.fields.deliveryAt")
                }
                value={
                  describeTimeWindow(t, orderTimeWindow(task, phase)) ??
                  formatDateTime(scheduledAt)
                }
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

          {/* Reysda buyumlar bitta qatorga yig'iladi; mijoz oldida
              (nuqson rasmi) ochiq — web bilan bir xil. */}
          {(task.items?.length ?? 0) > 0 &&
          !(phase === "pickup" && stage === "pool") &&
          showRouteOrder &&
          !(phase === "pickup" && stage === "en_route") &&
          !itemsOpen ? (
            <Pressable
              accessibilityRole="button"
              onPress={() => setItemsOpen(true)}
              className="mt-3 flex-row items-center justify-between rounded-xl border border-border px-3 py-2.5"
            >
              <Text>
                {t("tasks.driver.itemsSummary", { count: task.items.length })}
              </Text>
              <View className="flex-row items-center gap-1.5">
                <Text className="font-semibold">
                  {task.totalAmount != null ? formatMoney(task.totalAmount) : ""}
                </Text>
                <ChevronDown size={16} color={colors.mutedForeground} />
              </View>
            </Pressable>
          ) : null}
          {(task.items?.length ?? 0) > 0 &&
          !(phase === "pickup" && stage === "pool") &&
          (!showRouteOrder ||
            (phase === "pickup" && stage === "en_route") ||
            itemsOpen) ? (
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
                {/* Reysda o'rinni surish — karta yuzida emas (web bilan bir xil). */}
                {showRouteOrder ? (
                  <View className="flex-row gap-2">
                    <View className="flex-1">
                      <Button
                        label={t("tasks.driver.routeMoveUp")}
                        icon={ArrowUp}
                        variant="outline"
                        size="sm"
                        fullWidth
                        disabled={routeIndex === 0 || moveRouteStop.isPending}
                        onPress={() =>
                          onRouteMove
                            ? onRouteMove("up")
                            : moveRouteStop.mutate({ orderId: task.id, direction: "up" })
                        }
                      />
                    </View>
                    <View className="flex-1">
                      <Button
                        label={t("tasks.driver.routeMoveDown")}
                        icon={ArrowDown}
                        variant="outline"
                        size="sm"
                        fullWidth
                        disabled={
                          routeIndex! >= routeTotal! - 1 || moveRouteStop.isPending
                        }
                        onPress={() =>
                          onRouteMove
                            ? onRouteMove("down")
                            : moveRouteStop.mutate({ orderId: task.id, direction: "down" })
                        }
                      />
                    </View>
                  </View>
                ) : null}
                {canReleaseClaim && !pinned ? (
                  <Button
                    label={t("dispatch.transfer.action")}
                    icon={Repeat}
                    variant="outline"
                    fullWidth
                    onPress={() => setTransferOpen(true)}
                  />
                ) : null}
                {canReleaseClaim ? (
                  <Button
                    label={t(pinned ? "dispatch.return.actionRequest" : "dispatch.return.action")}
                    icon={Undo2}
                    variant="outline"
                    fullWidth
                    onPress={() => setHandBackOpen(true)}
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

      <HandBackSheet
        visible={handBackOpen}
        onClose={() => setHandBackOpen(false)}
        orderId={task.id}
        leg={phase === "delivery" ? "delivery" : "pickup"}
        pinned={pinned}
      />
      {transferOpen ? (
        <TransferOrderSheet
          visible={transferOpen}
          onClose={() => setTransferOpen(false)}
          orderId={task.id}
          orderNumber={task.orderNumber}
          leg={phase === "delivery" ? "delivery" : "pickup"}
        />
      ) : null}
      <ConfirmSheet
        visible={confirm !== null}
        onClose={() => setConfirm(null)}
        destructive={
          confirm === "undoEnRoute" ||
          confirm === "undoDeliveryEnRoute" ||
          confirm === "undoReturnHandover" ||
          confirm === "rejectStaffDispatch" ||
          confirm === "undoCompletePickup" ||
          confirm === "undoInVan"
        }
        loading={
          claim.isPending ||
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
          confirm === "undoEnRoute"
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

export const ROUTE_STATE_COLOR = {
  ok: "success",
  tight: "warning",
  late: "destructive",
} as const;

/** «Keyingi · ~19:35 yetib borasiz · 4,2 km · ● Ulguradi» (web bilan bir xil). */
export function RouteEstimateLine({
  estimate,
  next,
}: {
  estimate?: RouteStopEstimate;
  next: boolean;
}) {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const line = routeStopLine(t, estimate, { first: next, from: estimate?.from ?? null });
  const state = routeStateLabel(t, estimate, (m) => formatRemaining(m, t));
  if (!line && !next) return null;
  const parts: string[] = [];
  if (line) parts.push(line);
  else if (estimate) parts.push(t("tasks.driver.routeNoPin"));
  return (
    // Ikonka chapda qotirilgan, matn bitta Text ichida o'raladi (web bilan
    // bir xil): ikonka alohida element bo'lganda tor kartada yolg'iz qolardi.
    <View className="flex-row items-start gap-1.5">
      <View className="pt-0.5">
        <Clock size={13} color={colors.mutedForeground} />
      </View>
      <Text variant="caption" tone="muted" className="flex-1">
        {next ? (
          <Text variant="caption" tone="primary" className="font-semibold">
            {t("tasks.driver.routeNext")}
          </Text>
        ) : null}
        {next && parts.length ? " · " : null}
        {parts.join(" · ")}
        {state && estimate?.state ? (
          <Text
            variant="caption"
            tone={estimate.state === "late" ? "destructive" : "muted"}
          >
            {" · "}
            <Text style={{ color: colors[ROUTE_STATE_COLOR[estimate.state]] }}>● </Text>
            {state}
          </Text>
        ) : null}
      </Text>
    </View>
  );
}
