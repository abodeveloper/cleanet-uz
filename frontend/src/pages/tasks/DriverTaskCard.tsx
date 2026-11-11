import { DriverReturnDialog } from "./DriverReturnDialog";
import { VisitFailedDialog } from "./VisitFailedDialog";
import { TransferOrderDialog } from "./TransferOrderDialog";
import { useState, useEffect, useMemo, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { HintTooltip } from "@/components/common/HintTooltip";
import {
  DriverStopCollapsedSummary,
  DriverStopTitleRow,
} from "./DriverStopCardShell";
import { DriverStopCompactPrimary } from "./DriverStopCompactPrimary";
import { sameSpot } from "@/modules/orders/utils/same-spot";
import { isDutyActive, useMyDuty } from "@/modules/dispatch";
import { PhaseBadge } from "@/pages/operations/logistics/logistics-ui";
import {
  routeStateLabel,
  routeStopLine,
  type RouteStopEstimate,
} from "@/modules/orders/utils/driver-route-plan";
import { formatRemaining } from "@/modules/notifications/lib/notification-format";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm, useFormState, useWatch } from "react-hook-form";
import {
  RefreshCw,
  CheckCircle2,
  Clock,
  Check,
  Package,
  Truck,
  Archive,
  StickyNote,
  MessageSquare,
  Calendar,
  Banknote,
  Smartphone,
  Camera,
  Pencil,
  Ban,
  Undo2,
  Repeat,
  Zap,
  ArrowUp,
  ArrowDown,
  CircleHelp,
  ChevronDown,
  MapPinCheck,
  type LucideIcon,
  UserX,
  MapPin,
} from "lucide-react";
import {
  type DriverTask,
  type DriverTaskItem,
  makeCompletePaymentSchema,
  type CompletePaymentFormData,
  useClaimPickup,
  useReleaseClaim,
  useClaimDelivery,
  useReleaseDeliveryClaim,
  useConfirmEnRoute,
  useUndoEnRoute,
  useConfirmPickupInVan,
  useUndoPickupInVan,
  useRecordPickupItems,
  useUpdatePickupOrderType,
  useSetPickupItemEvidence,
  useCompletePickup,
  useUndoCompletePickup,
  useStartDelivery,
  useTasksSummary,
  useMoveDriverStop,
  useReleaseWorkshop,
  useUndoWorkshopDispatch,
  useUndoDeliveryEnRoute,
  useCompleteDelivery,
  useOrderFormData,
  useReturnToStorage,
  useUndoReturnHandover,
  useReturnItemsForRewash,
  formatShortId,
} from "@/modules/orders";
import { needsCustomerMapPin } from "@/modules/orders/utils/customer-map-pin";
import { driverStopState } from "@/modules/orders/utils/driver-stop";
import {
  describeTimeWindow,
  orderTimeWindow,
  isOffHoursWindow,
} from "@/modules/orders/utils/time-window";
import { TimeWindowBadge } from "@/components/orders/TimeWindowBadge";
import { isDriverRouteStage } from "@/modules/orders/utils/delivery-route";
import { useMarkArrived } from "@/modules/driver-tracking";
import { getDriverLocation } from "@/components/vehicles/driver-location";
import {
  ImageUpload,
  MultiImageUpload,
  InfoCallout,
} from "@/components/common";
import { CustomerLocationLinks } from "@/components/customers/CustomerLocationLinks";
import { OrderHighlightStrip } from "@/components/orders/OrderHighlightStrip";
import { CardPicker } from "@/components/orders/CardPicker";
import { DeadlineBadge } from "@/components/orders/DeadlineBadge";
import { resolveOrderDeadline } from "@/modules/orders/utils/deadline-urgency";
import { driverCardTimingBadges } from "@/modules/orders/utils/driver-task-status";
import { useDriverFlow } from "@/modules/orders/hooks/useDriverFlow";
import { useDriverTrip } from "@/modules/orders/hooks/useDriverTrip";
import { physicalLocationIcon } from "@/modules/orders";
import { physicalLocationLabelKey } from "@/modules/orders/utils/physical-locations";
import {
  PaymentCollectFields,
  defaultCollectTenderLines,
  defaultAdvanceTenderLines,
} from "@/components/orders/PaymentCollectFields";
import {
  AdvanceCollectFields,
  type AdvanceCollectFormData,
} from "@/components/orders/AdvanceCollectFields";
import { useOnlineAdvance } from "@/components/orders/use-online-advance";
import { PendingClickPayTrigger } from "@/components/orders/ClickPayLinkBlock";
import { RewashCategoryFields } from "@/components/orders/RewashCategoryFields";
import { canSubmitRewash } from "@/components/orders/rewash-submit";
import type { RewashCategory } from "@/modules/orders/rewash-categories";
import { useCompanyBranding, useWaiverSettings } from "@/modules/companies";
import {
  useCollectAdvance,
  useUpdateAdvance,
  useCancelAdvance,
  useUploadPaymentReceipt,
  resolveAdvanceActions,
  type AdvanceDialogMode,
} from "@/modules/payments";
import { nonCashTenderMissingReceipt } from "@/modules/payments/utils/tender-receipt";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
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
import { FormDialog, FormInput, FormSelect } from "@/components/forms";
import { ConfirmDialog } from "@/components/common/ConfirmDialog";
import { formatMoney, orderCardHighlightClass, cn } from "@/lib/utils";
import {
  orderItemsForPricingCheck,
  isOrderPricingIncomplete,
  resolveAdvanceRemaining,
} from "@/lib/order-pricing";
import { surfaceWarning } from "@/lib/semantic-surfaces";
import { clickLinkLabelKey } from "@/modules/payments/utils/click-link-state";
import { useTranslation, useFormatDate } from "@/i18n";
import { useLabels } from "@/i18n/useLabels";
import { PickupLinesEditor } from "./PickupLinesEditor";
import {
  buildPickupPayload,
  createPickupLine,
  pickupLinesFromItems,
} from "./pickup-lines";
import {
  InfoRow,
  InfoPanel,
  DriverAssignmentHint,
  TaskCardPhoneRow,
  DeliveredBanner,
  DriverLocationDialog,
  TaskCardOrderRef,
  ReadyOrderItemsSummary,
  TaskCardPricingFooter,
  TaskCardElapsedRow,
  OrderBadges,
  WorkshopDispatchProgress,
  TaskCardNotice,
} from "./taskCardParts";
import {
  isDeliveryCompleted,
  getDriverTaskStatusKey,
  getDriverElapsedContext,
} from "./task-card.utils";
import { isDriverPickupPendingIntake } from "@/modules/orders";
import { catalogForFulfillment } from "@/modules/services";
import {
  ItemLabelChecklist,
  ItemLabelRowControls,
} from "@/components/item-labels/ItemLabelChecklist";
import { useLabelsBlocked } from "@/components/item-labels/use-item-labels";
import { OrderContractCard } from "@/components/orders/OrderContractCard";
import { useContractBlocked } from "@/modules/order-contracts";
import { useLabelGate } from "@/components/item-labels/useLabelGate";
import { TaskCardFooter, type TaskCardSecondaryAction } from "./TaskCardFooter";

type AdvanceFormData = AdvanceCollectFormData & {
  amount: string;
  paymentMethod: string;
};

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
  expanded = true,
  onToggleExpand,
  outsideRoute = false,
}: {
  task: DriverTask;
  phase: "pickup" | "delivery";
  stage?: string;
  /** @deprecated — `onToggleExpand` + `expanded` ishlatilsin (bitta karta). */
  onCollapse?: () => void;
  /** Yetkazish «Mashinada» — reysdagi o‘rin (0-based). */
  routeIndex?: number;
  routeTotal?: number;
  /** Reys taxmini — yetib borish vaqti, masofa, ulgurish (`driver-route-plan.ts`). */
  routeEstimate?: RouteStopEstimate;
  /**
   * «Bugungi reys» — o'rin umumiy navbatda saqlanadi (tur reysida emas),
   * shuning uchun surishni ro'yxat o'zi bajaradi.
   */
  onRouteMove?: (direction: "up" | "down") => void;
  /** «Bugungi reys» — tur belgisi (olib kelish / yetkazish). */
  showPhase?: boolean;
  /**
   * Yig'ilgan/ochiq — BITTA kartada. Compact ↔ Full almashtirish
   * ichini sakratardi; shuning uchun holat shu yerda.
   */
  expanded?: boolean;
  onToggleExpand?: () => void;
  /** Reysdan tashqari (ertaga…) — o'rin raqami yo'q. */
  outsideRoute?: boolean;
}) {
  const fold = onToggleExpand ?? onCollapse;
  const isExpanded = onToggleExpand ? expanded : true;
  const showCollapsed = Boolean(fold) && !isExpanded;
  const { t } = useTranslation();
  const { formatDateTime } = useFormatDate();
  const dutyInfo = useMyDuty(stage === "pool").data;
  const offHours =
    stage === "pool" &&
    !!dutyInfo &&
    isOffHoursWindow(orderTimeWindow(task, phase), dutyInfo.visitStart, dutyInfo.visitEnd);
  const claimPickup = useClaimPickup();
  const releasePickupClaim = useReleaseClaim();
  const claimDelivery = useClaimDelivery();
  const releaseDeliveryClaim = useReleaseDeliveryClaim();
  const claim = phase === "delivery" ? claimDelivery : claimPickup;
  const releaseClaim =
    phase === "delivery" ? releaseDeliveryClaim : releasePickupClaim;
  const enRoute = useConfirmEnRoute();
  const undoEnRoute = useUndoEnRoute();
  const confirmInVan = useConfirmPickupInVan();
  const undoInVan = useUndoPickupInVan();
  const recordPickup = useRecordPickupItems();
  const labelGate = useLabelGate();
  const labelsBlocked = useLabelsBlocked(task.id, 'pickup');
  const contractBlocked = useContractBlocked(task.id);
  const updatePickupOrderType = useUpdatePickupOrderType();
  const setPickupEvidence = useSetPickupItemEvidence();
  const completePickup = useCompletePickup();
  const undoCompletePickup = useUndoCompletePickup();
  const startDelivery = useStartDelivery();
  const moveRouteStop = useMoveDriverStop(phase);
  const tripPaused = useDriverTrip().data?.mode === "paused";
  // Yuklash tugaguncha «Yo'lga chiqish» — sexdagi ish bilan zid.
  const loadingVan = useDriverFlow().step === "load";
  const [itemsOpen, setItemsOpen] = useState(false);
  const activeStop = useTasksSummary().data?.activeStop ?? null;
  // Navbatdan olish ish kunini talab qiladi — tepadagi «Ishni boshlash».
  const dutyActive = isDutyActive(useMyDuty().data);
  const releaseWorkshop = useReleaseWorkshop();
  const undoWorkshopDispatch = useUndoWorkshopDispatch();
  const undoDeliveryEnRoute = useUndoDeliveryEnRoute();
  const completeDelivery = useCompleteDelivery();
  const markArrived = useMarkArrived();
  const [visitFailedOpen, setVisitFailedOpen] = useState(false);
  // Reys tartibi — ota routeIndex bersa (Hozirgi ish / bosqich ro'yxati).
  // «Mashinamda» inventar routeIndex bermaydi → ↑↓ va stop # chiqmaydi.
  const showRouteOrder =
    (isDriverRouteStage(phase, stage) || onRouteMove != null) &&
    routeIndex != null &&
    (routeTotal ?? 0) > 1;
  const collectAdvance = useCollectAdvance();
  const updateAdvance = useUpdateAdvance();
  const cancelAdvance = useCancelAdvance();
  const uploadReceipt = useUploadPaymentReceipt();
  const returnToStorage = useReturnToStorage();
  const returnForRewash = useReturnItemsForRewash();
  const { data: formData } = useOrderFormData();
  const { paymentMethods } = useLabels();
  const { data: branding } = useCompanyBranding();
  const onlineClick = Boolean(branding?.clickOnlineReady);

  const driverTaskStatus: Record<string, string> = {
    driver_pickup_pending: t("tasks.driver.taskStatus.pickupPending"),
    driver_pickup_en_route: t("tasks.driver.taskStatus.pickupEnRoute"),
    driver_pickup_at_customer: t("tasks.driver.taskStatus.pickupAtCustomer"),
    driver_pickup_in_van: t("tasks.driver.taskStatus.pickupInVan"),
    driver_pickup_pending_intake: t(
      "tasks.driver.taskStatus.pickupPendingIntake",
    ),
    driver_pickup_accepted: t("tasks.driver.taskStatus.pickupAccepted"),
    driver_delivery_scheduled: t("tasks.driver.taskStatus.deliveryScheduled"),
    driver_delivery_in_van: t("tasks.driver.taskStatus.deliveryInVan"),
    driver_delivery_en_route: t("tasks.driver.taskStatus.deliveryEnRoute"),
    driver_delivery_at_customer: t(
      "tasks.driver.taskStatus.deliveryAtCustomer",
    ),
    driver_delivery_pending_intake: t(
      "tasks.driver.taskStatus.deliveryPendingIntake",
    ),
    driver_delivery_done: t("tasks.driver.taskStatus.deliveryDone"),
  };
  const displayStatusKey = getDriverTaskStatusKey(task, phase, stage);
  const pickupPendingIntake =
    phase === "pickup" &&
    (stage === "picked_up" || stage === "in_van") &&
    isDriverPickupPendingIntake(task);
  /**
   * Sexga topshirdim, qabul qiluvchi hali tasdiqlamadi — gilam mashinada
   * bo'lishi mumkin. Vazifa haydovchida qoladi va u bekor qila oladi.
   */
  const awaitingIntakeConfirm =
    phase === "pickup" &&
    stage === "in_van" &&
    isDriverPickupPendingIntake(task);
  const deliveryCompleted =
    phase === "delivery" &&
    (stage === "delivered" || isDeliveryCompleted(task));

  const [lines, setLines] = useState([createPickupLine()]);
  // Olib kelish: buyumlar saqlangach ro'yxat ko'rinadi; "Buyumlarni o'zgartirish" editorni qaytaradi.
  const [editingPickup, setEditingPickup] = useState(false);
  // Nuqson dialogi uchun tanlangan buyum + ko'p rasm + izoh.
  const [evidenceItem, setEvidenceItem] = useState<DriverTaskItem | null>(null);
  const [defectPhotos, setDefectPhotos] = useState<string[]>([]);
  const [defectNote, setDefectNote] = useState("");
  const [paymentOpen, setPaymentOpen] = useState(false);
  const [advanceOpen, setAdvanceOpen] = useState(false);
  const [editingAdvanceId, setEditingAdvanceId] = useState<string | null>(null);
  const [advanceMode, setAdvanceMode] = useState<AdvanceDialogMode>("full");
  // Chek (kvitansiya) rasmi URL'i — click/terminal to'lovlari uchun ixtiyoriy.
  const [receiptUrl, setReceiptUrl] = useState<string | null>(null);
  /** Avansni tahrirlashda — kartaga o'tkazma qaysi kartaga. */
  const [advanceCardId, setAdvanceCardId] = useState<string | null>(null);
  const [confirmCancelAdvance, setConfirmCancelAdvance] = useState<
    null | "cash" | "online"
  >(null);
  const [confirmClaim, setConfirmClaim] = useState(false);
  const [confirmEnRoute, setConfirmEnRoute] = useState(false);
  const [confirmReleaseClaim, setConfirmReleaseClaim] = useState(false);
  const [transferOpen, setTransferOpen] = useState(false);
  const [confirmUndoEnRoute, setConfirmUndoEnRoute] = useState(false);
  const [confirmLoadInVan, setConfirmLoadInVan] = useState(false);
  const [confirmUndoInVan, setConfirmUndoInVan] = useState(false);
  const [confirmStartDelivery, setConfirmStartDelivery] = useState(false);
  const [confirmWorkshopRelease, setConfirmWorkshopRelease] = useState(false);
  const [confirmRejectStaffDispatch, setConfirmRejectStaffDispatch] =
    useState(false);
  const [confirmUndoDriverDispatch, setConfirmUndoDriverDispatch] =
    useState(false);
  const [confirmUndoDeliveryEnRoute, setConfirmUndoDeliveryEnRoute] =
    useState(false);
  const [confirmCompletePickup, setConfirmCompletePickup] = useState(false);
  const [confirmUndoCompletePickup, setConfirmUndoCompletePickup] =
    useState(false);
  const [confirmSwitchOrderType, setConfirmSwitchOrderType] = useState(false);
  const [locationOpen, setLocationOpen] = useState(false);
  const [returnStorageOpen, setReturnStorageOpen] = useState(false);
  const [confirmUndoReturn, setConfirmUndoReturn] = useState(false);
  const undoReturnHandover = useUndoReturnHandover();
  /**
   * Sexga qaytardim, sex hali tasdiqlamadi — gilam mashinada bo'lishi
   * mumkin. Vazifa haydovchida turadi va u bekor qila oladi.
   */
  const awaitingReturnConfirm = Boolean(task.returnHandedAt);
  const [returnNote, setReturnNote] = useState("");
  const [returnCategory, setReturnCategory] = useState<RewashCategory | "">("");
  const [returnExtra, setReturnExtra] = useState<RewashCategory[]>([]);
  /*
   * Haydovchi qaytarishda tanlaydigan taqdir.
   *
   * `null` — HALI TANLANMAGAN, `'unknown'` — «bilmayman, rahbar hal
   * qilsin». Ikkalasi bitta qiymat (`''`) bo'lganda «Bilmayman» ni tanlab
   * bo'lmasdi: u tanlangandek ko'rinardi (boshlang'ich qiymat bilan mos
   * tushardi), lekin tugma «tanlanmagan» deb o'chiq turaverardi.
   */
  const [returnDisposition, setReturnDisposition] = useState<
    "storage" | "rewash" | "reschedule" | "unknown" | null
  >(null);
  const [returnPhotos, setReturnPhotos] = useState<string[]>([]);
  const [returnExpectedAt, setReturnExpectedAt] = useState("");
  // Qayta yuvish tanlanganda — qaysi buyumlar qayta yuviladi (qolganlari mijozda qoladi).
  const [returnItemIds, setReturnItemIds] = useState<string[]>([]);
  const services = useMemo(
    () => catalogForFulfillment(formData?.services ?? [], "workshop"),
    [formData?.services],
  );
  const readOnly =
    (phase === "pickup" && stage === "picked_up") ||
    (phase === "delivery" && stage === "delivered");
  const elapsedContext = getDriverElapsedContext(phase, stage);
  const stageInVan = stage === "in_van";
  // Gilam mijozdan olingan (mashinada yoki sexga topshirilgan).
  const pickupTaken = phase === "pickup" && (stage === "in_van" || stage === "picked_up");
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
  const pickupPayload = buildPickupPayload(lines);
  const canSubmitPickup = pickupPayload.length > 0;

  const waiverSettings = useWaiverSettings();
  const paymentSchema = useMemo(
    () => makeCompletePaymentSchema(waiverSettings.autoLimit),
    [waiverSettings.autoLimit],
  );
  const paymentForm = useForm<CompletePaymentFormData>({
    resolver: zodResolver(paymentSchema),
    defaultValues: { lines: [] },
  });

  // `watch()` o'rniga `useWatch` — React Compiler uni memoizatsiya qila oladi.

  const advanceForm = useForm<AdvanceFormData>({
    defaultValues: {
      lines: [],
      amount: "",
      paymentMethod: "cash",
    },
  });

  const advancePaymentMethod = useWatch({
    control: advanceForm.control,
    name: "paymentMethod",
  });
  const { submitCount: advanceSubmitCount } = useFormState({
    control: advanceForm.control,
  });

  const deliveryRemaining =
    task.totalAmount != null && task.paidAmount != null
      ? Math.max(
          0,
          Number(task.totalAmount) -
            Number(task.paidAmount) -
            Number(task.waivedAmount ?? 0),
        )
      : null;
  const advanceRemaining = resolveAdvanceRemaining(
    task.totalAmount,
    task.paidAmount,
    orderItemsForPricingCheck(task.items),
  );
  // Onlayn Click: oynaning BITTA asosiy tugmasi (naqdni saqlash / havola).
  const onlineAdvance = useOnlineAdvance(task.id, advanceRemaining);
  const advanceChannel = useWatch({
    control: advanceForm.control,
    name: "channel",
  });
  // Haydovchi kassaga topshirishi kerak bo'lgan naqd (o'zi yig'gan, hali topshirmagan).
  // Bu mijoz qarzidan farq qiladi: qolgan summa mijoz qarzi, haydovchiga aloqasi yo'q.
  const pendingCash = Number(task.pendingCashAmount ?? 0);
  const pendingClick = Number(task.pendingClickAmount ?? 0);

  const pricedItems = useMemo(
    () =>
      task.items.map((item) => ({
        id: item.id,
        shortId: item.shortId,
        itemStatus: item.itemStatus,
        serviceName: item.serviceName ?? "—",
        serviceId: item.serviceId,
        unitType: item.unitType,
        servicePricePerUnit: item.servicePricePerUnit ?? null,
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

  useEffect(() => {
    if (!paymentOpen || deliveryRemaining == null) return;
    paymentForm.reset({
      lines: defaultCollectTenderLines(deliveryRemaining, onlineClick),
      debtDueAt: "",
      waiveAmount: "",
      waiveReason: "",
      waiveType: undefined,
    });
  }, [paymentOpen, deliveryRemaining, paymentForm, onlineClick]);

  // Avans cheki (bitta usul) — TenderLinesInput'dan mustaqil, faqat avans oynasi uchun.
  const handleAdvanceReceipt = (file: File) => {
    uploadReceipt.mutate(file, { onSuccess: (url) => setReceiptUrl(url) });
  };

  const submitPickup = async () => {
    if (!canSubmitPickup) return;
    await recordPickup.mutateAsync({ orderId: task.id, lines: pickupPayload });
    setEditingPickup(false);
  };

  const openEvidence = (item: DriverTaskItem) => {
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

  const submitDeliveryWithPayment = async (data: CompletePaymentFormData) => {
    await completeDelivery.mutateAsync({ orderId: task.id, payment: data });
    setPaymentOpen(false);
  };

  const toggleReturnItem = (itemId: string) => {
    setReturnItemIds((prev) =>
      prev.includes(itemId)
        ? prev.filter((id) => id !== itemId)
        : [...prev, itemId],
    );
  };

  const openReturnDialog = () => {
    // Oyna har safar TANLANMAGAN holatda ochiladi — «Bilmayman» oldindan
    // tanlangandek ko'rinmasin.
    setReturnDisposition(null);
    setReturnNote("");
    setReturnCategory("");
    setReturnExtra([]);
    setReturnPhotos([]);
    setReturnExpectedAt("");
    // Qayta yuvishda haydovchi sifatsiz buyumlarni o'zi belgilaydi.
    setReturnItemIds([]);
    setReturnStorageOpen(true);
  };

  const submitReturn = async () => {
    if (returnDisposition === "rewash") {
      // Tanlangan buyumlar qayta yuvishga (qolganlari mijozda qoladi).
      if (!returnItemIds.length) return;
      if (!canSubmitRewash(returnCategory, returnNote)) return;
      await returnForRewash.mutateAsync({
        orderId: task.id,
        itemIds: returnItemIds,
        category: returnCategory,
        extraCategories: returnExtra.length ? returnExtra : undefined,
        note: returnNote.trim() || undefined,
        photos: returnPhotos.length ? returnPhotos : undefined,
      });
    } else {
      await returnToStorage.mutateAsync({
        orderId: task.id,
        // «Bilmayman» — serverga taqdir yuborilmaydi: qabulda rahbar
        // tanlaydi (backend uni `unknown` deb emas, YO'Q deb kutadi).
        disposition:
          returnDisposition && returnDisposition !== "unknown"
            ? returnDisposition
            : undefined,
        note: returnNote.trim() || undefined,
        expectedRetrievalAt:
          returnDisposition === "storage"
            ? returnExpectedAt || undefined
            : undefined,
      });
    }
    setReturnStorageOpen(false);
  };

  const openAdvance = (mode: AdvanceDialogMode) => {
    setEditingAdvanceId(null);
    setAdvanceMode(mode);
    onlineAdvance.reset();
    setReceiptUrl(null);
    advanceForm.reset({
      lines: defaultAdvanceTenderLines(
        advanceRemaining,
        onlineClick || mode !== "full",
      ),
      amount: "",
      paymentMethod: "cash",
    });
    setAdvanceOpen(true);
  };

  const openEditAdvance = () => {
    if (!task.pendingAdvance) return;
    setEditingAdvanceId(task.pendingAdvance.id);
    setAdvanceMode("full");
    setReceiptUrl(task.pendingAdvance.receiptUrl ?? null);
    setAdvanceCardId(task.pendingAdvance.placeId ?? null);
    advanceForm.reset({
      lines: [],
      amount: task.pendingAdvance.amount,
      paymentMethod: task.pendingAdvance.paymentMethod,
    });
    setAdvanceOpen(true);
  };

  const submitAdvance = async (data: AdvanceFormData) => {
    if (editingAdvanceId) {
      const amount = Number(data.amount);
      if (!amount || amount <= 0) return;
      if (data.paymentMethod !== "cash" && !receiptUrl?.trim()) {
        advanceForm.setError("root", {
          message: t("payment.tender.receiptRequired"),
        });
        return;
      }
      const receipt =
        data.paymentMethod !== "cash" ? (receiptUrl ?? undefined) : undefined;
      await updateAdvance.mutateAsync({
        paymentId: editingAdvanceId,
        amount,
        paymentMethod: data.paymentMethod,
        receiptUrl: receipt,
        placeId: data.paymentMethod === "click" ? advanceCardId : null,
      });
    } else if (onlineClick) {
      const outcome = await onlineAdvance.submit(data, (message) =>
        advanceForm.setError("advanceAmount", { message }),
      );
      if (outcome.kind === "stay") return;
      if (outcome.kind === "cash") {
        await collectAdvance.mutateAsync({
          orderId: task.id,
          lines: outcome.lines.map((l) => ({
            paymentMethod: l.paymentMethod,
            amount: Number(l.amount),
          })),
        });
      }
    } else {
      const lines = (data.lines ?? [])
        .map((l) => ({
          paymentMethod: l.paymentMethod,
          amount: Number(l.amount) || 0,
          receiptUrl:
            l.paymentMethod !== "cash" ? l.receiptUrl || undefined : undefined,
          placeId:
            l.paymentMethod === "click" ? l.placeId || undefined : undefined,
        }))
        .filter((l) => l.amount > 0.01);
      if (lines.length === 0) return;
      if (nonCashTenderMissingReceipt(data.lines ?? [])) {
        advanceForm.setError("lines", {
          message: t("payment.tender.receiptRequired"),
        });
        return;
      }
      await collectAdvance.mutateAsync({
        orderId: task.id,
        lines,
      });
    }
    setAdvanceOpen(false);
    setEditingAdvanceId(null);
    setReceiptUrl(null);
    advanceForm.reset({
      lines: [],
      amount: "",
      paymentMethod: "cash",
    });
  };

  // Avans olib ketish paytida qabul qilinadi: buyumlar kiritilgan, hali
  // yetkazishga chiqmagan o'ziga tayinlangan buyurtma.
  const atCustomer =
    !readOnly &&
    phase === "pickup" &&
    stage === "en_route" &&
    task.status === "in_transit";
  // Mijoz manzilidagi qadam: «Yo'lda» → (Yetib keldim) → «Mijoz oldida».
  // Eshikdagi ishlar faqat yetib kelgach ochiladi (`driver-stop.ts`).
  const stop = readOnly ? "other" : driverStopState(task, phase, stage);
  const atDoor = stop === "at_customer";
  const canMarkArrived = stop === "en_route" && task.isAssignedToMe;
  const inVan =
    !readOnly &&
    phase === "pickup" &&
    stage === "in_van" &&
    task.status === "in_transit";

  const nextOrderType = task.orderType === "express" ? "standard" : "express";
  const canSwitchOrderType = atCustomer && atDoor && task.isAssignedToMe;

  const advancePickupWindow =
    atCustomer && task.isAssignedToMe && task.items.length > 0;
  // Qaysi avans tugmasi chiqishi — web/mobil, haydovchi/sex uchun bitta qoida.
  const advanceActions = resolveAdvanceActions({
    onlineClick,
    window: advancePickupWindow,
    hasAdvance: !!task.hasAdvance,
    pendingAdvance: !!task.pendingAdvance,
    pendingOnlineAdvance: !!task.pendingOnlineAdvance,
    remaining: advanceRemaining,
    pricingIncomplete: isOrderPricingIncomplete(
      orderItemsForPricingCheck(task.items),
    ),
  });
  const canEditAdvance = advanceActions.edit;

  const pickupEditing =
    atCustomer && atDoor && (task.items.length === 0 || editingPickup);

  const pickupAtCustomer =
    atCustomer && atDoor && task.items.length > 0 && !editingPickup;

  const pickupReady = inVan && task.items.length > 0;

  const canClaim =
    !readOnly &&
    ((phase === "pickup" && task.status === "pending" && !task.driverId) ||
      (phase === "delivery" &&
        task.status === "ready_for_delivery" &&
        !task.deliveryDriverId));
  const canMarkEnRoutePickup =
    !readOnly &&
    phase === "pickup" &&
    task.status === "pending" &&
    task.isAssignedToMe;
  // Kim bergan: dispetcher biriktirgan (`manual`) bo'lsa qaytarish —
  // dispetcherga so'rov, boshqaga berish yo'q.
  const pinned = task.assignSource === "manual";
  // Xato egallash — olib kelishda hali yo‘lda emas; yetkazishda sexdan
  // olinmagan va dual topshirish boshlanmagan.
  const canReleaseClaim =
    canMarkEnRoutePickup ||
    (!readOnly &&
      phase === "delivery" &&
      task.status === "ready_for_delivery" &&
      task.isAssignedToMe &&
      !task.workshopReleasedAt &&
      !task.workshopDispatchDriverAt &&
      !task.workshopDispatchStaffAt);
  // «Yo‘lda»ni bekor — faqat buyumlar hali saqlanmagan bo‘lsa.
  const canUndoEnRoute =
    !readOnly &&
    phase === "pickup" &&
    task.status === "in_transit" &&
    task.isAssignedToMe &&
    task.items.length === 0 &&
    !editingPickup;
  // Sexdan qabul — faqat o‘ziga biriktirilgan (backend ham shuni talab qiladi).
  const canClaimWorkshop =
    !readOnly &&
    phase === "delivery" &&
    task.status === "ready_for_delivery" &&
    !task.workshopReleasedAt &&
    !task.workshopDispatchDriverAt &&
    task.isAssignedToMe;
  const awaitingStaffAfterClaim =
    !readOnly &&
    phase === "delivery" &&
    task.status === "ready_for_delivery" &&
    !task.workshopReleasedAt &&
    !!task.workshopDispatchDriverAt &&
    task.isAssignedToMe;
  const staffAlreadyHanded = !!task.workshopDispatchStaffAt;
  const showDispatchProgress =
    phase === "delivery" &&
    task.status === "ready_for_delivery" &&
    !task.workshopReleasedAt &&
    task.isAssignedToMe;
  const canRejectStaffDispatch = canClaimWorkshop && staffAlreadyHanded;
  // Sexdan olish — joy InfoPanel qatori (ombor / javon), sex kartasidagi kabi.
  const showWorkshopPlace =
    canClaimWorkshop || awaitingStaffAfterClaim || showDispatchProgress;
  const workshopWarehouse = (
    task as { warehouseLocation?: string | null }
  ).warehouseLocation?.trim();
  const workshopRacks = showWorkshopPlace
    ? [
        ...new Set(
          task.items
            .map((item) => item.rackNumber?.trim())
            .filter((x): x is string => Boolean(x)),
        ),
      ]
    : [];
  const canStartDelivery =
    !readOnly &&
    phase === "delivery" &&
    task.status === "ready_for_delivery" &&
    !!task.workshopReleasedAt &&
    task.isAssignedToMe;
  const canCompleteDelivery =
    !readOnly &&
    phase === "delivery" &&
    task.status === "out_for_delivery" &&
    !deliveryCompleted;
  const canUndoDeliveryEnRoute = canCompleteDelivery && task.isAssignedToMe;

  const secondaryActions: TaskCardSecondaryAction[] = [];
  // Mijoz topilmasa — boshqa haydovchiga «qaytarish» emas, operatorga.
  if (phase === "pickup" && stage === "en_route" && dutyActive) {
    secondaryActions.push({
      key: "visitFailed",
      label: t("dispatch.visitFailed.action"),
      icon: UserX,
      onClick: () => setVisitFailedOpen(true),
    });
  }
  // Reys tartibi — pastida ikonkali qator (uzun «Reysda yuqoriga» CTA
  // yonida chalkashtirardi). To'xtashda o'chiriladi.
  if (canReleaseClaim) {
    // Dispetcher biriktirganini haydovchi o'zi qaytarmaydi va boshqaga
    // bermaydi — faqat dispetcherga so'rov (`dispatch-rules.ts`).
    if (!pinned) {
      secondaryActions.push({
        key: "transfer",
        label: t("dispatch.transfer.action"),
        icon: Repeat,
        onClick: () => setTransferOpen(true),
      });
    }
    secondaryActions.push({
      key: "release-claim",
      label: t(pinned ? "dispatch.return.actionRequest" : "dispatch.return.action"),
      icon: Undo2,
      destructive: !pinned,
      onClick: () => setConfirmReleaseClaim(true),
      disabled: releaseClaim.isPending,
    });
  }
  if (canUndoEnRoute) {
    secondaryActions.push({
      key: "undo-en-route",
      label: t("tasks.actions.undoEnRoute"),
      icon: Undo2,
      destructive: true,
      onClick: () => setConfirmUndoEnRoute(true),
      disabled: undoEnRoute.isPending,
    });
  }
  if (canSwitchOrderType) {
    secondaryActions.push({
      key: "switch-order-type",
      label:
        nextOrderType === "express"
          ? t("tasks.actions.switchToExpress")
          : t("tasks.actions.switchToStandard"),
      icon: Zap,
      onClick: () => setConfirmSwitchOrderType(true),
      disabled: updatePickupOrderType.isPending,
    });
  }
  if (pickupAtCustomer) {
    secondaryActions.push({
      key: "edit-items",
      label: t("tasks.actions.editPickupItems"),
      icon: Pencil,
      onClick: () => {
        // Intake dagi kabi: tahrir ochilganda bo'sh forma emas, saqlangan
        // buyumlar — aks holda oldingi kiritish yo'qolib ketadi.
        setLines(pickupLinesFromItems(task.items));
        setEditingPickup(true);
      },
      disabled: recordPickup.isPending,
    });
  }
  if (inVan) {
    secondaryActions.push({
      key: "undo-in-van",
      label: t("tasks.actions.undoPickupInVan"),
      icon: Undo2,
      destructive: true,
      onClick: () => setConfirmUndoInVan(true),
      disabled: undoInVan.isPending,
    });
  }
  if (awaitingIntakeConfirm) {
    secondaryActions.push({
      key: "undo-complete-pickup",
      label: t("tasks.actions.undoCompletePickup"),
      icon: Undo2,
      destructive: true,
      onClick: () => setConfirmUndoCompletePickup(true),
      disabled: undoCompletePickup.isPending,
    });
  }
  if (advanceActions.open) {
    const mode = advanceActions.open;
    secondaryActions.push({
      key: "collect-advance",
      label: advanceActions.first
        ? t("tasks.driver.collectAdvance")
        : mode === "cashOnly"
          ? t("tasks.driver.addCashAdvance")
          : mode === "clickOnly"
            ? t("tasks.driver.addClickAdvance")
            : t("tasks.driver.addMoreAdvance"),
      icon: mode === "clickOnly" ? Smartphone : Banknote,
      onClick: () => openAdvance(mode),
      disabled: collectAdvance.isPending,
    });
  }
  if (canEditAdvance) {
    secondaryActions.push({
      key: "edit-advance",
      label: onlineClick
        ? t("tasks.driver.editCashAdvance")
        : t("tasks.driver.editAdvance"),
      icon: Banknote,
      onClick: openEditAdvance,
      disabled: updateAdvance.isPending,
    });
    secondaryActions.push({
      key: "cancel-advance",
      label: onlineClick
        ? t("tasks.driver.cancelCashAdvance")
        : t("tasks.driver.cancelAdvance"),
      icon: Ban,
      onClick: () => setConfirmCancelAdvance("cash"),
      disabled: cancelAdvance.isPending,
      destructive: true,
    });
  }
  if (task.pendingOnlineAdvance) {
    secondaryActions.push({
      key: "cancel-online-advance",
      label: t("tasks.driver.cancelOnlineAdvance"),
      icon: Ban,
      onClick: () => setConfirmCancelAdvance("online"),
      disabled: cancelAdvance.isPending,
      destructive: true,
    });
  }
  if (canUndoDeliveryEnRoute) {
    secondaryActions.push({
      key: "undo-delivery-en-route",
      label: t("tasks.actions.undoEnRoute"),
      icon: Undo2,
      destructive: true,
      onClick: () => setConfirmUndoDeliveryEnRoute(true),
      disabled: undoDeliveryEnRoute.isPending,
    });
  }
  if (canCompleteDelivery && !awaitingReturnConfirm) {
    secondaryActions.push({
      key: "return",
      label: t("tasks.driver.returnSubmit"),
      icon: Archive,
      onClick: openReturnDialog,
      disabled: returnToStorage.isPending,
    });
  }
  if (awaitingReturnConfirm) {
    secondaryActions.push({
      key: "undo-return",
      label: t("tasks.driver.returnUndoAction"),
      icon: Undo2,
      destructive: true,
      onClick: () => setConfirmUndoReturn(true),
      disabled: undoReturnHandover.isPending,
    });
  }
  // Manzil: faqat mijozga borayotganda/u yerda. Olib kelingan yoki
  // yetkazilgandan keyin kerak emas — boshqa joydan tuzatiladi.
  const canUpdateLocation =
    !readOnly &&
    !!task.customer?.id &&
    ((phase === "pickup" &&
      (task.status === "pending" || stage === "en_route")) ||
      (phase === "delivery" &&
        !deliveryCompleted &&
        (task.status === "ready_for_delivery" ||
          task.status === "out_for_delivery")));
  // Nuqta bor, lekin ofisdan taxminan qo'yilgan — haydovchi aniqlashtiradi.
  const markExactPin =
    dutyActive && canUpdateLocation && task.customer?.locationApprox === true;
  const doorActionNeedsPin =
    needsCustomerMapPin(
      task.customer?.locationLat,
      task.customer?.locationLng,
    ) &&
    (pickupAtCustomer || (canCompleteDelivery && atDoor));
  const openMapPinOr = (next: () => void) => {
    if (doorActionNeedsPin && canUpdateLocation) {
      setLocationOpen(true);
      return;
    }
    next();
  };
  let primaryAction: ReactNode = null;
  // Bir vaqtda bitta mijozga yo'lga chiqiladi — boshqa manzil yo'lda bo'lsa
  // tugma o'rniga O'SHA manzil va unga o'tish (server ham rad etadi).
  const blockedBy =
    (canMarkEnRoutePickup || canStartDelivery) &&
    activeStop &&
    activeStop.orderId !== task.id &&
    // Bitta tashrif: o'sha joydagi ikkinchi ish to'silmaydi (server bilan bir qoida).
    !sameSpot(activeStop, {
      lat: task.customer?.locationLat ?? null,
      lng: task.customer?.locationLng ?? null,
    })
      ? activeStop
      : null;
  if (blockedBy) {
    primaryAction = (
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-card px-3 py-2.5 dark:border-white/15">
        <p className="text-sm text-muted-foreground">
          {t(
            blockedBy.leg === "delivery"
              ? "tasks.driver.activeStopDelivery"
              : "tasks.driver.activeStopPickup",
            { number: blockedBy.orderNumber },
          )}
        </p>
        <Button asChild size="sm" variant="outline">
          <Link to="/tasks">
            {t("tasks.driver.activeStopOpen", { number: blockedBy.orderNumber })}
          </Link>
        </Button>
      </div>
    );
  } else if (
    !dutyActive &&
    (canClaim ||
      canMarkEnRoutePickup ||
      canMarkArrived ||
      canClaimWorkshop ||
      canStartDelivery ||
      canCompleteDelivery)
  ) {
    // Reja ko'rinadi — telefon/yo'lga chiqish ish kuni ochilgach.
    primaryAction = (
      <InfoCallout tone="info" title={t("dispatch.duty.startFirstTitle")}>
        {t("dispatch.duty.startFirstHint")}
      </InfoCallout>
    );
  } else if (
    tripPaused &&
    (canMarkEnRoutePickup ||
      canMarkArrived ||
      canClaimWorkshop ||
      canStartDelivery ||
      canCompleteDelivery)
  ) {
    // To'xtash (yoqilg'i/tushlik) — ish amali emas, avval «Davom etish».
    primaryAction = (
      <InfoCallout tone="warning" title={t("tasks.driver.trip.resumeFirstTitle")}>
        {t("tasks.driver.trip.resumeFirstHint")}
      </InfoCallout>
    );
  } else if (
    loadingVan &&
    (canMarkEnRoutePickup || canStartDelivery)
  ) {
    // Sexdan hali olinmaganlar bor — yo'lga chiqish yuklashni buzadi.
    primaryAction = (
      <InfoCallout tone="info" title={t("tasks.driver.nowScreen.loadFirstTitle")}>
        {t("tasks.driver.nowScreen.loadFirstHint")}
      </InfoCallout>
    );
  } else if (canClaim) {
    primaryAction = (
      <Button onClick={() => setConfirmClaim(true)} disabled={claim.isPending}>
        {t("tasks.actions.claim")}
      </Button>
    );
  } else if (canMarkEnRoutePickup) {
    primaryAction = (
      <Button
        onClick={() => setConfirmEnRoute(true)}
        disabled={enRoute.isPending}
      >
        {t("tasks.actions.markEnRoutePickup")}
      </Button>
    );
  } else if (canMarkArrived) {
    // «Yo'lda» qadamining YAGONA asosiy amali. Joy aniqlanmasa ham o'tadi —
    // masofa dalil bo'lib yoziladi, to'siq emas.
    primaryAction = (
      <Button
        onClick={() => {
          void getDriverLocation(5_000).then((position) =>
            markArrived.mutate({ orderId: task.id, position }),
          );
        }}
        disabled={markArrived.isPending}
      >
        <MapPinCheck className="size-4" />
        {t("tasks.actions.markArrived")}
      </Button>
    );
  } else if (pickupEditing) {
    primaryAction = (
      <>
        {task.items.length > 0 && (
          <Button
            variant="outline"
            onClick={() => setEditingPickup(false)}
            disabled={recordPickup.isPending}
          >
            {t("common.actions.cancel")}
          </Button>
        )}
        <Button
          onClick={() => void submitPickup()}
          disabled={recordPickup.isPending || !canSubmitPickup}
        >
          {t("tasks.actions.savePickupItems")}
        </Button>
        {/* O'chiq tugma sababsiz turmasin. */}
        {!canSubmitPickup ? (
          <p className="text-center text-xs text-muted-foreground">
            {t("tasks.actions.savePickupItemsHint")}
          </p>
        ) : null}
      </>
    );
  } else if (pickupAtCustomer) {
    primaryAction = (
      <Button
        onClick={() => openMapPinOr(() => setConfirmLoadInVan(true))}
        disabled={confirmInVan.isPending || labelsBlocked || contractBlocked}
      >
        <Truck className="size-4" />
        {doorActionNeedsPin
          ? t("customers.location.mapPinRequiredAction")
          : t("tasks.actions.loadPickupInVan")}
      </Button>
    );
  } else if (pickupReady) {
    primaryAction = (
      <Button
        onClick={() => setConfirmCompletePickup(true)}
        disabled={completePickup.isPending}
      >
        <Package className="size-4" />
        {t("tasks.actions.completePickup")}
      </Button>
    );
  } else if (canClaimWorkshop) {
    // Sex allaqachon bergan → «Qabul qildim»; haydovchi o'zi bosayotgan → «Qabul qilish».
    const claimLabel = t(
      staffAlreadyHanded
        ? "tasks.actions.claimWorkshopRelease"
        : "tasks.actions.claimWorkshopReady",
    );
    primaryAction = (
      <>
        <Button
          onClick={() =>
            void labelGate.guard({ orderId: task.id, step: "load" }, () =>
              setConfirmWorkshopRelease(true),
            )
          }
          disabled={releaseWorkshop.isPending}
        >
          <Package className="size-4" />
          {claimLabel}
        </Button>
        {canRejectStaffDispatch ? (
          <Button
            variant="outline"
            disabled={undoWorkshopDispatch.isPending}
            onClick={() => setConfirmRejectStaffDispatch(true)}
          >
            <Undo2 className="size-4" />
            {t("tasks.actions.rejectStaffDispatch")}
          </Button>
        ) : null}
      </>
    );
  } else if (awaitingStaffAfterClaim) {
    // Kutish matni tepada; past — o‘z «Qabul qilish» so‘rovini bekor.
    primaryAction = (
      <Button
        variant="outline"
        disabled={undoWorkshopDispatch.isPending}
        onClick={() => setConfirmUndoDriverDispatch(true)}
      >
        <Undo2 className="size-4" />
        {t("tasks.actions.undoDriverDispatch")}
      </Button>
    );
  } else if (canStartDelivery) {
    primaryAction = (
      <Button
        onClick={() => setConfirmStartDelivery(true)}
        disabled={startDelivery.isPending}
      >
        {t("tasks.actions.markEnRouteDelivery")}
      </Button>
    );
  } else if (canCompleteDelivery && atDoor) {
    primaryAction = (
      <Button
        onClick={() =>
          openMapPinOr(
            () =>
              void labelGate.guard({ orderId: task.id, step: "delivery" }, () =>
                setPaymentOpen(true),
              ),
          )
        }
        disabled={completeDelivery.isPending}
      >
        {doorActionNeedsPin
          ? t("customers.location.mapPinRequiredAction")
          : t("tasks.actions.collectPayment")}
      </Button>
    );
  }

  const hasTimeWindow =
    phase === "pickup"
      ? Boolean(task.pickupScheduledAt) && task.status === "pending"
      : Boolean(task.deliveryScheduledAt) && !deliveryCompleted;
  const deadline = resolveOrderDeadline({
    deliveryScheduledAt: task.deliveryScheduledAt,
    deliveryWindowEnd: task.deliveryWindowEnd,
    deliveryWindowKind: task.deliveryWindowKind,
    promisedAt: task.promisedAt,
    readyAt: task.readyAt,
    status: task.status,
    deliveredAt: task.deliveredAt,
    completedAt: task.completedAt,
  });
  const timing = driverCardTimingBadges({
    phase,
    hasTimeWindow,
    deadlineSource: deadline.source,
    onRoute: showRouteOrder,
    routeLate: routeEstimate?.state === "late",
  });
  const headerBadges = (
    <>
      {offHours ? (
        <span className="rounded-md bg-muted px-1.5 py-0.5 text-xs font-medium text-muted-foreground">
          {t("dispatch.offHours")}
        </span>
      ) : null}
      {timing.timeWindow && hasTimeWindow ? (
        <TimeWindowBadge
          window={orderTimeWindow(task, phase)}
          purpose={phase}
        />
      ) : null}
      {timing.deadline ? (
        <DeadlineBadge
          deliveryScheduledAt={task.deliveryScheduledAt}
          promisedAt={task.promisedAt}
          status={task.status}
          deliveredAt={task.deliveredAt}
          completedAt={task.completedAt}
          urgency={deadline.urgency}
          source={deadline.source}
          closedOutcome={deadline.closedOutcome}
        />
      ) : null}
      <OrderBadges
        orderType={task.orderType}
        isUrgent={task.isUrgent}
        reason={task.urgentReason}
        status={task.status}
        hideUrgent
      />
      <StatusBadge status={displayStatusKey} labels={driverTaskStatus} />
    </>
  );

  return (
    <Card
      className={cn(
        "overflow-hidden",
        orderCardHighlightClass({
          orderType: task.orderType,
          isUrgent: task.isUrgent,
          status: task.status,
        }),
      )}
    >
      {/* Sarlavha DOIM bir xil DOM — ochilganda almashtirilmaydi. */}
      {fold ? (
        <div className="px-4 pt-4">
          <DriverStopTitleRow
            task={task}
            phase={phase}
            routeIndex={routeIndex}
            routeTotal={routeTotal}
            expanded={isExpanded}
            onToggle={fold}
            outsideRoute={outsideRoute}
            showPhase={showPhase}
          />
        </div>
      ) : null}

      {showCollapsed ? (
        <>
          <div className="px-4 pb-4">
            <DriverStopCollapsedSummary
              task={task}
              phase={phase}
              routeIndex={routeIndex}
              routeTotal={routeTotal}
              routeEstimate={routeEstimate}
              outsideRoute={outsideRoute}
            />
          </div>
          <DriverStopCompactPrimary
            task={task}
            phase={phase}
            stage={stage}
          />
        </>
      ) : (
        <>
      <CardHeader
        className={cn(
          "space-y-3 pb-3",
          // Yig'iladigan: sarlavha bilan bir xil p-4 — p-6 sakratmasin.
          fold ? "border-b-0 p-4 pt-3" : null,
        )}
      >
        <OrderHighlightStrip
          orderType={task.orderType}
          isUrgent={task.isUrgent}
          status={task.status}
          urgentReason={task.urgentReason}
          omitExpress
        />
        {/* Yig'iladigan kartada sarlavha yuqorida — takrorlamaymiz. */}
        {fold ? (
          <>
            {showRouteOrder ? (
              <RouteEstimateLine
                estimate={routeEstimate}
                next={routeIndex === 0}
              />
            ) : null}
            <div className="flex flex-wrap items-center gap-2">
              {headerBadges}
            </div>
          </>
        ) : (
          <>
        <div
          className={cn(
            "flex items-center justify-between gap-2",
            showRouteOrder ? "flex-nowrap" : "flex-wrap",
          )}
        >
          <div className="flex min-w-0 items-center gap-3">
            {/* Reysdagi o'rin — KATTA raqam: haydovchi ro'yxatni bir qarashda
                «qayerga birinchi boraman» deb o'qisin. Kichik «3 / 8» yozuvi
                ko'zga tashlanmasdi. */}
            {showRouteOrder ? (
              <span
                className={cn(
                  "inline-flex size-8 shrink-0 items-center justify-center rounded-full text-sm font-semibold tabular-nums",
                  routeIndex === 0
                    ? "bg-primary text-primary-foreground shadow-sm"
                    : "bg-muted text-foreground/80 dark:bg-white/10",
                )}
                aria-label={t("tasks.driver.routeStop", {
                  n: routeIndex! + 1,
                  total: routeTotal!,
                })}
              >
                {routeIndex! + 1}
              </span>
            ) : null}
            <div className="min-w-0">
              <CardTitle className="flex flex-wrap items-center gap-2 text-base font-normal">
                <TaskCardOrderRef
                  orderNumber={task.orderNumber}
                  customerName={task.customer?.fullName ?? "—"}
                  orderHref={`/orders/${task.id}`}
                />
                {showPhase ? <PhaseBadge phase={phase} /> : null}
              </CardTitle>
              {showRouteOrder ? (
                <RouteEstimateLine
                  estimate={routeEstimate}
                  next={routeIndex === 0}
                />
              ) : null}
            </div>
          </div>
          {showRouteOrder ? null : (
            <div className="flex flex-wrap items-center gap-2">
              {headerBadges}
            </div>
          )}
        </div>
        {showRouteOrder ? (
          <div className="flex flex-wrap items-center gap-2 pl-11">
            {headerBadges}
          </div>
        ) : null}
          </>
        )}

        {/* Reysda («Menda» / «Mashinada») hamma karta haydovchiniki —
            «Sizga biriktirilgan» banneri har kartada takrorlanib joy olardi. */}
        {showRouteOrder ? null : (
          <DriverAssignmentHint task={task} phase={phase} />
        )}
        {showDispatchProgress ? (
          <WorkshopDispatchProgress
            staffAt={task.workshopDispatchStaffAt}
            driverAt={task.workshopDispatchDriverAt}
            hint={
              staffAlreadyHanded && canClaimWorkshop
                ? t("tasks.actions.staffWaitingHint")
                : awaitingStaffAfterClaim
                  ? t("tasks.actions.awaitingStaffDispatch")
                  : canClaimWorkshop
                    ? t("tasks.actions.driverReadyHint")
                    : t("tasks.actions.awaitingStaffDispatch")
            }
          />
        ) : null}
        {deliveryCompleted && (
          <DeliveredBanner
            pendingCashAmount={pendingCash}
            pendingClickAmount={pendingClick}
            debtRemaining={deliveryRemaining ?? 0}
          />
        )}

        <div className="space-y-2">
          {dutyActive ? (
            <TaskCardPhoneRow phone={task.customer?.phoneNumber} />
          ) : null}
          <CustomerLocationLinks
            address={task.customer?.address}
            addressDetails={task.customer?.addressDetails}
            locationLat={task.customer?.locationLat}
            locationLng={task.customer?.locationLng}
            // Taxminiy nuqtada izoh pastdagi amal blokida — ikki marta yozilmasin.
            locationSource={markExactPin ? undefined : task.customer?.locationSource}
            prominent
            onEditLocation={
              dutyActive && canUpdateLocation
                ? () => setLocationOpen(true)
                : undefined
            }
          />
          {/* Operator boshida taxminiy joy bergan — aniq joyni haydovchi
              mijoz oldida belgilaydi (keyingi safar to'g'ri boradi). */}
          {markExactPin ? (
            <InfoCallout
              tone="warning"
              title={t("customers.location.approxTitle")}
            >
              <span className="block">{t("tasks.driver.markExactHint")}</span>
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="mt-2"
                onClick={() => setLocationOpen(true)}
              >
                <MapPin className="size-4" />
                {t("tasks.driver.markExact")}
              </Button>
            </InfoCallout>
          ) : null}
          {doorActionNeedsPin && canUpdateLocation ? (
            <InfoCallout
              tone="warning"
              title={t("customers.location.missingCoords")}
            >
              {t("customers.location.mapPinRequired")}
            </InfoCallout>
          ) : null}
        </div>

        {/*
          Topshirdim — lekin qabul tasdiqlanmagan. Mas'uliyat hali
          haydovchida, shuning uchun vazifa ro'yxatdan yo'qolmaydi.
          Kutish haqida BITTA ogohlantirish yetadi — pastda takrorlanmaydi.
        */}
        {pickupPendingIntake && (
          <div className={surfaceWarning("overflow-hidden")}>
            <InfoRow
              icon={Package}
              iconTone="amber"
              label={t("tasks.driver.pendingIntakeTitle")}
              value={t("tasks.driver.pendingIntakeHint")}
            />
          </div>
        )}

        <InfoPanel>
          {readOnly ? null : atDoor && task.arrivedAt ? (
            // Eshikda — vaqt yetib kelgan paytdan («Yo'lda 17 soat» emas).
            <TaskCardElapsedRow
              startedAt={task.arrivedAt}
              elapsedMinutes={null}
              context="at_customer"
            />
          ) : stageInVan && task.stageStartedAt ? (
            // «Mashinada» — gilam QACHON olingani (tab nomini takrorlab
            // «Mashinada · Hozirgina» deyish tushunarsiz edi).
            <InfoRow
              icon={Clock}
              iconTone="neutral"
              label={t(
                phase === "pickup"
                  ? "tasks.driver.takenFromCustomer"
                  : "tasks.driver.takenFromWorkshop",
              )}
              value={takenAtText(task.stageStartedAt)}
            />
          ) : task.stageStartedAt || task.stageElapsedMinutes != null ? (
            <TaskCardElapsedRow
              startedAt={task.stageStartedAt}
              elapsedMinutes={task.stageElapsedMinutes}
              context={elapsedContext}
            />
          ) : null}
          {task.notes && (
            <InfoRow
              icon={StickyNote}
              iconTone="neutral"
              label={t("common.fields.notes")}
              value={task.notes}
            />
          )}
          {phase === "pickup" && task.driverNote && (
            <InfoRow
              icon={Truck}
              iconTone="blue"
              label={t("createOrder.fields.driverNote")}
              value={task.driverNote}
            />
          )}
          {/* Kelishilgan olib kelish vaqti — faqat gilam hali OLINMAGAN
              bo'lsa: keyin u o'tgan kelishuv, kutilayotgan vaqt emas. */}
          {phase === "pickup" && task.pickupScheduledAt && !pickupTaken && (
            <InfoRow
              icon={Calendar}
              iconTone="green"
              label={t("tasks.fields.pickupAt")}
              value={
                describeTimeWindow(t, orderTimeWindow(task, "pickup")) ??
                formatDateTime(task.pickupScheduledAt)
              }
            />
          )}
          {phase === "pickup" &&
            (stage === "picked_up" || awaitingIntakeConfirm) &&
            task.pickedUpAt && (
              <InfoRow
                icon={CheckCircle2}
                iconTone={pickupPendingIntake ? "amber" : "green"}
                label={
                  pickupPendingIntake
                    ? t("tasks.driver.handoverAt")
                    : t("tasks.driver.intakeAcceptedAt")
                }
                value={formatDateTime(task.pickedUpAt)}
              />
            )}
          {phase === "delivery" && task.deliveryScheduledAt && (
            <InfoRow
              icon={Calendar}
              iconTone="green"
              label={t("tasks.fields.deliveryAt")}
              value={
                describeTimeWindow(t, orderTimeWindow(task, "delivery")) ??
                formatDateTime(task.deliveryScheduledAt)
              }
            />
          )}
          {phase === "delivery" && task.deliveryNotes && (
            <InfoRow
              icon={MessageSquare}
              iconTone="purple"
              label={t("tasks.operator.deliveryNotes")}
              value={task.deliveryNotes}
            />
          )}
          {showWorkshopPlace && workshopWarehouse ? (
            <InfoRow
              icon={physicalLocationIcon("warehouse_location")}
              iconTone="green"
              label={t(physicalLocationLabelKey("warehouse_location"))}
              value={workshopWarehouse}
            />
          ) : null}
          {showWorkshopPlace
            ? workshopRacks.map((code) => (
                <InfoRow
                  key={code}
                  icon={physicalLocationIcon("packaging_rack")}
                  iconTone="green"
                  label={t(physicalLocationLabelKey("packaging_rack"))}
                  value={code}
                />
              ))
            : null}
          {showWorkshopPlace && !workshopWarehouse && workshopRacks.length === 0 ? (
            <InfoRow
              icon={physicalLocationIcon("packaging_rack")}
              iconTone="neutral"
              label={t("tasks.driver.workshopStop.placeLabel")}
              value={t("tasks.driver.workshopStop.noPlace")}
            />
          ) : null}

          {/* Yetkazishdan oldin: mijoz to'lashi kerak bo'lgan summa */}
          {phase === "delivery" &&
            !deliveryCompleted &&
            deliveryRemaining != null &&
            deliveryRemaining > 0 && (
              <InfoRow
                icon={Banknote}
                iconTone="amber"
                label={t("tasks.driver.amountDue")}
                value={formatMoney(String(deliveryRemaining))}
              />
            )}
          {/* Oldindan olingan avans — «to‘lov» deb chalkashtirilmasin */}
          {phase === "delivery" &&
            !deliveryCompleted &&
            Number(task.advanceTotal ?? 0) > 0 && (
              <InfoRow
                icon={Banknote}
                iconTone="green"
                label={t("tasks.driver.advanceCollectedLabel")}
                value={
                  task.advanceCollectedAt
                    ? `${formatMoney(task.advanceTotal ?? "0")} · ${formatDateTime(task.advanceCollectedAt)}`
                    : formatMoney(task.advanceTotal ?? "0")
                }
              />
            )}
          {phase === "pickup" && task.pendingOnlineAdvance?.paymentUrl ? (
            <PendingClickPayTrigger
              paymentUrl={task.pendingOnlineAdvance.paymentUrl}
              label={t(clickLinkLabelKey(task.pendingOnlineAdvance, true))}
              amount={task.pendingOnlineAdvance.amount}
              paymentId={task.pendingOnlineAdvance.id}
              orderId={task.id}
              customerPhone={task.customer?.phoneNumber}
              asAdvance
            />
          ) : phase === "pickup" && task.pendingOnlineAdvance ? (
            <InfoRow
              icon={Smartphone}
              iconTone="amber"
              label={t(clickLinkLabelKey(task.pendingOnlineAdvance, true))}
              value={formatMoney(task.pendingOnlineAdvance.amount)}
            />
          ) : null}
          {phase === "delivery" &&
          !deliveryCompleted &&
          task.pendingOnlineAdvance?.paymentUrl ? (
            <PendingClickPayTrigger
              paymentUrl={task.pendingOnlineAdvance.paymentUrl}
              label={t(clickLinkLabelKey(task.pendingOnlineAdvance, true))}
              amount={task.pendingOnlineAdvance.amount}
              paymentId={task.pendingOnlineAdvance.id}
              orderId={task.id}
              customerPhone={task.customer?.phoneNumber}
              asAdvance
            />
          ) : phase === "delivery" &&
            !deliveryCompleted &&
            task.pendingOnlineAdvance ? (
            <InfoRow
              icon={Smartphone}
              iconTone="amber"
              label={t(clickLinkLabelKey(task.pendingOnlineAdvance, true))}
              value={formatMoney(task.pendingOnlineAdvance.amount)}
            />
          ) : null}
          {phase === "delivery" &&
          !deliveryCompleted &&
          task.pendingOnlinePayment?.paymentUrl ? (
            <PendingClickPayTrigger
              paymentUrl={task.pendingOnlinePayment.paymentUrl}
              label={t(clickLinkLabelKey(task.pendingOnlinePayment, false))}
              amount={task.pendingOnlinePayment.amount}
              paymentId={task.pendingOnlinePayment.id}
              orderId={task.id}
              customerPhone={task.customer?.phoneNumber}
              asAdvance={false}
            />
          ) : phase === "delivery" &&
            !deliveryCompleted &&
            task.pendingOnlinePayment ? (
            <InfoRow
              icon={Smartphone}
              iconTone="amber"
              label={t(clickLinkLabelKey(task.pendingOnlinePayment, false))}
              value={formatMoney(task.pendingOnlinePayment.amount)}
            />
          ) : null}
          {/* Yetkazilgandan keyin: kutilayotgan to'lovlar usul bo'yicha alohida */}
          {phase === "delivery" && deliveryCompleted && pendingCash > 0 && (
            <InfoRow
              icon={Banknote}
              iconTone="amber"
              label={t("tasks.driver.cashToHandover")}
              value={formatMoney(String(pendingCash))}
            />
          )}
          {phase === "delivery" && deliveryCompleted && pendingClick > 0 && (
            <InfoRow
              icon={Smartphone}
              iconTone="blue"
              label={t("tasks.driver.clickToConfirm")}
              value={formatMoney(String(pendingClick))}
            />
          )}
          {phase === "delivery" && task.completedAt && (
            <InfoRow
              icon={CheckCircle2}
              iconTone="green"
              label={t("tasks.driver.deliveredAt")}
              value={formatDateTime(task.completedAt)}
            />
          )}
          {phase === "delivery" &&
            deliveryCompleted &&
            task.collectedPayment &&
            task.collectedPayment.type !== "advance" && (
              <InfoRow
                icon={Banknote}
                iconTone="green"
                label={t("tasks.driver.paymentCollectedAt")}
                value={`${formatMoney(task.collectedPayment.amount)} · ${formatDateTime(task.collectedPayment.collectedAt)}`}
              />
            )}
          {/* Olib ketish paytida olingan, hali kassaga topshirilmagan avans */}
          {phase === "pickup" && pendingCash > 0 && (
            <InfoRow
              icon={Banknote}
              iconTone="amber"
              label={t("tasks.driver.advanceToHandover")}
              value={formatMoney(String(pendingCash))}
            />
          )}
          {/* Avans olingan va kassaga topshirilgan (yoki naqdsiz) — faqat ma'lumot */}
          {phase === "pickup" && pendingCash === 0 && task.hasAdvance && (
            <InfoRow
              icon={Banknote}
              iconTone="green"
              label={t("tasks.driver.advanceCollectedLabel")}
              value={
                task.advanceCollectedAt
                  ? `${formatMoney(task.advanceTotal ?? "0")} · ${formatDateTime(task.advanceCollectedAt)}`
                  : formatMoney(task.advanceTotal ?? "0")
              }
            />
          )}
        </InfoPanel>

        {/* Reysda buyumlar jadvali YIG'ILGAN — bitta qator (soni va summa);
            mijoz oldida (nuqson rasmi) yoki tahrirda ochiq. */}
        {pricedItems.length > 0 &&
        !pickupEditing &&
        showRouteOrder &&
        !atCustomer &&
        !itemsOpen ? (
          <button
            type="button"
            onClick={() => setItemsOpen(true)}
            className="flex w-full items-center justify-between gap-3 rounded-lg border border-border px-3 py-2.5 text-left text-sm transition-colors hover:bg-muted/40 dark:border-white/15"
          >
            <span className="flex items-center gap-2">
              <Package className="size-4 text-muted-foreground" />
              {t("tasks.driver.itemsSummary", { count: pricedItems.length })}
            </span>
            <span className="flex items-center gap-2 font-medium tabular-nums">
              {task.totalAmount != null ? formatMoney(task.totalAmount) : null}
              <ChevronDown className="size-4 text-muted-foreground" />
            </span>
          </button>
        ) : null}
        {/* Mashinada ham: yorliq sozlamasi gilam olingandan keyin yoqilgan
            bo'lsa, haydovchi sexga topshirguncha yorliqni shu yerda chiqaradi. */}
        {pickupAtCustomer || pickupReady ? (
          <ItemLabelChecklist orderId={task.id} stage="pickup" />
        ) : awaitingIntakeConfirm ? (
          <ItemLabelChecklist orderId={task.id} stage="pickup" readOnly />
        ) : null}
        {pickupAtCustomer ? <OrderContractCard orderId={task.id} mode="pickup" /> : null}
        {pricedItems.length > 0 &&
        !pickupEditing &&
        (!showRouteOrder || atCustomer || itemsOpen) ? (
          <ReadyOrderItemsSummary
            title={t("tasks.fields.items")}
            servicePriceOverrides={task.servicePriceOverrides}
            showLocations={false}
            items={pricedItems}
            renderRowActions={
              pickupReady && !atCustomer
                ? (itemId) => (
                    // Mashinada: faqat yorliq holati va «Yorliqni qayta chop etish».
                    <ItemLabelRowControls
                      orderId={task.id}
                      itemId={itemId}
                      stage="pickup"
                    />
                  )
                : awaitingIntakeConfirm
                ? (itemId) => (
                    // Topshirilgan: yorliq endi sexniki — faqat holat.
                    <ItemLabelRowControls
                      orderId={task.id}
                      itemId={itemId}
                      stage="pickup"
                      readOnly
                    />
                  )
                : atCustomer
                ? (itemId) => {
                    const item = task.items.find((row) => row.id === itemId);
                    if (!item) return null;
                    const hasEvidence =
                      (item.defectPhotos?.length ?? 0) > 0 || !!item.defectNote;
                    return (
                      <div className="flex flex-wrap items-center gap-1.5 sm:justify-end">
                        {pickupAtCustomer || pickupReady ? (
                          <ItemLabelRowControls
                            orderId={task.id}
                            itemId={item.id}
                            stage="pickup"
                          />
                        ) : null}
                      <HintTooltip
                        label={
                          hasEvidence
                            ? t("orderDetail.correction.editDefect")
                            : t("tasks.driver.addDefect")
                        }
                      >
                        <Button
                          type="button"
                          size="icon"
                          variant={hasEvidence ? "secondary" : "outline"}
                          className="size-8"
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
        ) : null}
      </CardHeader>

      {pickupEditing ? (
        <CardContent className="space-y-3">
          <PickupLinesEditor
            lines={lines}
            services={services}
            onChange={setLines}
            disabled={recordPickup.isPending}
          />
        </CardContent>
      ) : null}

      {/*
        Buyum hali MASHINADA bo'lishi mumkin: haydovchi qaytardim dedi,
        sex tasdiqlagani yo'q. Shuning uchun vazifa yo'qolmaydi —
        kutayotgani ochiq yozib qo'yiladi.
      */}
      {awaitingReturnConfirm ? (
        <CardContent className="pt-0">
          <TaskCardNotice>
            {t("tasks.driver.returnAwaitingConfirm")}
          </TaskCardNotice>
        </CardContent>
      ) : null}

      {showRouteOrder || secondaryActions.length > 0 || primaryAction ? (
        <div className="border-t border-border/70 bg-muted/30">
          {showRouteOrder ? (
            <div className="flex items-center justify-end gap-1.5 px-4 py-2.5 sm:px-6">
              <HintTooltip label={t("tasks.driver.routeMoveUp")}>
                <Button
                  type="button"
                  size="icon"
                  variant="outline"
                  className="size-9 rounded-xl bg-card"
                  aria-label={t("tasks.driver.routeMoveUp")}
                  disabled={
                    tripPaused || routeIndex === 0 || moveRouteStop.isPending
                  }
                  onClick={() =>
                    onRouteMove
                      ? onRouteMove("up")
                      : moveRouteStop.mutate({
                          orderId: task.id,
                          direction: "up",
                        })
                  }
                >
                  <ArrowUp className="size-4" />
                </Button>
              </HintTooltip>
              <HintTooltip label={t("tasks.driver.routeMoveDown")}>
                <Button
                  type="button"
                  size="icon"
                  variant="outline"
                  className="size-9 rounded-xl bg-card"
                  aria-label={t("tasks.driver.routeMoveDown")}
                  disabled={
                    tripPaused ||
                    routeIndex! >= routeTotal! - 1 ||
                    moveRouteStop.isPending
                  }
                  onClick={() =>
                    onRouteMove
                      ? onRouteMove("down")
                      : moveRouteStop.mutate({
                          orderId: task.id,
                          direction: "down",
                        })
                  }
                >
                  <ArrowDown className="size-4" />
                </Button>
              </HintTooltip>
            </div>
          ) : null}
          <TaskCardFooter
            className={showRouteOrder ? "border-t-0" : undefined}
            secondary={secondaryActions}
            primary={primaryAction}
          />
        </div>
      ) : null}
        </>
      )}

      <ConfirmDialog
        open={confirmUndoCompletePickup}
        onOpenChange={setConfirmUndoCompletePickup}
        title={t("tasks.confirm.undoCompletePickupTitle")}
        description={t("tasks.confirm.undoCompletePickupDesc")}
        onConfirm={() => void undoCompletePickup.mutateAsync(task.id)}
        isLoading={undoCompletePickup.isPending}
        confirmLabel={t("tasks.actions.undoCompletePickup")}
        confirmVariant="destructive"
      />

      <ConfirmDialog
        open={confirmUndoReturn}
        onOpenChange={setConfirmUndoReturn}
        title={t("tasks.driver.returnUndoTitle")}
        description={t("tasks.driver.returnUndoDesc")}
        onConfirm={() => void undoReturnHandover.mutateAsync(task.id)}
        isLoading={undoReturnHandover.isPending}
        confirmLabel={t("tasks.driver.returnUndoAction")}
        confirmVariant="destructive"
      />

      <Dialog open={returnStorageOpen} onOpenChange={setReturnStorageOpen}>
        <DialogContent className="overflow-x-hidden sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{t("tasks.driver.returnDialogTitle")}</DialogTitle>
            <DialogDescription>
              {t("tasks.driver.returnDispositionHint")}
            </DialogDescription>
          </DialogHeader>
          <DialogBody className="grid gap-3">
            {/*
              Taqdir tanlovi — qabul oynasidagi disposition kartalari bilan
              bir xil shakl: ikonka o'rami, tanlanganda ✓, ochilgan maydonlar
              AYNAN shu kartaning ichida (taxmin qilish shart emas).
            */}
            <div className="grid gap-2">
              {(
                [
                  { value: "rewash", icon: RefreshCw },
                  { value: "storage", icon: Archive },
                  { value: "reschedule", icon: Truck },
                  { value: "unknown", icon: CircleHelp },
                ] as {
                  value: "storage" | "rewash" | "reschedule" | "unknown";
                  icon: LucideIcon;
                }[]
              ).map(({ value, icon: Icon }) => {
                const selected = returnDisposition === value;
                return (
                  <div
                    key={value}
                    className={cn(
                      "overflow-hidden rounded-xl border transition-colors",
                      selected
                        ? "border-primary/70 bg-primary/5"
                        : "border-border/60 hover:border-border hover:bg-muted/40",
                    )}
                  >
                    <button
                      type="button"
                      onClick={() => setReturnDisposition(value)}
                      aria-pressed={selected}
                      className="flex w-full items-start gap-3 px-3 py-2.5 text-left"
                    >
                      <span
                        className={cn(
                          "mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg transition-colors",
                          selected
                            ? "bg-primary text-primary-foreground"
                            : "bg-muted text-muted-foreground",
                        )}
                      >
                        <Icon className="size-4" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm font-medium leading-snug">
                          {t(`tasks.intake.disposition.${value}.label`)}
                        </span>
                        <span className="mt-0.5 block text-xs leading-relaxed text-muted-foreground">
                          {t(`tasks.intake.disposition.${value}.hint`)}
                        </span>
                      </span>
                      {selected ? (
                        <Check className="mt-1 size-4 shrink-0 text-primary" />
                      ) : null}
                    </button>

                    {selected && value === "rewash" ? (
                      <div className="space-y-3 border-t border-primary/20 px-3 pb-3 pt-3">
                        <div>
                          <label className="mb-1.5 block text-xs font-medium text-muted-foreground">
                            {t("tasks.rewashReturn.selectItems")}
                          </label>
                          <ul className="grid gap-1.5">
                            {task.items.map((item) => {
                              const itemSelected = returnItemIds.includes(
                                item.id,
                              );
                              return (
                                <li key={item.id}>
                                  <button
                                    type="button"
                                    onClick={() => toggleReturnItem(item.id)}
                                    className={cn(
                                      "flex w-full items-center justify-between gap-2 rounded-lg border px-3 py-2 text-left text-sm transition-colors",
                                      itemSelected
                                        ? "border-orange-400/80 bg-orange-50 dark:border-orange-700 dark:bg-orange-950/40"
                                        : "border-border/70 bg-background hover:bg-muted/50",
                                    )}
                                  >
                                    <span>
                                      <span className="font-mono text-xs whitespace-nowrap text-muted-foreground">
                                        {formatShortId(item.shortId)}
                                      </span>
                                      {" · "}
                                      {item.serviceName}
                                    </span>
                                    {itemSelected ? (
                                      <CheckCircle2 className="size-4 shrink-0 text-orange-600" />
                                    ) : null}
                                  </button>
                                </li>
                              );
                            })}
                          </ul>
                        </div>
                        <RewashCategoryFields
                          category={returnCategory}
                          extraCategories={returnExtra}
                          note={returnNote}
                          onCategoryChange={setReturnCategory}
                          onExtraChange={setReturnExtra}
                          onNoteChange={setReturnNote}
                        />
                        <div>
                          <label className="mb-1.5 block text-xs font-medium text-muted-foreground">
                            {t("tasks.rewashReturn.photosLabel")}
                          </label>
                          <MultiImageUpload
                            value={returnPhotos}
                            onChange={setReturnPhotos}
                          />
                        </div>
                      </div>
                    ) : null}

                    {selected && value === "storage" ? (
                      <div className="space-y-3 border-t border-primary/20 px-3 pb-3 pt-3">
                        <div>
                          <label className="mb-1.5 block text-xs font-medium text-muted-foreground">
                            {t("tasks.warehouse.returnNoteLabel")}
                          </label>
                          <Textarea
                            rows={2}
                            placeholder={t("tasks.warehouse.reasonPlaceholder")}
                            value={returnNote}
                            onChange={(e) => setReturnNote(e.target.value)}
                          />
                        </div>
                        <div>
                          <label className="mb-1.5 block text-xs font-medium text-muted-foreground">
                            {t("tasks.warehouse.expectedLabel")}
                          </label>
                          <Input
                            type="datetime-local"
                            value={returnExpectedAt}
                            onChange={(e) =>
                              setReturnExpectedAt(e.target.value)
                            }
                          />
                        </div>
                      </div>
                    ) : null}

                    {selected &&
                    (value === "reschedule" || value === "unknown") ? (
                      <div className="border-t border-primary/20 px-3 pb-3 pt-3">
                        <label className="mb-1.5 block text-xs font-medium text-muted-foreground">
                          {t("tasks.warehouse.returnNoteLabel")}
                        </label>
                        <Textarea
                          rows={2}
                          placeholder={t(
                            "tasks.warehouse.returnNotePlaceholder",
                          )}
                          value={returnNote}
                          onChange={(e) => setReturnNote(e.target.value)}
                        />
                      </div>
                    ) : null}
                  </div>
                );
              })}
            </div>
          </DialogBody>

          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setReturnStorageOpen(false)}
            >
              {t("common.actions.cancel")}
            </Button>
            <Button
              onClick={() => void submitReturn()}
              disabled={
                returnToStorage.isPending ||
                returnForRewash.isPending ||
                !returnDisposition ||
                (returnDisposition === "rewash" &&
                  (returnItemIds.length === 0 ||
                    !canSubmitRewash(returnCategory, returnNote)))
              }
            >
              {returnToStorage.isPending || returnForRewash.isPending
                ? t("common.actions.saving")
                : t("tasks.driver.returnSubmit")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {labelGate.gate}
      <FormDialog
        open={paymentOpen}
        onOpenChange={setPaymentOpen}
        title={t("tasks.driver.paymentDialogTitle")}
        description={t("tasks.driver.paymentDialogDescription")}
        form={paymentForm}
        onSubmit={submitDeliveryWithPayment}
        submitLabel={t("tasks.actions.confirmDelivery")}
        loadingLabel={t("tasks.driver.paymentSubmitting")}
        isSubmitting={completeDelivery.isPending}
      >
        {deliveryRemaining != null && (
          <p className="rounded-md bg-muted px-3 py-2 text-sm">
            {t("tasks.driver.amountDue")}:{" "}
            <span className="font-semibold">
              {formatMoney(String(deliveryRemaining))}
            </span>
          </p>
        )}
        <PaymentCollectFields
          orderId={task.id}
          remaining={deliveryRemaining ?? 0}
          cashHandoverHint={t("tasks.driver.cashHandoverHint")}
          sessionKey={paymentOpen}
          disabled={completeDelivery.isPending}
          existingOnlinePayment={task.pendingOnlinePayment}
          customerPhone={task.customer?.phoneNumber}
        />
      </FormDialog>

      <FormDialog
        open={advanceOpen}
        onOpenChange={setAdvanceOpen}
        title={
          editingAdvanceId
            ? onlineClick
              ? t("tasks.driver.editCashAdvance")
              : t("tasks.driver.editAdvance")
            : advanceMode === "cashOnly"
              ? t("tasks.driver.addCashAdvanceTitle")
              : advanceMode === "clickOnly"
                ? t("tasks.driver.addClickAdvanceTitle")
                : t("tasks.driver.advanceDialogTitle")
        }
        description={
          editingAdvanceId
            ? t("tasks.driver.advanceDialogDescription")
            : advanceMode === "cashOnly"
              ? t("tasks.driver.addCashAdvanceDesc")
              : advanceMode === "clickOnly"
                ? t("tasks.driver.addClickAdvanceDesc")
                : t("tasks.driver.advanceDialogDescription")
        }
        form={advanceForm}
        onSubmit={submitAdvance}
        submitLabel={
          editingAdvanceId
            ? t("common.actions.save")
            : !onlineClick
              ? t("tasks.driver.collectAdvance")
              : onlineAdvance.link
                ? t("tasks.driver.advanceDone")
                : advanceMode === "clickOnly" || advanceChannel === "click"
                  ? t("payment.clickOnline.createLink")
                  : advanceMode === "cashOnly"
                    ? t("tasks.driver.addCashAdvance")
                    : t("tasks.driver.saveCashAdvance")
        }
        loadingLabel={t("tasks.driver.paymentSubmitting")}
        isSubmitting={
          collectAdvance.isPending ||
          updateAdvance.isPending ||
          onlineAdvance.isPending
        }
      >
        {editingAdvanceId ? (
          <>
            <FormInput<AdvanceFormData>
              name="amount"
              label={t("common.fields.paymentAmount")}
              money
            />
            <FormSelect<AdvanceFormData>
              name="paymentMethod"
              label={t("common.fields.paymentMethod")}
              options={
                onlineClick
                  ? paymentMethods.filter((m) => m.value === "cash")
                  : [...paymentMethods]
              }
            />
            {advancePaymentMethod !== "cash" && (
              <CardPicker value={advanceCardId} onChange={setAdvanceCardId} />
            )}
            {advancePaymentMethod !== "cash" && (
              <div className="space-y-1.5">
                <label className="text-sm font-medium">
                  {t("tasks.driver.receiptLabel")}
                </label>
                <ImageUpload
                  value={receiptUrl}
                  isUploading={uploadReceipt.isPending}
                  onFileSelected={handleAdvanceReceipt}
                  onRemove={() => setReceiptUrl(null)}
                  hint={t("tasks.driver.receiptHint")}
                  compact
                />
                {advanceSubmitCount > 0 &&
                advancePaymentMethod !== "cash" &&
                !receiptUrl?.trim() ? (
                  <p className="text-xs text-destructive">
                    {t("payment.tender.receiptRequired")}
                  </p>
                ) : null}
              </div>
            )}
          </>
        ) : (
          <AdvanceCollectFields
            orderId={task.id}
            remaining={advanceRemaining}
            disabled={collectAdvance.isPending || updateAdvance.isPending}
            cashHandoverHint={t("tasks.driver.cashHandoverHint")}
            sessionKey={advanceOpen}
            mode={advanceMode}
            link={onlineAdvance.link}
            onLinkChange={onlineAdvance.setLink}
            customerPhone={task.customer?.phoneNumber}
          />
        )}
      </FormDialog>

      <ConfirmDialog
        open={confirmCancelAdvance !== null}
        onOpenChange={(open) => {
          if (!open) setConfirmCancelAdvance(null);
        }}
        title={
          confirmCancelAdvance === "online"
            ? t("tasks.driver.cancelOnlineAdvanceTitle")
            : onlineClick
              ? t("tasks.driver.cancelCashAdvanceTitle")
              : t("tasks.driver.cancelAdvanceTitle")
        }
        description={
          confirmCancelAdvance === "online"
            ? t("tasks.driver.cancelOnlineAdvanceDesc")
            : onlineClick
              ? t("tasks.driver.cancelCashAdvanceDesc")
              : t("tasks.driver.cancelAdvanceDesc")
        }
        onConfirm={() => {
          const id =
            confirmCancelAdvance === "online"
              ? task.pendingOnlineAdvance?.id
              : task.pendingAdvance?.id;
          if (id) {
            cancelAdvance.mutate(id);
          }
          setConfirmCancelAdvance(null);
        }}
        isLoading={cancelAdvance.isPending}
        confirmLabel={
          confirmCancelAdvance === "online"
            ? t("tasks.driver.cancelOnlineAdvance")
            : onlineClick
              ? t("tasks.driver.cancelCashAdvance")
              : t("tasks.driver.cancelAdvance")
        }
        confirmVariant="destructive"
      />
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
      <VisitFailedDialog
        open={visitFailedOpen}
        onOpenChange={setVisitFailedOpen}
        orderId={task.id}
      />
      <DriverReturnDialog
        open={confirmReleaseClaim}
        onOpenChange={setConfirmReleaseClaim}
        orderId={task.id}
        leg={phase === "delivery" ? "delivery" : "pickup"}
        pinned={pinned}
      />
      {transferOpen ? (
        <TransferOrderDialog
          open={transferOpen}
          onOpenChange={setTransferOpen}
          orderId={task.id}
          orderNumber={task.orderNumber}
          leg={phase === "delivery" ? "delivery" : "pickup"}
        />
      ) : null}
      <ConfirmDialog
        open={confirmUndoEnRoute}
        onOpenChange={setConfirmUndoEnRoute}
        title={t("tasks.confirm.undoEnRouteTitle")}
        description={t("tasks.confirm.undoEnRouteDesc")}
        onConfirm={() => {
          undoEnRoute.mutate(task.id, {
            onSuccess: () => setConfirmUndoEnRoute(false),
          });
        }}
        isLoading={undoEnRoute.isPending}
        confirmLabel={t("tasks.actions.undoEnRoute")}
        confirmVariant="destructive"
      />
      <ConfirmDialog
        open={confirmSwitchOrderType}
        onOpenChange={setConfirmSwitchOrderType}
        title={
          nextOrderType === "express"
            ? t("tasks.confirm.switchToExpressTitle")
            : t("tasks.confirm.switchToStandardTitle")
        }
        description={
          nextOrderType === "express"
            ? t("tasks.confirm.switchToExpressDesc")
            : t("tasks.confirm.switchToStandardDesc")
        }
        onConfirm={() => {
          updatePickupOrderType.mutate(
            { orderId: task.id, orderType: nextOrderType },
            { onSuccess: () => setConfirmSwitchOrderType(false) },
          );
        }}
        isLoading={updatePickupOrderType.isPending}
        confirmLabel={
          nextOrderType === "express"
            ? t("tasks.actions.switchToExpress")
            : t("tasks.actions.switchToStandard")
        }
        confirmVariant="default"
      />
      <ConfirmDialog
        open={confirmUndoDeliveryEnRoute}
        onOpenChange={setConfirmUndoDeliveryEnRoute}
        title={t("tasks.confirm.undoDeliveryEnRouteTitle")}
        description={t("tasks.confirm.undoDeliveryEnRouteDesc")}
        onConfirm={() => {
          undoDeliveryEnRoute.mutate(task.id, {
            onSuccess: () => setConfirmUndoDeliveryEnRoute(false),
          });
        }}
        isLoading={undoDeliveryEnRoute.isPending}
        confirmLabel={t("tasks.actions.undoEnRoute")}
        confirmVariant="destructive"
      />
      <ConfirmDialog
        open={confirmWorkshopRelease}
        onOpenChange={setConfirmWorkshopRelease}
        title={t(
          staffAlreadyHanded
            ? "tasks.confirm.claimWorkshopReleaseTitle"
            : "tasks.confirm.claimWorkshopReadyTitle",
        )}
        description={
          staffAlreadyHanded
            ? t("tasks.confirm.claimWorkshopReleaseDesc")
            : t("tasks.confirm.claimWorkshopReadyDesc")
        }
        onConfirm={() => {
          releaseWorkshop.mutate(task.id, {
            onSuccess: () => setConfirmWorkshopRelease(false),
          });
        }}
        isLoading={releaseWorkshop.isPending}
        confirmLabel={t(
          staffAlreadyHanded
            ? "tasks.actions.claimWorkshopRelease"
            : "tasks.actions.claimWorkshopReady",
        )}
        confirmVariant="default"
      />
      <ConfirmDialog
        open={confirmRejectStaffDispatch}
        onOpenChange={setConfirmRejectStaffDispatch}
        title={t("tasks.confirm.rejectStaffDispatchTitle")}
        description={t("tasks.confirm.rejectStaffDispatchDesc")}
        onConfirm={() => {
          undoWorkshopDispatch.mutate(task.id, {
            onSuccess: () => setConfirmRejectStaffDispatch(false),
          });
        }}
        isLoading={undoWorkshopDispatch.isPending}
        confirmLabel={t("tasks.actions.rejectStaffDispatch")}
        confirmVariant="destructive"
      />
      <ConfirmDialog
        open={confirmUndoDriverDispatch}
        onOpenChange={setConfirmUndoDriverDispatch}
        title={t("tasks.confirm.undoDriverDispatchTitle")}
        description={t("tasks.confirm.undoDriverDispatchDesc")}
        onConfirm={() => {
          undoWorkshopDispatch.mutate(task.id, {
            onSuccess: () => setConfirmUndoDriverDispatch(false),
          });
        }}
        isLoading={undoWorkshopDispatch.isPending}
        confirmLabel={t("tasks.actions.undoDriverDispatch")}
        confirmVariant="destructive"
      />
      <ConfirmDialog
        open={confirmStartDelivery}
        onOpenChange={setConfirmStartDelivery}
        title={t("tasks.confirm.startDeliveryTitle")}
        description={t("tasks.confirm.startDeliveryDesc")}
        onConfirm={() => {
          startDelivery.mutate(task.id);
          setConfirmStartDelivery(false);
        }}
        isLoading={startDelivery.isPending}
        confirmLabel={t("common.actions.confirm")}
        confirmVariant="default"
      />
      <ConfirmDialog
        open={confirmLoadInVan}
        onOpenChange={setConfirmLoadInVan}
        title={t("tasks.confirm.loadPickupInVanTitle")}
        description={t("tasks.confirm.loadPickupInVanDesc")}
        onConfirm={() => {
          confirmInVan.mutate(task.id, {
            onSuccess: () => setConfirmLoadInVan(false),
          });
        }}
        isLoading={confirmInVan.isPending}
        confirmLabel={t("tasks.actions.loadPickupInVan")}
        confirmVariant="default"
      />
      <ConfirmDialog
        open={confirmUndoInVan}
        onOpenChange={setConfirmUndoInVan}
        title={t("tasks.confirm.undoPickupInVanTitle")}
        description={t("tasks.confirm.undoPickupInVanDesc")}
        onConfirm={() => {
          undoInVan.mutate(task.id, {
            onSuccess: () => setConfirmUndoInVan(false),
          });
        }}
        isLoading={undoInVan.isPending}
        confirmLabel={t("tasks.actions.undoPickupInVan")}
      />
      <ConfirmDialog
        open={confirmCompletePickup}
        onOpenChange={setConfirmCompletePickup}
        title={t("tasks.confirm.completePickupTitle")}
        description={t("tasks.confirm.completePickupDesc")}
        onConfirm={() => {
          completePickup.mutate(task.id);
          setConfirmCompletePickup(false);
        }}
        isLoading={completePickup.isPending}
        confirmLabel={t("tasks.actions.completePickup")}
        confirmVariant="default"
      />

      {task.customer?.id && canUpdateLocation && (
        <DriverLocationDialog
          open={locationOpen}
          onOpenChange={setLocationOpen}
          customerId={task.customer.id}
          orderId={task.id}
          serviceAddressOverride={Boolean(task.customer.serviceAddressOverride)}
          defaultAddress={task.customer.address ?? ""}
          defaultLat={
            task.customer.locationLat
              ? Number(task.customer.locationLat)
              : undefined
          }
          defaultLng={
            task.customer.locationLng
              ? Number(task.customer.locationLng)
              : undefined
          }
        />
      )}

      {/* Nuqson isboti — buyumga rasm + izoh */}
      <Dialog
        open={!!evidenceItem}
        onOpenChange={(o) => {
          if (!o) setEvidenceItem(null);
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
    </Card>
  );
}

export const ROUTE_STATE_DOT = {
  ok: "bg-emerald-500",
  tight: "bg-amber-500",
  late: "bg-destructive",
} as const;

/**
 * Sarlavha ostidagi bitta qator: «Keyingi · ~19:35 yetib borasiz · 4,2 km ·
 * ● Ulguradi». Rang faqat holat nuqtasida (vazmin qator).
 */
export function RouteEstimateLine({
  estimate,
  next,
}: {
  estimate?: RouteStopEstimate;
  next: boolean;
}) {
  const { t } = useTranslation();
  const line = routeStopLine(t, estimate, { first: next, from: estimate?.from ?? null });
  const state = routeStateLabel(t, estimate, (m) => formatRemaining(m, t));
  if (!line && !next) return null;
  return (
    // Ikonka chapda QOTIRILGAN, matn yonida bitta blokda o'raladi: ikonka
    // alohida flex element bo'lganda tor ekranda u yolg'iz qatorda qolardi.
    <p className="mt-0.5 flex items-start gap-1.5 text-xs text-muted-foreground">
      <Clock className="mt-px size-3.5 shrink-0" aria-hidden />
      <span className="min-w-0">
        {next ? (
          <span className="font-semibold text-primary">{t("tasks.driver.routeNext")}</span>
        ) : null}
        {next && (line || estimate) ? " · " : null}
        {line ? <span className="tabular-nums">{line}</span> : null}
        {!line && estimate ? t("tasks.driver.routeNoPin") : null}
        {state && estimate?.state ? (
          <span className={cn(estimate.state === "late" && "font-medium text-destructive")}>
            {" · "}
            <span
              className={cn(
                "mr-1 inline-block size-1.5 rounded-full align-middle",
                ROUTE_STATE_DOT[estimate.state],
              )}
            />
            {state}
          </span>
        ) : null}
      </span>
    </p>
  );
}
