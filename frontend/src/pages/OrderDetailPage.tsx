import { Fragment, useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import type { LucideIcon } from "lucide-react";
import {
  AlertCircle,
  ArrowLeft,
  Ban,
  Banknote,
  Calendar,
  Check,
  CheckCircle2,
  CreditCard,
  Droplets,
  Headset,
  History,
  MapPin,
  MessageSquare,
  Package,
  PauseCircle,
  Pencil,
  Eye,
  Phone,
  Plus,
  Split,
  Trash2,
  TriangleAlert,
  Truck,
  User,
  UserPlus,
  Wallet,
  Zap,
} from "lucide-react";
import {
  makeCompletePaymentSchema,
  useOrder,
  useCompletePayment,
  useSplitOrder,
  useCancelOrder,
  useAssignDeliveryDriver,
  useAssignPickupDriver,
  useAssignOnSiteWasher,
  useConfirmCustomerCollect,
  useUpdateLogisticsMode,
  useOrderFormData,
  useDeleteOrderItem,
  type CompletePaymentFormData,
  type OrderItem,
  type OrderPayment,
} from "@/modules/orders";
import { FormDialog } from "@/components/forms";
import {
  LoadingState,
  TableIndexHead,
  TableIndexCell,
  ConfirmDialog,
} from "@/components/common";
import { HandoverConfirmDialog } from "@/components/payments/HandoverConfirmDialog";
import { RefundDialog } from "@/components/payments/RefundDialog";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/ui/badge";
import { StatusGlossaryDialog } from "@/components/orders/StatusGlossaryDialog";
import {
  resolveIntakeIntent,
  resolveProductStatus,
} from "@/components/orders/IntakeIntentBadge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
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
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatMoney, cn, formatMeasureValue, formatSqMeterLabel } from "@/lib/utils";
import { formatPhoneOrDash } from "@/lib/phone";
import { useAuthStore } from "@/stores/auth-store";
import {
  canCloseOrder,
  canEditOrderDetails,
  canManageCashHandover,
} from "@/lib/role-access";
import { useTranslation, useFormatDate } from "@/i18n";
import { useLabels } from "@/i18n/useLabels";
import { RewashBadge } from "./tasks/TaskCards";
import { useConfirmHandover } from "@/modules/payments";
import { OrderPricingCard } from "@/components/orders/OrderPricingCard";
import { OrderActivityTimeline } from "@/components/orders/OrderActivityTimeline";
import { DefectView } from "@/components/orders/DefectView";
import { PendingPaymentBannerLines } from "@/components/orders/PendingPaymentBreakdown";
import {
  ItemLineTotalDisplay,
  ItemPriceDisplay,
} from "@/components/orders/ItemPriceDisplay";
import { OrderItemEditDialog } from "@/components/orders/OrderItemEditDialog";
import { OrderAdminEditDialog } from "@/components/orders/OrderAdminEditDialog";
import { OrderAddItemsDialog } from "@/components/orders/OrderAddItemsDialog";
import { WasherManagerDialog } from "@/components/orders/WasherManagerDialog";
import { WaiverFields } from "@/components/orders/WaiverFields";
import { TenderLinesInput } from "@/components/orders/TenderLinesInput";
import { useWaiverSettings } from "@/modules/companies";
import { CustomerLocationLinks } from "@/components/customers/CustomerLocationLinks";
import { computeItemLineTotal, isPricePending } from "@/lib/order-pricing";
import { toDatetimeLocalValue } from "@/lib/format-date";
import {
  ORDER_STATUS_FLOW,
  type OrderStatusCode,
} from "@/lib/order-status-flow";

// ─── Sub-components ──────────────────────────────────────────────────────────

function PriorityBadge({ priority }: { priority?: string }) {
  const { t } = useTranslation();
  if (priority !== "express") return null;
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-800 dark:bg-amber-900/40 dark:text-amber-200">
      <Zap className="size-3" />
      {t("orderPriority.express")}
    </span>
  );
}

// "Hold" (yon shox) holatlar chiziqli oqimda yo'q. Stepperda ular jarayon QAYSI
// nuqtada to'xtab (pauza) turганини ko'rsatadi: bu qadamgacha barchasi bajarilgan
// (yashil), shu qadam esa sariq/pauza. Qaysi nuqta ekani buyum nima uchun kelganiga
// bog'liq:
//  - Yangi olib kelish → hali yuvilmaydi: "Yuvilishi kerak" (queued) da pauza.
//  - Qayta yuvish / omborga / qayta yetkazish / sababsiz → bular yetkazishga chiqib,
//    QAYTIB kelgan: butun ishlab chiqarish + yetkazishga chiqish bajarilgan,
//    "Yetkazilmoqda" (out_for_delivery) da pauza — ya'ni yetkazishdan qaytgan.
//  - Ombor (operator qo'ygan, yetkazishga chiqmagan bo'lishi mumkin) → "Yetkazishga
//    tayyor" da pauza.
function resolveHoldStep(
  status: string,
  intakeReason?: string | null,
  intakeDisposition?: string | null,
): string {
  if (status === "pending_intake") {
    const intent = resolveIntakeIntent(intakeReason, intakeDisposition);
    if (intent === "pickup") return "queued";
    return "out_for_delivery"; // rework | storage | reschedule | unknown — yetkazishdan qaytdi
  }
  if (status === "pending_storage" || status === "in_storage") {
    return "ready_for_delivery";
  }
  return status;
}

const HOLD_STATUSES = ["pending_intake", "pending_storage", "in_storage"];

function StatusStepper({
  status,
  intakeReason,
  intakeDisposition,
  labels,
}: {
  status: string;
  intakeReason?: string | null;
  intakeDisposition?: string | null;
  labels: Record<string, string>;
}) {
  const { t } = useTranslation();
  const effectiveStatus = resolveHoldStep(
    status,
    intakeReason,
    intakeDisposition,
  );
  const idx = ORDER_STATUS_FLOW.indexOf(effectiveStatus as OrderStatusCode);
  // Hold holat — jarayon "eshikda" to'xtagan: faol qadam sariq/pauza + banner.
  const isHold = HOLD_STATUSES.includes(status);
  // Sexga qabul (pending_intake) uchun banner sababga qarab aniq matn beradi.
  const intakeIntent =
    status === "pending_intake"
      ? resolveIntakeIntent(intakeReason, intakeDisposition)
      : null;
  const productStatus = resolveProductStatus(
    status,
    intakeReason,
    intakeDisposition,
  );
  const holdDescription =
    status === "pending_intake"
      ? t(`statusGlossary.intake.${intakeIntent ?? "pickup"}`)
      : t(`statusGlossary.order.${status}`);
  return (
    <div>
      {isHold && (
        <div className="mb-5 flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm dark:border-amber-800/50 dark:bg-amber-950/30">
          <PauseCircle className="mt-0.5 size-4 shrink-0 text-amber-600 dark:text-amber-400" />
          <div className="space-y-1">
            {status === "pending_intake" ? (
              <>
                <p className="font-semibold text-amber-800 dark:text-amber-300">
                  {t("orders.attention.intakeTitle")}
                  {intakeIntent
                    ? ` · ${t(`tasks.intake.intent.${intakeIntent}`)}`
                    : ""}
                </p>
                <p className="text-xs font-medium text-amber-800/80 dark:text-amber-200/80">
                  {t("orders.attention.productHoldNote", {
                    status: labels[productStatus] ?? productStatus,
                  })}
                </p>
              </>
            ) : (
              <p className="font-semibold text-amber-800 dark:text-amber-300">
                {labels[status] ?? status}
              </p>
            )}
            <p className="text-amber-700/90 dark:text-amber-200/80">
              {holdDescription}
            </p>
          </div>
        </div>
      )}
      <div className="flex items-start pb-8">
        {ORDER_STATUS_FLOW.map((step, i) => {
          const done = i < idx;
          const active = i === idx;
          const holdActive = active && isHold;
          const isLast = i === ORDER_STATUS_FLOW.length - 1;
          return (
            <Fragment key={step}>
              {/* Step node — aylana; yorliq aylana ostida absolute markazlashadi */}
              <div
                className="relative flex shrink-0 justify-center"
                style={{ width: 40 }}
              >
                <div
                  className={cn(
                    "flex size-8 items-center justify-center rounded-full border-2 bg-background text-xs font-bold transition-all",
                    done
                      ? "border-primary bg-primary text-primary-foreground"
                      : holdActive
                        ? "border-amber-500 bg-amber-500 text-white"
                        : active
                          ? "border-primary text-primary"
                          : "border-border text-muted-foreground/40",
                  )}
                >
                  {done ? (
                    <Check className="size-3.5" />
                  ) : holdActive ? (
                    <PauseCircle className="size-4" />
                  ) : (
                    i + 1
                  )}
                </div>
                <span
                  className={cn(
                    "absolute left-1/2 top-10 w-[88px] -translate-x-1/2 text-center text-[10px] leading-tight",
                    holdActive
                      ? "font-semibold text-amber-700 dark:text-amber-400"
                      : active
                        ? "font-semibold text-primary"
                        : done
                          ? "text-muted-foreground"
                          : "text-muted-foreground/40",
                  )}
                >
                  {labels[step] ?? step}
                </span>
              </div>
              {/* Ulagich chiziq — flex-1 bo'sh joyni to'ldiradi (steplar orasida gap) */}
              {!isLast && (
                <div
                  className={cn(
                    "mt-4 h-0.5 flex-1",
                    done ? "bg-primary" : "bg-border",
                  )}
                />
              )}
            </Fragment>
          );
        })}
      </div>
    </div>
  );
}

function InfoRow({
  icon: Icon,
  label,
  value,
  className,
}: {
  icon: LucideIcon;
  label: string;
  value: React.ReactNode;
  className?: string;
}) {
  if (value === null || value === undefined || value === "" || value === "—")
    return null;
  return (
    <div className={cn("flex items-start gap-3", className)}>
      <Icon className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
      <div className="min-w-0 flex-1">
        <p className="text-xs text-muted-foreground">{label}</p>
        <div className="mt-0.5 text-sm">{value}</div>
      </div>
    </div>
  );
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export function OrderDetailPage() {
  const { t } = useTranslation();
  const { formatDateTime } = useFormatDate();
  const { orderStatus, cancelReasonCategories } = useLabels();
  const user = useAuthStore((s) => s.user);
  const showCloseOrder = canCloseOrder(user?.role);
  // Operatsion buyurtma amallari (haydovchi tayinlash, split) — admin/operator.
  // Hisobchi bularni bajarmaydi (backend ham ruxsat bermaydi).
  const canManageOrderFlow =
    user?.role === "company_admin" || user?.role === "operator";
  const isAdmin = user?.role === "company_admin";
  // Kassa (naqd topshirish) tasdiqlash — admin/hisobchi.
  const showConfirmHandover = canManageCashHandover(user?.role);
  const { id } = useParams<{ id: string }>();
  const { data: order, isLoading } = useOrder(id);
  const { data: formData } = useOrderFormData();
  const completePayment = useCompletePayment(id ?? "");
  const splitOrder = useSplitOrder(id ?? "");
  const cancelOrder = useCancelOrder(id ?? "");
  const assignDeliveryDriver = useAssignDeliveryDriver(id ?? "");
  const assignPickupDriver = useAssignPickupDriver(id ?? "");
  const assignOnSiteWasher = useAssignOnSiteWasher(id ?? "");
  const confirmCustomerCollect = useConfirmCustomerCollect(id ?? "");
  const updateLogisticsMode = useUpdateLogisticsMode(id ?? "");
  const deleteOrderItem = useDeleteOrderItem(id ?? "");
  const confirmHandover = useConfirmHandover();

  const [selectedReady, setSelectedReady] = useState<string[]>([]);
  const [paymentOpen, setPaymentOpen] = useState(false);
  const [splitOpen, setSplitOpen] = useState(false);
  const [deliveryOpen, setDeliveryOpen] = useState(false);
  const [pickupOpen, setPickupOpen] = useState(false);
  const [onSiteWasherOpen, setOnSiteWasherOpen] = useState(false);
  const [pickupDriverId, setPickupDriverId] = useState("");
  const [onSiteWasherId, setOnSiteWasherId] = useState("");
  const [deliveryDriverId, setDeliveryDriverId] = useState("");
  const [deliveryScheduledAt, setDeliveryScheduledAt] = useState("");
  const [deliveryNotes, setDeliveryNotes] = useState("");
  const [editingItem, setEditingItem] = useState<OrderItem | null>(null);
  const [deletingItem, setDeletingItem] = useState<OrderItem | null>(null);
  const [managingWashers, setManagingWashers] = useState<OrderItem | null>(
    null,
  );
  const [managingPackagers, setManagingPackagers] = useState<OrderItem | null>(
    null,
  );
  const [adminEditOpen, setAdminEditOpen] = useState(false);
  const [addItemsOpen, setAddItemsOpen] = useState(false);
  const [customerDropOffOpen, setCustomerDropOffOpen] = useState(false);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [cancelCategory, setCancelCategory] = useState("");
  const [cancelReason, setCancelReason] = useState("");
  const [logisticsConfirm, setLogisticsConfirm] = useState<
    | { kind: "pickupMode"; next: "driver" | "customer" }
    | { kind: "deliveryMode"; next: "driver" | "customer" }
    | { kind: "customerCollect" }
    | null
  >(null);
  const [confirmingPayment, setConfirmingPayment] =
    useState<OrderPayment | null>(null);
  const [refundingPayment, setRefundingPayment] =
    useState<OrderPayment | null>(null);
  const [evidenceView, setEvidenceView] = useState<OrderItem | null>(null);

  const waiverSettings = useWaiverSettings();
  const paymentSchema = useMemo(
    () => makeCompletePaymentSchema(waiverSettings.commentThreshold),
    [waiverSettings.commentThreshold],
  );
  const paymentForm = useForm<CompletePaymentFormData>({
    resolver: zodResolver(paymentSchema),
    defaultValues: { lines: [] },
  });

  useEffect(() => {
    if (!order) return;
    const remaining =
      Number(order.totalAmount) -
      Number(order.paidAmount) -
      Number(order.waivedAmount ?? 0);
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
  }, [order, paymentForm]);

  const handleCompletePayment = async (data: CompletePaymentFormData) => {
    await completePayment.mutateAsync(data);
    setPaymentOpen(false);
  };

  const handleSplit = async () => {
    if (!selectedReady.length) return;
    await splitOrder.mutateAsync(selectedReady);
    setSelectedReady([]);
    setSplitOpen(false);
  };

  const toggleReadyItem = (itemId: string) => {
    setSelectedReady((prev) =>
      prev.includes(itemId)
        ? prev.filter((x) => x !== itemId)
        : [...prev, itemId],
    );
  };

  if (isLoading || !order) return <LoadingState />;

  const subtotal = Number(order.subtotalAmount ?? order.totalAmount);
  const total = Number(order.totalAmount);
  const waived = Number(order.waivedAmount ?? 0);
  const remaining = total - Number(order.paidAmount) - waived;
  // Kassada tasdiq kutayotgan to'lovlar (aralash to'lovda bir nechta bo'lishi mumkin).
  const pendingPayments = (order.payments ?? []).filter(
    (p) => p.status === "pending",
  );
  const hasPending = pendingPayments.length > 0;
  const pendingCash = pendingPayments.filter((p) => p.paymentMethod === "cash");
  const pendingCashSum = pendingCash.reduce((s, p) => s + Number(p.amount), 0);
  const pendingClickSum = pendingPayments
    .filter((p) => p.paymentMethod === "click")
    .reduce((s, p) => s + Number(p.amount), 0);
  const pendingTerminalSum = pendingPayments
    .filter((p) => p.paymentMethod === "terminal")
    .reduce((s, p) => s + Number(p.amount), 0);
  const pendingCashDriver = pendingCash[0]?.collectedBy?.fullName ?? "—";
  const packagedStatuses = [
    "packaged",
    "ready_for_delivery",
    "out_for_delivery",
    "completed",
  ];
  const allPackaged = order.items.every((item) =>
    packagedStatuses.includes(item.itemStatus),
  );
  const canAssignDelivery =
    canManageOrderFlow &&
    (order.fulfillmentMode ?? "workshop") !== "on_site" &&
    (order.deliveryMode ?? "driver") === "driver" &&
    allPackaged &&
    order.status !== "completed";
  const canAssignPickup =
    canManageOrderFlow &&
    (order.fulfillmentMode ?? "workshop") !== "on_site" &&
    (order.pickupMode ?? "driver") === "driver" &&
    (order.status === "pending" ||
      (order.status === "in_transit" && order.items.length === 0));
  const canConfirmCustomerDropOff =
    canManageOrderFlow &&
    (order.fulfillmentMode ?? "workshop") !== "on_site" &&
    (order.pickupMode ?? "driver") === "customer" &&
    order.status === "pending" &&
    order.items.length === 0;
  const canConfirmCustomerCollect =
    canManageOrderFlow &&
    (order.fulfillmentMode ?? "workshop") !== "on_site" &&
    (order.deliveryMode ?? "driver") === "customer" &&
    (order.status === "packaged" || order.status === "ready_for_delivery") &&
    allPackaged;
  const canChangePickupMode =
    canManageOrderFlow &&
    (order.fulfillmentMode ?? "workshop") !== "on_site" &&
    (order.status === "pending" ||
      (order.status === "in_transit" && order.items.length === 0));
  const canChangeDeliveryMode =
    canManageOrderFlow &&
    (order.fulfillmentMode ?? "workshop") !== "on_site" &&
    order.status !== "completed" &&
    order.status !== "cancelled" &&
    order.status !== "out_for_delivery";
  const isOnSite = (order.fulfillmentMode ?? "workshop") === "on_site";
  const canAssignOnSiteWasher =
    canManageOrderFlow &&
    isOnSite &&
    (order.status === "pending" ||
      (order.status === "in_transit" && order.items.length === 0));
  const canEditOrder =
    canEditOrderDetails(user?.role) && order.status !== "completed";
  const canCancelOrder =
    canEditOrderDetails(user?.role) &&
    order.status !== "completed" &&
    order.status !== "cancelled";

  const handleCancelOrder = async () => {
    if (!cancelCategory || !cancelReason.trim()) return;
    await cancelOrder.mutateAsync({
      category: cancelCategory,
      reason: cancelReason.trim(),
    });
    setCancelOpen(false);
    setCancelCategory("");
    setCancelReason("");
  };
  const driverOptions =
    formData?.drivers.map((d) => ({ value: d.id, label: d.fullName })) ?? [];
  const onSiteWasherOptions =
    formData?.onSiteWashers?.map((w) => ({
      value: w.id,
      label: w.fullName,
    })) ?? [];

  const handleAssignDelivery = async () => {
    const isScheduled =
      order.status === "ready_for_delivery" || !!order.deliveryScheduledAt;
    await assignDeliveryDriver.mutateAsync({
      deliveryDriverId: deliveryDriverId || undefined,
      deliveryScheduledAt: deliveryScheduledAt || undefined,
      deliveryNotes: deliveryNotes || undefined,
      toastIntent: isScheduled ? "update" : "schedule",
    });
    setDeliveryOpen(false);
    setDeliveryDriverId("");
    setDeliveryScheduledAt("");
    setDeliveryNotes("");
  };

  const handleAssignPickup = async () => {
    await assignPickupDriver.mutateAsync(pickupDriverId || undefined);
    setPickupOpen(false);
    setPickupDriverId("");
  };

  const handleAssignOnSiteWasher = async () => {
    await assignOnSiteWasher.mutateAsync(onSiteWasherId || null);
    setOnSiteWasherOpen(false);
    setOnSiteWasherId("");
  };

  const openPickupDialog = () => {
    setPickupDriverId(order.driverId ?? "");
    setPickupOpen(true);
  };

  const openOnSiteWasherDialog = () => {
    setOnSiteWasherId(order.onSiteWasherId ?? "");
    setOnSiteWasherOpen(true);
  };

  const openDeliveryDialog = () => {
    setDeliveryDriverId(order.deliveryDriverId ?? "");
    setDeliveryScheduledAt(toDatetimeLocalValue(order.deliveryScheduledAt));
    setDeliveryNotes(order.deliveryNotes ?? "");
    setDeliveryOpen(true);
  };

  const productStatus = resolveProductStatus(
    order.status,
    order.intakeReason,
    order.intakeDisposition,
  );
  const headerIntakeIntent =
    order.status === "pending_intake"
      ? resolveIntakeIntent(order.intakeReason, order.intakeDisposition)
      : null;

  return (
    <div className="space-y-6">
      {/* ── Header ── */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight">
              {t("orderDetail.title", { number: order.orderNumber })}
            </h1>
            <StatusBadge status={productStatus} labels={orderStatus} />
            {headerIntakeIntent ? (
              <span className="inline-flex items-center rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-medium text-amber-800 dark:bg-amber-900/40 dark:text-amber-200">
                {t("orders.attention.intakeTitle")}
                {` · ${t(`tasks.intake.intent.${headerIntakeIntent}`)}`}
              </span>
            ) : null}
            <PriorityBadge priority={order.priority} />
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            {formatDateTime(order.createdAt)}
            {order.customer?.fullName ? ` · ${order.customer.fullName}` : ""}
          </p>
        </div>
        <div className="flex gap-2">
          <StatusGlossaryDialog variant="order" />
          <Button variant="outline" asChild>
            <Link to="/orders">
              <ArrowLeft size={16} />
              {t("common.actions.back")}
            </Link>
          </Button>
        </div>
      </div>

      {/* ── Status stepper (yoki bekor qilingan banner) ── */}
      <Card>
        <CardContent className="px-4 py-4 sm:px-6">
          {order.status === "cancelled" ? (
            <div className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm">
              <Ban className="mt-0.5 size-4 shrink-0 text-destructive" />
              <div className="space-y-0.5">
                <p className="font-semibold text-destructive">
                  {t("orderDetail.cancel.banner")}
                </p>
                {order.cancelledFromStatus ? (
                  <p className="text-muted-foreground">
                    {t("orderDetail.cancel.fromStatus")}:{" "}
                    {orderStatus[order.cancelledFromStatus] ??
                      order.cancelledFromStatus}
                  </p>
                ) : null}
                {order.cancelReasonCategory ? (
                  <p className="text-muted-foreground">
                    {t("orderDetail.cancel.categoryLabel")}:{" "}
                    {cancelReasonCategories[order.cancelReasonCategory] ??
                      order.cancelReasonCategory}
                  </p>
                ) : null}
                {order.cancelReason ? (
                  <p className="text-muted-foreground">
                    {t("orderDetail.cancel.noteLabel")}: {order.cancelReason}
                  </p>
                ) : null}
              </div>
            </div>
          ) : (
            <StatusStepper
              status={order.status}
              intakeReason={order.intakeReason}
              intakeDisposition={order.intakeDisposition}
              labels={orderStatus}
            />
          )}
        </CardContent>
      </Card>

      {/* ── Financial summary ── */}
      <div className="grid gap-3 sm:grid-cols-3">
        <Card>
          <CardContent className="flex items-center gap-4 p-5">
            <div className="rounded-xl bg-muted p-2.5">
              <Wallet className="size-5 text-muted-foreground" />
            </div>
            <div>
              <p className="text-xs text-muted-foreground">
                {t("common.fields.totalAmount")}
              </p>
              <p className="text-xl font-bold tabular-nums">
                {formatMoney(total)}
              </p>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="flex items-center gap-4 p-5">
            <div className="rounded-xl bg-emerald-100 p-2.5 dark:bg-emerald-950/50">
              <CheckCircle2 className="size-5 text-emerald-600 dark:text-emerald-400" />
            </div>
            <div>
              <p className="text-xs text-muted-foreground">
                {t("common.fields.paid")}
              </p>
              <p className="text-xl font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
                {formatMoney(order.paidAmount)}
              </p>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="flex items-center gap-4 p-5">
            <div
              className={cn(
                "rounded-xl p-2.5",
                remaining > 0
                  ? "bg-amber-100 dark:bg-amber-950/50"
                  : "bg-muted",
              )}
            >
              <AlertCircle
                className={cn(
                  "size-5",
                  remaining > 0
                    ? "text-amber-600 dark:text-amber-400"
                    : "text-muted-foreground",
                )}
              />
            </div>
            <div>
              <p className="text-xs text-muted-foreground">
                {t("common.fields.remaining")}
              </p>
              <p
                className={cn(
                  "text-xl font-bold tabular-nums",
                  remaining > 0 ? "text-amber-600 dark:text-amber-400" : "",
                )}
              >
                {formatMoney(remaining)}
              </p>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* ── Pending payment confirmation alert (aralash to'lovni ham qamraydi) ── */}
      {hasPending && showConfirmHandover && (
        <div className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 dark:border-amber-800/50 dark:bg-amber-950/30">
          <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300">
            <Wallet className="size-5" />
          </div>
          <div className="min-w-0 flex-1 space-y-2">
            <p className="font-semibold text-amber-900 dark:text-amber-100">
              {t("orderDetail.pendingHandover.title")}
            </p>
            <PendingPaymentBannerLines
              amounts={{
                cash: pendingCashSum,
                click: pendingClickSum,
                terminal: pendingTerminalSum,
              }}
              cashExtra={pendingCashSum > 0 ? pendingCashDriver : undefined}
            />
            <p className="text-xs text-amber-600/90 dark:text-amber-300/80">
              {t("orderDetail.pendingHandover.hint")}
            </p>
          </div>
        </div>
      )}

      {/* ── Info grid ── */}
      <div className="grid gap-4 lg:grid-cols-2">
        {/* Customer */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">
              {t("orderDetail.sections.customer")}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <InfoRow
              icon={User}
              label={t("common.fields.customer")}
              value={
                <span className="font-semibold">
                  {order.customer?.fullName}
                </span>
              }
            />
            <InfoRow
              icon={Phone}
              label={t("common.fields.phone")}
              value={
                <a
                  href={`tel:${order.customer?.phoneNumber}`}
                  className="text-primary hover:underline"
                >
                  {formatPhoneOrDash(order.customer?.phoneNumber)}
                </a>
              }
            />
            {(order.customer?.address?.trim() ||
              order.customer?.locationLat) && (
              <InfoRow
                icon={MapPin}
                label={t("common.fields.address")}
                value={
                  <div className="space-y-2">
                    {order.customer?.address && (
                      <p className="text-muted-foreground">
                        {order.customer.address}
                      </p>
                    )}
                    {/* Only pass coords — address text shown above, no double MapPin */}
                    <CustomerLocationLinks
                      locationLat={order.customer?.locationLat}
                      locationLng={order.customer?.locationLng}
                      prominent={user?.role === "driver"}
                    />
                  </div>
                }
              />
            )}
            {Number(order.customer?.debtBalance) > 0 && (
              <InfoRow
                icon={Banknote}
                label={t("customers.detail.debt")}
                value={
                  <span className="font-semibold text-amber-600 dark:text-amber-400">
                    {formatMoney(order.customer?.debtBalance ?? 0)}
                  </span>
                }
              />
            )}
            {order.notes && (
              <InfoRow
                icon={MessageSquare}
                label={t("common.fields.notes")}
                value={
                  <span className="text-muted-foreground">{order.notes}</span>
                }
              />
            )}
            {(order.onSiteNote || order.driverNote) && (
              <InfoRow
                icon={Truck}
                label={
                  isOnSite
                    ? t("createOrder.fields.onSiteNote")
                    : t("createOrder.fields.driverNote")
                }
                value={
                  <span className="text-muted-foreground">
                    {isOnSite
                      ? order.onSiteNote || order.driverNote
                      : order.driverNote}
                  </span>
                }
              />
            )}
          </CardContent>
        </Card>

        {/* Order meta */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">
              {t("orderDetail.sections.orderInfo")}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <InfoRow
              icon={Calendar}
              label={t("common.fields.createdAt")}
              value={formatDateTime(order.createdAt)}
            />
            {order.operator && (
              <InfoRow
                icon={Headset}
                label={t("common.fields.operator")}
                value={
                  <span className="font-medium">{order.operator.fullName}</span>
                }
              />
            )}
            <InfoRow
              icon={Truck}
              label={t("orderDetail.fields.fulfillmentMode")}
              value={t(`fulfillmentMode.${order.fulfillmentMode ?? "workshop"}`)}
            />
            {isOnSite ? (
              <InfoRow
                icon={User}
                label={t("createOrder.fields.onSiteWasher")}
                value={
                  order.onSiteWasher?.fullName ?? (
                    <span className="text-muted-foreground">
                      {t("tasks.onSite.unassigned")}
                    </span>
                  )
                }
              />
            ) : order.driver ? (
              <InfoRow
                icon={Truck}
                label={t("orderDetail.fields.pickupDriver")}
                value={order.driver.fullName}
              />
            ) : (order.pickupMode ?? "driver") === "customer" ? (
              <InfoRow
                icon={User}
                label={t("orderDetail.fields.pickupMode")}
                value={t("createOrder.logisticsMode.customerPickup")}
              />
            ) : order.status === "pending" ? (
              <InfoRow
                icon={Truck}
                label={t("orderDetail.fields.pickupDriver")}
                value={
                  <span className="text-muted-foreground">
                    {t("orderDetail.customer.pickupDriverUnassigned")}
                  </span>
                }
              />
            ) : null}
            {(isOnSite
              ? order.onSiteScheduledAt || order.pickupScheduledAt
              : order.pickupScheduledAt) && (
              <InfoRow
                icon={Calendar}
                label={
                  isOnSite
                    ? t("tasks.fields.visitAt")
                    : t("tasks.fields.pickupAt")
                }
                value={formatDateTime(
                  (isOnSite
                    ? order.onSiteScheduledAt || order.pickupScheduledAt
                    : order.pickupScheduledAt)!,
                )}
              />
            )}
            {!isOnSite && order.deliveryDriver ? (
              <InfoRow
                icon={Truck}
                label={t("orderDetail.fields.deliveryDriver")}
                value={order.deliveryDriver.fullName}
              />
            ) : !isOnSite && (order.deliveryMode ?? "driver") === "customer" ? (
              <InfoRow
                icon={User}
                label={t("orderDetail.fields.deliveryMode")}
                value={t("createOrder.logisticsMode.customerDelivery")}
              />
            ) : !isOnSite && canAssignDelivery ? (
              <InfoRow
                icon={Truck}
                label={t("orderDetail.fields.deliveryDriver")}
                value={
                  <span className="text-muted-foreground">
                    {t("orderDetail.customer.deliveryDriverUnassigned")}
                  </span>
                }
              />
            ) : null}
            {order.deliveryScheduledAt && (
              <InfoRow
                icon={Calendar}
                label={t("orderDetail.deliveryDialog.scheduleLabel")}
                value={formatDateTime(order.deliveryScheduledAt)}
              />
            )}
            {order.deliveryNotes && (
              <InfoRow
                icon={MessageSquare}
                label={t("orderDetail.deliveryDialog.notesLabel")}
                value={
                  <span className="text-muted-foreground">
                    {order.deliveryNotes}
                  </span>
                }
              />
            )}
          </CardContent>
        </Card>
      </div>

      {/* ── Actions ── */}
      {(canEditOrder ||
        canCancelOrder ||
        canAssignPickup ||
        canAssignDelivery ||
        canConfirmCustomerDropOff ||
        canConfirmCustomerCollect ||
        canChangePickupMode ||
        canChangeDeliveryMode ||
        (canManageOrderFlow && selectedReady.length > 0) ||
        (showCloseOrder &&
          order.status === "out_for_delivery" &&
          !hasPending)) && (
        <div className="flex flex-wrap gap-2">
          {canEditOrder && (
            <Button variant="outline" onClick={() => setAdminEditOpen(true)}>
              <Pencil size={16} />
              {t("orderDetail.correction.editOrder")}
            </Button>
          )}
          {canCancelOrder && (
            <Button
              variant="outline"
              className="text-destructive hover:bg-destructive/10"
              onClick={() => {
                setCancelReason("");
                setCancelOpen(true);
              }}
            >
              <Ban size={16} />
              {t("orderDetail.cancel.button")}
            </Button>
          )}
          {canEditOrder &&
          formData?.services?.length &&
          !canConfirmCustomerDropOff ? (
            <Button variant="outline" onClick={() => setAddItemsOpen(true)}>
              <Plus size={16} />
              {t("orderDetail.addItems.button")}
            </Button>
          ) : null}
          {canConfirmCustomerDropOff && formData?.services?.length ? (
            <Button
              variant="outline"
              onClick={() => setCustomerDropOffOpen(true)}
            >
              <Package size={16} />
              {t("orderDetail.actions.customerDropoff")}
            </Button>
          ) : null}
          {canAssignOnSiteWasher && (
            <Button variant="outline" onClick={openOnSiteWasherDialog}>
              <UserPlus size={16} />
              {order.onSiteWasher
                ? t("orderDetail.actions.changeOnSiteWasher")
                : t("orderDetail.actions.assignOnSiteWasher")}
            </Button>
          )}
          {canAssignPickup && (
            <Button variant="outline" onClick={openPickupDialog}>
              <Package size={16} />
              {order.driver
                ? t("orderDetail.actions.changePickupDriver")
                : t("orderDetail.actions.assignPickupDriver")}
            </Button>
          )}
          {canChangePickupMode && (
            <Button
              variant="outline"
              disabled={updateLogisticsMode.isPending}
              onClick={() =>
                setLogisticsConfirm({
                  kind: "pickupMode",
                  next:
                    (order.pickupMode ?? "driver") === "driver"
                      ? "customer"
                      : "driver",
                })
              }
            >
              <User size={16} />
              {(order.pickupMode ?? "driver") === "driver"
                ? t("orderDetail.actions.switchToCustomerPickup")
                : t("orderDetail.actions.switchToDriverPickup")}
            </Button>
          )}
          {canAssignDelivery && (
            <Button variant="outline" onClick={openDeliveryDialog}>
              <Truck size={16} />
              {order.deliveryDriver
                ? t("orderDetail.actions.changeDeliveryDriver")
                : t("orderDetail.actions.assignDeliveryDriver")}
            </Button>
          )}
          {canChangeDeliveryMode && (
            <Button
              variant="outline"
              disabled={updateLogisticsMode.isPending}
              onClick={() =>
                setLogisticsConfirm({
                  kind: "deliveryMode",
                  next:
                    (order.deliveryMode ?? "driver") === "driver"
                      ? "customer"
                      : "driver",
                })
              }
            >
              <User size={16} />
              {(order.deliveryMode ?? "driver") === "driver"
                ? t("orderDetail.actions.switchToCustomerDelivery")
                : t("orderDetail.actions.switchToDriverDelivery")}
            </Button>
          )}
          {canConfirmCustomerCollect && (
            <Button
              variant="outline"
              onClick={() => setLogisticsConfirm({ kind: "customerCollect" })}
              disabled={confirmCustomerCollect.isPending}
            >
              <CheckCircle2 size={16} />
              {confirmCustomerCollect.isPending
                ? t("orderDetail.actions.customerCollecting")
                : t("orderDetail.actions.customerCollect")}
            </Button>
          )}
          {canManageOrderFlow &&
            selectedReady.length > 0 &&
            selectedReady.length < order.items.length && (
              <Button variant="outline" onClick={() => setSplitOpen(true)}>
                <Split size={16} />
                {t("orderDetail.actions.split", {
                  count: selectedReady.length,
                })}
              </Button>
            )}
          {showCloseOrder &&
            order.status === "out_for_delivery" &&
            !hasPending && (
              <Button onClick={() => setPaymentOpen(true)}>
                <CreditCard size={16} />
                {t("orderDetail.actions.closeOrder")}
              </Button>
            )}
        </div>
      )}

      {/* ── Items ── */}
      <Card className="overflow-hidden">
        <CardHeader className="border-b pb-3">
          <CardTitle className="flex items-center gap-2 text-base">
            <Package className="size-4 text-primary" />
            {t("orderDetail.sections.items")}
            <span className="ml-1 rounded-full bg-muted px-2 py-0.5 text-xs font-normal text-muted-foreground">
              {order.items.length}
            </span>
          </CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow className="bg-muted/30">
                  <TableIndexHead />
                  {order.status !== "completed" && (
                    <TableHead className="w-10" />
                  )}
                  <TableHead className="font-medium">
                    {t("common.fields.id")}
                  </TableHead>
                  <TableHead className="font-medium">
                    {t("common.fields.service")}
                  </TableHead>
                  <TableHead className="font-medium">
                    {t("createOrder.fields.measure")}
                  </TableHead>
                  <TableHead className="font-medium">
                    {t("orderDetail.fields.unitPrice")}
                  </TableHead>
                  <TableHead className="text-right font-medium">
                    {t("orderDetail.fields.lineTotal")}
                  </TableHead>
                  <TableHead className="font-medium">
                    {t("common.fields.status")}
                  </TableHead>
                  <TableHead className="font-medium">
                    <span className="inline-flex items-center gap-1.5">
                      <Droplets className="size-3.5 text-muted-foreground" />
                      {t("orderDetail.fields.washers")}
                    </span>
                  </TableHead>
                  <TableHead className="font-medium">
                    <span className="inline-flex items-center gap-1.5">
                      <Package className="size-3.5 text-muted-foreground" />
                      {t("orderDetail.fields.packagers")}
                    </span>
                  </TableHead>
                  <TableHead className="font-medium">
                    {t("orderDetail.fields.rack")}
                  </TableHead>
                  <TableHead className="font-medium">
                    {t("orderDetail.fields.evidence")}
                  </TableHead>
                  {canEditOrder && (
                    <TableHead className="w-12 font-medium">
                      {t("common.fields.actions")}
                    </TableHead>
                  )}
                </TableRow>
              </TableHeader>
              <TableBody>
                {order.items.map((item, index) => {
                  const service = item.service
                    ? {
                        pricePerUnit: item.service.pricePerUnit ?? "0",
                        unitType: item.service.unitType ?? "piece",
                      }
                    : undefined;
                  const pending = isPricePending(
                    {
                      serviceId: item.serviceId,
                      unitPrice: item.unitPrice,
                      area: item.area,
                      quantity: item.quantity,
                    },
                    service,
                  );
                  const lineTotal = computeItemLineTotal(
                    {
                      serviceId: item.serviceId,
                      unitPrice: item.unitPrice,
                      area: item.area,
                      quantity: item.quantity,
                    },
                    service,
                    order.servicePriceOverrides,
                  );

                  return (
                    <TableRow key={item.id} className="group">
                      <TableIndexCell index={index} />
                      {order.status !== "completed" && (
                        <TableCell>
                          {[
                            "packaged",
                            "in_storage",
                            "ready_for_delivery",
                          ].includes(item.itemStatus) && (
                            <input
                              type="checkbox"
                              className="h-4 w-4 rounded accent-primary"
                              checked={selectedReady.includes(item.id)}
                              onChange={() => toggleReadyItem(item.id)}
                            />
                          )}
                        </TableCell>
                      )}
                      <TableCell className="font-mono font-semibold text-primary">
                        <div className="flex flex-wrap items-center gap-1.5">
                          {isAdmin ? (
                            <Link
                              to={`/orders/${order.id}/items/${item.id}`}
                              className="hover:underline"
                              title={t("itemDetail.openHint")}
                            >
                              {item.shortId}
                            </Link>
                          ) : (
                            item.shortId
                          )}
                          {item.isRewash && <RewashBadge itemStatus={item.itemStatus} />}
                        </div>
                      </TableCell>
                      <TableCell className="whitespace-nowrap">
                        {item.service?.name}
                      </TableCell>
                      <TableCell className="whitespace-nowrap text-sm text-muted-foreground">
                        {(() => {
                          if (item.service?.unitType === "piece") {
                            return t("createOrder.item.quantityValue", {
                              count: item.quantity ?? 1,
                            });
                          }
                          if (item.service?.unitType === "kg") {
                            const kg = formatMeasureValue(item.area);
                            return kg ? `${kg} kg` : "—";
                          }
                          return (
                            formatSqMeterLabel({
                              width: item.width,
                              length: item.length,
                              area: item.area,
                            }) || "—"
                          );
                        })()}
                      </TableCell>
                      <TableCell className="whitespace-nowrap">
                        <ItemPriceDisplay
                          item={{
                            serviceId: item.serviceId,
                            unitPrice: item.unitPrice,
                            area: item.area,
                            quantity: item.quantity,
                          }}
                          service={service}
                          overrides={order.servicePriceOverrides}
                          pending={pending}
                        />
                      </TableCell>
                      <TableCell className="text-right">
                        <ItemLineTotalDisplay
                          amount={lineTotal}
                          pending={pending}
                        />
                      </TableCell>
                      <TableCell>
                        <StatusBadge
                          status={item.itemStatus}
                          labels={orderStatus}
                        />
                      </TableCell>
                      <TableCell className="whitespace-nowrap text-sm text-muted-foreground">
                        <div className="flex items-center gap-1.5">
                          <span>
                            {item.washers?.length
                              ? item.washers
                                  .filter((w) => w.approved !== false)
                                  .map((w) => {
                                    const pct = Math.round(Number(w.share) * 100);
                                    const pctLabel = Number.isFinite(pct)
                                      ? ` ${pct}%`
                                      : "";
                                    const name = w.isLead
                                      ? `${w.worker?.fullName ?? ""} (${t("tasks.washers.lead")})`
                                      : (w.worker?.fullName ?? "");
                                    return name ? `${name}${pctLabel}` : "";
                                  })
                                  .filter(Boolean)
                                  .join(", ") ||
                                (item.worker?.fullName ?? "—")
                              : (item.worker?.fullName ?? "—")}
                          </span>
                          {item.washers?.some((w) => w.approved === false) && (
                            <span className="rounded-full bg-amber-100 px-1.5 py-0.5 text-[10px] font-medium text-amber-700 dark:bg-amber-950/40 dark:text-amber-400">
                              {
                                item.washers.filter((w) => w.approved === false)
                                  .length
                              }
                            </span>
                          )}
                          {canEditOrder && item.itemStatus === "washing" && (
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              className="size-6 shrink-0"
                              onClick={() => setManagingWashers(item)}
                              aria-label={t("tasks.washers.edit")}
                            >
                              <UserPlus className="size-3.5" />
                            </Button>
                          )}
                        </div>
                      </TableCell>
                      <TableCell className="whitespace-nowrap text-sm text-muted-foreground">
                        <div className="flex items-center gap-1.5">
                          <span>
                            {item.packagers?.length
                              ? item.packagers
                                  .filter((p) => p.approved !== false)
                                  .map((p) => {
                                    const pct = Math.round(Number(p.share) * 100);
                                    const pctLabel = Number.isFinite(pct)
                                      ? ` ${pct}%`
                                      : "";
                                    const name = p.isLead
                                      ? `${p.worker?.fullName ?? ""} (${t("tasks.washers.lead")})`
                                      : (p.worker?.fullName ?? "");
                                    return name ? `${name}${pctLabel}` : "";
                                  })
                                  .filter(Boolean)
                                  .join(", ") ||
                                (item.packager?.fullName ?? "—")
                              : (item.packager?.fullName ?? "—")}
                          </span>
                          {item.packagers?.some(
                            (p) => p.approved === false,
                          ) && (
                            <span className="rounded-full bg-amber-100 px-1.5 py-0.5 text-[10px] font-medium text-amber-700 dark:bg-amber-950/40 dark:text-amber-400">
                              {
                                item.packagers.filter(
                                  (p) => p.approved === false,
                                ).length
                              }
                            </span>
                          )}
                          {canEditOrder && item.itemStatus === "packaging" && (
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              className="size-6 shrink-0"
                              onClick={() => setManagingPackagers(item)}
                              aria-label={t("tasks.packagers.edit")}
                            >
                              <UserPlus className="size-3.5" />
                            </Button>
                          )}
                        </div>
                      </TableCell>
                      <TableCell className="text-sm text-muted-foreground">
                        {item.rackNumber ?? "—"}
                      </TableCell>
                      <TableCell>
                        {(item.defectPhotos?.length ?? 0) > 0 ||
                        item.defectNote ? (
                          <button
                            type="button"
                            onClick={() => setEvidenceView(item)}
                            className="inline-flex max-w-[180px] items-center gap-1.5 rounded-md border border-amber-200 bg-amber-50 px-2 py-1 text-xs font-medium text-amber-800 transition-colors hover:bg-amber-100 dark:border-amber-800/50 dark:bg-amber-950/30 dark:text-amber-300 dark:hover:bg-amber-950/50"
                            title={
                              item.defectNote ??
                              t("orderDetail.fields.evidenceView")
                            }
                          >
                            <TriangleAlert className="size-3.5 shrink-0" />
                            <span className="truncate">
                              {item.defectNote ||
                                (item.defectPhotos?.length
                                  ? t("orderDetail.fields.evidencePhotos", {
                                      count: item.defectPhotos.length,
                                    })
                                  : t("orderDetail.fields.evidenceView"))}
                            </span>
                          </button>
                        ) : (
                          <span className="text-muted-foreground/50">—</span>
                        )}
                      </TableCell>
                      {canEditOrder && (
                        <TableCell>
                          <div className="flex items-center gap-0.5 opacity-0 transition-opacity group-hover:opacity-100">
                            {isAdmin && (
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                className="size-8"
                                asChild
                                aria-label={t("itemDetail.openHint")}
                              >
                                <Link to={`/orders/${order.id}/items/${item.id}`}>
                                  <Eye className="size-4" />
                                </Link>
                              </Button>
                            )}
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              className="size-8"
                              onClick={() => setEditingItem(item)}
                              aria-label={t("orderDetail.correction.editItem")}
                            >
                              <Pencil className="size-4" />
                            </Button>
                            {order.items.length > 1 && (
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                className="size-8 text-muted-foreground hover:text-destructive"
                                onClick={() => setDeletingItem(item)}
                                aria-label={t(
                                  "orderDetail.correction.deleteItem",
                                )}
                              >
                                <Trash2 className="size-4" />
                              </Button>
                            )}
                          </div>
                        </TableCell>
                      )}
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      {/* ── Pricing summary ── */}
      <OrderPricingCard
        items={order.items}
        subtotalAmount={String(subtotal)}
        totalAmount={order.totalAmount}
        paidAmount={order.paidAmount}
        waivedAmount={order.waivedAmount}
        discountType={order.discountType}
        discountPercent={order.discountPercent}
        discountValue={order.discountValue}
        servicePriceOverrides={order.servicePriceOverrides}
        services={formData?.services}
        payments={order.payments}
        onConfirmPayment={
          showConfirmHandover ? setConfirmingPayment : undefined
        }
        isConfirming={confirmHandover.isPending}
        onRefundPayment={
          showConfirmHandover ? setRefundingPayment : undefined
        }
      />

      {/* ── Activity log (faqat admin) ── */}
      {isAdmin && (
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-base">
              <History className="size-4 text-primary" />
              {t("orderDetail.sections.activity")}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <OrderActivityTimeline logs={order.activityLogs} />
          </CardContent>
        </Card>
      )}

      {/* ── Dialogs ── */}
      <FormDialog
        open={paymentOpen}
        onOpenChange={setPaymentOpen}
        title={t("orderDetail.actions.closeOrder")}
        description={t("orderDetail.paymentDialog.description")}
        form={paymentForm}
        onSubmit={handleCompletePayment}
        isSubmitting={completePayment.isPending}
        submitLabel={t("orderDetail.paymentDialog.submit")}
        loadingLabel={t("orderDetail.paymentDialog.submitting")}
      >
        <div className="space-y-1.5">
          <label className="text-sm font-medium">
            {t("common.fields.paymentMethod")}
          </label>
          <TenderLinesInput
            value={paymentForm.watch("lines") ?? []}
            onChange={(lines) =>
              paymentForm.setValue("lines", lines, { shouldValidate: true })
            }
            remaining={remaining}
          />
        </div>
        {(() => {
          const sumLines = (paymentForm.watch("lines") ?? []).reduce(
            (s, l) => s + (Number(l.amount) || 0),
            0,
          );
          const willWaive = Number(paymentForm.watch("waiveAmount")) || 0;
          const leftover = Math.max(0, remaining - sumLines);
          const netDebt = Math.max(0, leftover - willWaive);
          return (
            <>
              <div className="-mt-1 flex items-center justify-between gap-2 text-xs">
                <button
                  type="button"
                  onClick={() =>
                    paymentForm.setValue("lines", [], { shouldValidate: true })
                  }
                  className="text-primary hover:underline"
                >
                  {t("orderDetail.paymentDialog.deferAll")}
                </button>
                {netDebt > 0 && (
                  <span className="text-amber-600">
                    {t("orderDetail.paymentDialog.willBeDebt", {
                      amount: formatMoney(netDebt),
                    })}
                  </span>
                )}
              </div>
              {leftover > 0 && <WaiverFields maxWaivable={leftover} />}
              {netDebt > 0 && (
                <div className="space-y-1">
                  <label className="text-xs text-muted-foreground">
                    {t("orderDetail.paymentDialog.dueDateLabel")}
                  </label>
                  <input
                    type="datetime-local"
                    value={paymentForm.watch("debtDueAt") ?? ""}
                    onChange={(e) =>
                      paymentForm.setValue("debtDueAt", e.target.value)
                    }
                    className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
                  />
                </div>
              )}
            </>
          );
        })()}
      </FormDialog>

      <Dialog open={pickupOpen} onOpenChange={setPickupOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {order.driver
                ? t("orderDetail.pickupDialog.changeTitle")
                : t("orderDetail.pickupDialog.title")}
            </DialogTitle>
            <DialogDescription>
              {t("orderDetail.pickupDialog.description")}
            </DialogDescription>
          </DialogHeader>
          <DialogBody className="space-y-2">
            <label className="text-sm font-medium" htmlFor="pickupDriver">
              {t("orderDetail.pickupDialog.driverLabel")}
            </label>
            <select
              id="pickupDriver"
              className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
              value={pickupDriverId}
              onChange={(e) => setPickupDriverId(e.target.value)}
            >
              <option value="">{t("createOrder.fields.driverPool")}</option>
              {driverOptions.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </DialogBody>
          <DialogFooter>
            <Button variant="outline" onClick={() => setPickupOpen(false)}>
              {t("common.actions.cancel")}
            </Button>
            <Button
              onClick={() => void handleAssignPickup()}
              disabled={assignPickupDriver.isPending}
            >
              {assignPickupDriver.isPending
                ? t("common.actions.saving")
                : t("orderDetail.pickupDialog.submit")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={onSiteWasherOpen} onOpenChange={setOnSiteWasherOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {order.onSiteWasher
                ? t("orderDetail.onSiteDialog.changeTitle")
                : t("orderDetail.onSiteDialog.title")}
            </DialogTitle>
            <DialogDescription>
              {t("orderDetail.onSiteDialog.description")}
            </DialogDescription>
          </DialogHeader>
          <DialogBody className="space-y-2">
            <label className="text-sm font-medium" htmlFor="onSiteWasher">
              {t("createOrder.fields.onSiteWasher")}
            </label>
            <select
              id="onSiteWasher"
              className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
              value={onSiteWasherId}
              onChange={(e) => setOnSiteWasherId(e.target.value)}
            >
              <option value="">
                {t("createOrder.fields.onSiteWasherPool")}
              </option>
              {onSiteWasherOptions.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </DialogBody>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setOnSiteWasherOpen(false)}
            >
              {t("common.actions.cancel")}
            </Button>
            <Button
              onClick={() => void handleAssignOnSiteWasher()}
              disabled={assignOnSiteWasher.isPending}
            >
              {assignOnSiteWasher.isPending
                ? t("common.actions.saving")
                : t("orderDetail.onSiteDialog.submit")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={deliveryOpen} onOpenChange={setDeliveryOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {order.deliveryDriver
                ? t("orderDetail.deliveryDialog.changeTitle")
                : t("orderDetail.deliveryDialog.title")}
            </DialogTitle>
            <DialogDescription>
              {t("orderDetail.deliveryDialog.description")}
            </DialogDescription>
          </DialogHeader>
          <DialogBody className="space-y-2">
            <label className="text-sm font-medium" htmlFor="deliveryDriver">
              {t("orderDetail.deliveryDialog.driverLabel")}
            </label>
            <select
              id="deliveryDriver"
              className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
              value={deliveryDriverId}
              onChange={(e) => setDeliveryDriverId(e.target.value)}
            >
              <option value="">{t("common.options.unselected")}</option>
              {driverOptions.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
            <label className="text-sm font-medium" htmlFor="deliverySchedule">
              {t("orderDetail.deliveryDialog.scheduleLabel")}
            </label>
            <input
              id="deliverySchedule"
              type="datetime-local"
              className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
              value={deliveryScheduledAt}
              onChange={(e) => setDeliveryScheduledAt(e.target.value)}
            />
            <label className="text-sm font-medium" htmlFor="deliveryNotes">
              {t("orderDetail.deliveryDialog.notesLabel")}
            </label>
            <Textarea
              id="deliveryNotes"
              rows={3}
              placeholder={t("tasks.operator.deliveryNotes")}
              value={deliveryNotes}
              onChange={(e) => setDeliveryNotes(e.target.value)}
            />
          </DialogBody>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeliveryOpen(false)}>
              {t("common.actions.cancel")}
            </Button>
            <Button
              onClick={() => void handleAssignDelivery()}
              disabled={assignDeliveryDriver.isPending}
            >
              {assignDeliveryDriver.isPending
                ? t("common.actions.saving")
                : t("orderDetail.deliveryDialog.submit")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={splitOpen} onOpenChange={setSplitOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("orderDetail.splitDialog.title")}</DialogTitle>
            <DialogDescription>
              {t("orderDetail.splitDialog.description", {
                count: selectedReady.length,
              })}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setSplitOpen(false)}>
              {t("common.actions.cancel")}
            </Button>
            <Button onClick={handleSplit} disabled={splitOrder.isPending}>
              {splitOrder.isPending
                ? t("common.actions.creating")
                : t("orderDetail.splitDialog.submit")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {editingItem && id && (
        <OrderItemEditDialog
          orderId={id}
          item={editingItem}
          open={Boolean(editingItem)}
          onOpenChange={(open) => {
            if (!open) setEditingItem(null);
          }}
        />
      )}

      {deletingItem && (
        <ConfirmDialog
          open={Boolean(deletingItem)}
          onOpenChange={(open) => {
            if (!open) setDeletingItem(null);
          }}
          title={t("orderDetail.deleteItem.title")}
          description={t("orderDetail.deleteItem.description", {
            shortId: deletingItem.shortId,
            service: deletingItem.service?.name ?? "",
          })}
          confirmLabel={t("orderDetail.deleteItem.confirm")}
          confirmVariant="destructive"
          isLoading={deleteOrderItem.isPending}
          onConfirm={() =>
            deleteOrderItem.mutate(deletingItem.id, {
              onSuccess: () => setDeletingItem(null),
            })
          }
        />
      )}

      <ConfirmDialog
        open={Boolean(logisticsConfirm)}
        onOpenChange={(open) => {
          if (!open) setLogisticsConfirm(null);
        }}
        title={
          logisticsConfirm?.kind === "customerCollect"
            ? t("orderDetail.confirm.customerCollectTitle")
            : logisticsConfirm?.kind === "pickupMode"
              ? logisticsConfirm.next === "customer"
                ? t("orderDetail.confirm.customerPickupTitle")
                : t("orderDetail.confirm.driverPickupTitle")
              : logisticsConfirm?.next === "customer"
                ? t("orderDetail.confirm.customerDeliveryTitle")
                : t("orderDetail.confirm.driverDeliveryTitle")
        }
        description={
          logisticsConfirm?.kind === "customerCollect"
            ? t("orderDetail.confirm.customerCollectDesc")
            : logisticsConfirm?.kind === "pickupMode"
              ? logisticsConfirm.next === "customer"
                ? t("orderDetail.confirm.customerPickupDesc")
                : t("orderDetail.confirm.driverPickupDesc")
              : logisticsConfirm?.next === "customer"
                ? t("orderDetail.confirm.customerDeliveryDesc")
                : t("orderDetail.confirm.driverDeliveryDesc")
        }
        confirmLabel={t("common.actions.confirm")}
        confirmVariant="default"
        isLoading={
          updateLogisticsMode.isPending || confirmCustomerCollect.isPending
        }
        onConfirm={() => {
          if (!logisticsConfirm) return;
          if (logisticsConfirm.kind === "customerCollect") {
            confirmCustomerCollect.mutate(undefined, {
              onSuccess: () => setLogisticsConfirm(null),
            });
            return;
          }
          if (logisticsConfirm.kind === "pickupMode") {
            updateLogisticsMode.mutate(
              { pickupMode: logisticsConfirm.next },
              { onSuccess: () => setLogisticsConfirm(null) },
            );
            return;
          }
          updateLogisticsMode.mutate(
            { deliveryMode: logisticsConfirm.next },
            { onSuccess: () => setLogisticsConfirm(null) },
          );
        }}
      />

      {managingWashers && (
        <WasherManagerDialog
          open={Boolean(managingWashers)}
          onOpenChange={(open) => {
            if (!open) setManagingWashers(null);
          }}
          itemId={managingWashers.id}
          shortId={managingWashers.shortId}
          washers={managingWashers.washers ?? []}
          washerOptions={formData?.washers ?? []}
        />
      )}

      {managingPackagers && (
        <WasherManagerDialog
          kind="packager"
          open={Boolean(managingPackagers)}
          onOpenChange={(open) => {
            if (!open) setManagingPackagers(null);
          }}
          itemId={managingPackagers.id}
          shortId={managingPackagers.shortId}
          washers={managingPackagers.packagers ?? []}
          washerOptions={formData?.packagers ?? []}
        />
      )}

      {canEditOrder && formData?.services && (
        <OrderAdminEditDialog
          order={order}
          services={formData.services}
          open={adminEditOpen}
          onOpenChange={setAdminEditOpen}
        />
      )}

      {canEditOrder && formData?.services && (
        <OrderAddItemsDialog
          order={order}
          services={formData.services}
          open={addItemsOpen}
          onOpenChange={setAddItemsOpen}
        />
      )}

      {canConfirmCustomerDropOff && formData?.services && (
        <OrderAddItemsDialog
          order={order}
          services={formData.services}
          open={customerDropOffOpen}
          onOpenChange={setCustomerDropOffOpen}
          mode="customer-dropoff"
        />
      )}

      <Dialog
        open={cancelOpen}
        onOpenChange={(open) => {
          setCancelOpen(open);
          if (!open) {
            setCancelCategory("");
            setCancelReason("");
          }
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{t("orderDetail.cancel.title")}</DialogTitle>
            <DialogDescription>
              {t("orderDetail.cancel.hint", {
                status: orderStatus[order.status] ?? order.status,
              })}
            </DialogDescription>
          </DialogHeader>
          <DialogBody className="space-y-4">
            <div className="space-y-2">
              <Label>{t("orderDetail.cancel.categoryLabel")}</Label>
              <div className="max-h-72 space-y-2 overflow-y-auto p-1">
                {(
                  [
                    "customer_refused",
                    "price",
                    "schedule",
                    "no_contact",
                    "entry_error",
                    "logistics",
                    "quality",
                    "other",
                  ] as const
                ).map((value) => {
                  const selected = cancelCategory === value;
                  return (
                    <button
                      key={value}
                      type="button"
                      onClick={() => setCancelCategory(value)}
                      className={cn(
                        "w-full rounded-lg border px-3 py-2.5 text-left transition-colors",
                        selected
                          ? "border-primary bg-primary/5 ring-1 ring-primary"
                          : "border-border hover:bg-muted/40",
                      )}
                    >
                      <p className="text-sm font-medium">
                        {cancelReasonCategories[value] ?? value}
                      </p>
                      <p className="mt-0.5 text-xs leading-snug text-muted-foreground">
                        {t(`cancelReasonHints.${value}`)}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>
            <div className="space-y-1.5">
              <Label>{t("orderDetail.cancel.noteRequired")}</Label>
              <Textarea
                rows={3}
                placeholder={t("orderDetail.cancel.reasonPlaceholder")}
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
              />
            </div>
          </DialogBody>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCancelOpen(false)}>
              {t("common.actions.cancel")}
            </Button>
            <Button
              variant="destructive"
              onClick={() => void handleCancelOrder()}
              disabled={
                !cancelCategory ||
                !cancelReason.trim() ||
                cancelOrder.isPending
              }
            >
              {cancelOrder.isPending
                ? t("common.actions.saving")
                : t("orderDetail.cancel.confirm")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {confirmingPayment && (
        <HandoverConfirmDialog
          open={!!confirmingPayment}
          onOpenChange={(open) => {
            if (!open) setConfirmingPayment(null);
          }}
          orderNumber={order?.orderNumber ?? ""}
          fullAmount={confirmingPayment.amount}
          paymentMethod={confirmingPayment.paymentMethod}
          customerName={order?.customer?.fullName}
          isLoading={confirmHandover.isPending}
          onConfirm={(acceptedAmount) => {
            confirmHandover.mutate(
              {
                paymentId: confirmingPayment.id,
                amount: acceptedAmount,
              },
              { onSuccess: () => setConfirmingPayment(null) },
            );
          }}
        />
      )}

      <RefundDialog
        open={!!refundingPayment}
        onOpenChange={(open) => {
          if (!open) setRefundingPayment(null);
        }}
        payment={refundingPayment}
      />

      {/* ── Nuqson (dalil) — rasm + izoh ── */}
      <Dialog
        open={!!evidenceView}
        onOpenChange={(o) => {
          if (!o) setEvidenceView(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <TriangleAlert className="size-4 text-amber-600" />
              {t("orderDetail.evidenceDialog.title")}
            </DialogTitle>
            <DialogDescription>
              {evidenceView?.shortId}
              {evidenceView?.service?.name
                ? ` · ${evidenceView.service.name}`
                : ""}
            </DialogDescription>
          </DialogHeader>
          <DialogBody className="space-y-3">
            {(evidenceView?.defectPhotos?.length ?? 0) === 0 && (
              <p className="rounded-lg border border-dashed px-3 py-6 text-center text-sm text-muted-foreground">
                {t("orderDetail.evidenceDialog.noPhoto")}
              </p>
            )}
            <DefectView
              photos={evidenceView?.defectPhotos}
              note={evidenceView?.defectNote}
              variant="inline"
            />
            {!evidenceView?.defectNote && (
              <p className="text-sm text-muted-foreground">
                {t("orderDetail.evidenceDialog.noNote")}
              </p>
            )}
          </DialogBody>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEvidenceView(null)}>
              {t("common.actions.close")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
