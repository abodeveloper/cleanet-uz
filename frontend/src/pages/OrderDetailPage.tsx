import { Fragment, useEffect, useMemo, useState } from "react";
import { TimeWindowField } from "@/components/orders/TimeWindowField";
import {
  describeTimeWindow,
  orderTimeWindow,
  timeWindowDraftError,
  timeWindowDraftOf,
  type TimeWindowDraft,
} from "@/modules/orders/utils/time-window";
import { expectedItemsText } from "@/modules/orders/utils/expected-items";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import type { LucideIcon,
} from "lucide-react";
import { RecordComplaintDialog } from "@/components/quality/RecordComplaintDialog";
import { complaintPickItems } from "@/modules/quality-complaints";
import {
  AlertCircle,
  Star,
  Ban,
  Bot,
  PhoneMissed,
  Banknote,
  Calendar,
  CalendarCheck,
  CalendarClock,
  Camera,
  Check,
  CheckCircle2,
  CircleDot,
  ClipboardList,
  Coins,
  CreditCard,
  Droplets,
  Hash,
  Headset,
  History,
  Home,
  Layers,
  MapPin,
  MapPinned,
  MessageSquare,
  MoreHorizontal,
  Package,
  PackageSearch,
  PackageX,
  PauseCircle,
  Pencil,
  Eye,
  Phone,
  Plus,
  Ruler,
  ShoppingBag,
  Split,
  StickyNote,
  Store,
  Tag,
  Timer,
  PackageCheck,
  Trash2,
  TriangleAlert,
  Truck,
  User,
  UserPlus,
  UserRound,
  Wallet,
  Warehouse,
  Wrench,
  Zap,
  MessageSquareWarning,
  Sparkles,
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
  useUpdateLogisticsMode,
  useOrderFormData,
  useDeleteOrderItem,
  useItemRemoval,
  useOrderPromo,
  useUpdateIntakeLocation,
  type CompletePaymentFormData,
  type OrderItem,
  type OrderPayment,
  resolveOrderPaymentDisplay,
  resolveOrderActions,
  resolveOrderItemActions,
  resolveRetrievalDate,
  isOrderInWarehouse,
  isTerminalItemStatus,
  liveItems,
  formatShortId,
  physicalLocationIcon,
  placeWithArea,
} from "@/modules/orders";
import { FormDialog } from "@/components/forms";
import {
  BackButton,
  TitleRow,
  LoadingState,
  TableIndexHead,
  TableIndexCell,
  ConfirmDialog,
  InfoCallout,
  RatingStars,
} from "@/components/common";
import { HandoverConfirmDialog } from "@/components/payments/HandoverConfirmDialog";
import {
  ItemRemovalDialog,
  type ItemRemovalMode,
} from "@/components/orders/ItemRemovalDialog";
import { RefundDialog } from "@/components/payments/RefundDialog";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { StatusBadge } from "@/components/ui/badge";
import { OrderStatusBadge } from "@/components/orders/OrderStatusBadge";
import { OrderVisitLine } from "@/components/vehicles/OrderVisitLine";
import { OrderContractCard } from "@/components/orders/OrderContractCard";
import { StatusGlossaryDialog } from "@/components/orders/StatusGlossaryDialog";
import { ItemPhysicalLocationList } from "@/components/orders/PhysicalLocationList";
import { OrderPhysicalStateLine } from "@/components/orders/OrderPhysicalStateLine";
import { LogisticsModeSegment } from "@/components/orders/LogisticsModeSegment";
import {
  TerminalItemBadge,
  TerminalItemLineTotal,
  TerminalItemNote,
} from "@/components/orders/TerminalItemNote";
import { TeamShareList } from "@/components/orders/TeamShareList";
import { resolveIntakeIntent } from "@/components/orders/intake-intent";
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
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeadLabel,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  formatMoney,
  cn,
  formatMeasureValue,
  formatSqMeterLabel,
} from "@/lib/utils";
import { formatPhoneOrDash } from "@/lib/phone";
import { useAuthStore } from "@/stores/auth-store";
import { useSidebarStore } from "@/stores/sidebar-store";
import {
  useCompanyFieldRules,
  useCompanyPermissions,
  useCompanyAllowedActions,
} from "@/modules/companies";
import {
  COMPANY_FIELDS,
  isFieldRequired,
  isFieldVisible,
} from "@/lib/field-rules";
import {
  canAccessIntake,
  canAccessVehicles,
  canCloseOrder,
  canEditOrderDetails,
  managerMay,
  canDoAction,
  canReceiveCash,
} from "@/lib/role-access";
import { useTranslation, useFormatDate } from "@/i18n";
import { useLabels } from "@/i18n/useLabels";
import {
  isOnSiteFulfillment,
  resolveOrderStatusLabels,
} from "@/lib/order-status-labels";
import {
  FOUND_WARNING_KEYS,
  foundConfirmWarnings,
  foundDescriptionKey,
} from "@/modules/losses";
import { warnOverpaid } from "@/components/orders/warn-overpaid";
import {
  addonGroups,
  catalogForFulfillment,
  catalogUnitPrice,
  describeAddons,
  shownAddons,
} from "@/modules/services";
import { RewashBadge } from "./tasks/TaskCards";
import {
  useConfirmHandover,
  useResolveDigitalHandover,
} from "@/modules/payments";
import { mediaUrl } from "@/lib/media-url";
import { OrderPricingCard } from "@/components/orders/OrderPricingCard";
import { OrderActivityTimeline } from "@/components/orders/OrderActivityTimeline";
import { OrderStageTimeline } from "@/components/orders/OrderStageTimeline";
import { DefectView } from "@/components/orders/DefectView";
import { PendingPaymentBannerLines } from "@/components/orders/PendingPaymentBreakdown";
import { ItemPriceDisplay } from "@/components/orders/ItemPriceDisplay";
import { OrderItemEditDialog } from "@/components/orders/OrderItemEditDialog";
import { OrderItemDefectDialog } from "@/components/orders/OrderItemDefectDialog";
import { OrderItemRackDialog } from "@/components/orders/OrderItemRackDialog";
import {
  OrderAdminEditDialog,
  type OrderAdminEditSection,
} from "@/components/orders/OrderAdminEditDialog";
import { OrderUrgentDialog } from "@/components/orders/OrderUrgentDialog";
import { DeadlineBadge } from "@/components/orders/DeadlineBadge";
import { OrderAddItemsDialog } from "@/components/orders/OrderAddItemsDialog";
import { WasherManagerDialog } from "@/components/orders/WasherManagerDialog";
import { PaymentCollectFields, defaultCollectTenderLines } from "@/components/orders/PaymentCollectFields";
import { Input } from "@/components/ui/input";
import { useCompanyBranding, useWaiverSettings } from "@/modules/companies";
import { CustomerLocationLinks } from "@/components/customers/CustomerLocationLinks";
import { computeItemLineTotal, isPricePending, itemAddonShift, itemPaidWorks } from "@/lib/order-pricing";
import {
  ON_SITE_ORDER_STATUS_FLOW,
  workshopStatusFlow,
  resolveOnSiteStepperStatus,
} from "@/lib/order-status-flow";
import { addressText } from "@/modules/customers/address-details";
import { useManagerAccess } from '@/lib/use-manager-access';

// ─── Sub-components ──────────────────────────────────────────────────────────

/**
 * Buyurtma tafsilotidagi belgilar: ⚡ Tezkor.
 * Shoshilinch — title qatorida emas, pastdagi sabab kartasida (uzun matn).
 */
function OrderFlagBadges({
  orderType,
  status,
}: {
  orderType?: string;
  status?: string | null;
}) {
  const { t } = useTranslation();
  const isExpress = orderType === "express";
  if (!isExpress) return null;
  const isCancelled = status === "cancelled";
  const pill =
    "inline-flex max-w-full items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold";

  return (
    <span
      className={cn(
        pill,
        isCancelled
          ? "border border-border bg-muted/40 text-muted-foreground"
          : "border border-amber-200/90 bg-amber-100 text-amber-800 dark:border-amber-400/25 dark:bg-amber-400/15 dark:text-amber-200",
      )}
    >
      <Zap
        className={cn(
          "size-3 shrink-0",
          isCancelled && "text-muted-foreground",
        )}
      />
      <span className="truncate">{t("orderType.express")}</span>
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
  fulfillmentMode,
  pickupMode,
  deliveryMode,
}: {
  status: string;
  intakeReason?: string | null;
  intakeDisposition?: string | null;
  labels: Record<string, string>;
  fulfillmentMode?: string | null;
  pickupMode?: string | null;
  deliveryMode?: string | null;
}) {
  const { t } = useTranslation();
  const onSite = isOnSiteFulfillment(fulfillmentMode);
  const effectiveStatus = onSite
    ? resolveOnSiteStepperStatus(status)
    : resolveHoldStep(status, intakeReason, intakeDisposition);
  const flow: readonly string[] = onSite
    ? ON_SITE_ORDER_STATUS_FLOW
    : workshopStatusFlow({ pickupMode, deliveryMode, current: effectiveStatus });
  const idx = flow.indexOf(effectiveStatus);
  // O'zi olib ketadigan mijozga hech kim «yetkazmaydi».
  const labelOf = (step: string) =>
    !onSite && deliveryMode === "customer" && step === "ready_for_delivery"
      ? t("orderDetail.stepper.readyCollect")
      : !onSite && deliveryMode === "customer" && step === "completed"
        ? t("orderDetail.stepper.collected")
        : labels[step];
  // Hold holat — jarayon "eshikda" to'xtagan: faol qadam sariq/pauza + banner.
  const isHold = !onSite && HOLD_STATUSES.includes(status);
  // Sexga qabul (pending_intake) uchun banner sababga qarab aniq matn beradi.
  const intakeIntent =
    status === "pending_intake"
      ? resolveIntakeIntent(intakeReason, intakeDisposition)
      : null;
  const holdDescription =
    status === "pending_intake"
      ? t(`statusGlossary.intake.${intakeIntent ?? "pickup"}`)
      : t(`statusGlossary.order.${status}`);

  const steps = flow.map((step, i) => {
    // Oxirgi «Yetkazildi» tugaganda ham ptichka: `i < idx` u yerda false
    // qolardi, shuning uchun 10-qadam raqam bilan «faol» ko‘rinardi.
    const terminalDone = effectiveStatus === "completed" && i === idx;
    const done = i < idx || terminalDone;
    const active = i === idx && !done;
    const holdActive = active && isHold;
    return {
      step,
      i,
      done,
      active,
      holdActive,
      isLast: i === flow.length - 1,
    };
  });

  const renderNode = (
    done: boolean,
    holdActive: boolean,
    active: boolean,
    i: number,
  ) => (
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
  );

  const labelClass = (done: boolean, holdActive: boolean, active: boolean) =>
    cn(
      holdActive
        ? "font-semibold text-amber-700 dark:text-amber-400"
        : active
          ? "font-semibold text-primary"
          : done
            ? "text-foreground"
            : "text-muted-foreground/60",
    );

  return (
    <div>
      {isHold && (
        <div className="mb-5 flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm dark:border-amber-800/50 dark:bg-amber-400/12">
          <PauseCircle className="mt-0.5 size-4 shrink-0 text-amber-600 dark:text-amber-400" />
          <div className="space-y-1">
            {status === "pending_intake" ? (
              <>
                <p className="font-semibold text-amber-800 dark:text-amber-300">
                  {t("orders.attention.intakeTitle")}
                  {intakeIntent
                    ? `: ${t(`tasks.intake.intent.${intakeIntent}`)}`
                    : ""}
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

      {/* Mobil: vertikal — sexda 10 qadam, joyida 4 qadam */}
      <div className="space-y-0 sm:hidden">
        {steps.map(({ step, i, done, active, holdActive, isLast }) => (
          <div key={step} className="flex gap-3">
            <div className="flex w-8 shrink-0 flex-col items-center">
              {renderNode(done, holdActive, active, i)}
              {!isLast ? (
                <div
                  className={cn(
                    "my-1 w-0.5 flex-1 min-h-5",
                    done ? "bg-primary" : "bg-border",
                  )}
                />
              ) : null}
            </div>
            <div className={cn("min-w-0 flex-1 pt-0.5", !isLast && "pb-4")}>
              <p
                className={cn(
                  "text-sm leading-snug",
                  labelClass(done, holdActive, active),
                )}
              >
                {labelOf(step) ?? step}
              </p>
            </div>
          </div>
        ))}
      </div>

      {/* Desktop: gorizontal stepper */}
      <div className="hidden items-start pb-8 sm:flex">
        {steps.map(({ step, i, done, active, holdActive, isLast }) => (
          <Fragment key={step}>
            <div
              className="relative flex shrink-0 justify-center"
              style={{ width: 40 }}
            >
              {renderNode(done, holdActive, active, i)}
              <span
                className={cn(
                  "absolute left-1/2 top-10 w-[88px] -translate-x-1/2 text-center text-[10px] leading-tight",
                  labelClass(done, holdActive, active),
                )}
              >
                {labelOf(step) ?? step}
              </span>
            </div>
            {!isLast && (
              <div
                className={cn(
                  "mt-4 h-0.5 flex-1",
                  done ? "bg-primary" : "bg-border",
                )}
              />
            )}
          </Fragment>
        ))}
      </div>
    </div>
  );
}

const INFO_TONE = {
  brand: "bg-primary/10 text-primary",
  sky: "bg-sky-500/10 text-sky-700 dark:text-sky-400",
  amber: "bg-amber-500/10 text-amber-700 dark:text-amber-400",
  violet: "bg-violet-500/10 text-violet-700 dark:text-violet-400",
  teal: "bg-teal-500/10 text-teal-700 dark:text-teal-400",
  rose: "bg-rose-500/10 text-rose-700 dark:text-rose-400",
  indigo: "bg-indigo-500/10 text-indigo-700 dark:text-indigo-400",
  slate: "bg-muted text-muted-foreground",
} as const;

function InfoRow({
  icon: Icon,
  tone = "slate",
  label,
  value,
  hint,
  action,
  className,
}: {
  icon: LucideIcon;
  tone?: keyof typeof INFO_TONE;
  label: string;
  value: React.ReactNode;
  /** Qiymat ostidagi so'nik iz (masalan eskirgan taxminiy sana). */
  hint?: string;
  action?: React.ReactNode;
  className?: string;
}) {
  const isEmpty =
    value === null || value === undefined || value === "" || value === "—";
  if (isEmpty && !action) return null;
  return (
    <div className={cn("flex items-start gap-3", className)}>
      <span
        className={cn(
          "mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-xl",
          INFO_TONE[tone],
        )}
      >
        <Icon className="size-4" aria-hidden />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-xs text-muted-foreground">{label}</p>
        <div className="mt-0.5 flex flex-col gap-2 text-sm sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
          <div className="min-w-0">
            {isEmpty ? <span className="text-muted-foreground">—</span> : value}
          </div>
          {action ? (
            <div className="shrink-0 self-start sm:self-center">{action}</div>
          ) : null}
        </div>
        {hint ? (
          <p className="mt-1 text-xs leading-snug text-muted-foreground">
            {hint}
          </p>
        ) : null}
      </div>
    </div>
  );
}

/**
 * Keyingi qadam CTA.
 * — <lg: oqim ichida (pastki tab bar bilan to‘qnashmaydi)
 * — lg+: viewport pastida sticky (sidebar offset bilan)
 */
function OrderNextStepBar({
  icon: Icon,
  title,
  hint,
  action,
  sidebarCollapsed,
}: {
  icon: LucideIcon;
  title: string;
  hint: string;
  action: React.ReactNode;
  sidebarCollapsed: boolean;
}) {
  return (
    <div
      className={cn(
        "flex flex-col gap-3 border border-primary/20 bg-primary/5 p-3 sm:flex-row sm:items-center sm:gap-4 sm:p-4",
        "rounded-xl",
        // Desktop: pastki sticky panel
        "lg:fixed lg:right-(--ai-dock,0px) lg:bottom-0 lg:z-40 lg:rounded-none lg:border-x-0 lg:border-b-0 lg:border-t lg:bg-card/95 lg:p-3 lg:shadow-[0_-4px_24px_rgba(0,0,0,0.06)] lg:backdrop-blur-md",
        sidebarCollapsed ? "lg:left-[72px]" : "lg:left-[280px]",
      )}
    >
      <div className="mx-auto flex w-full max-w-5xl flex-col gap-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4 lg:px-2">
        <div className="flex min-w-0 flex-1 items-center gap-3">
          <div className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary sm:size-10">
            <Icon className="size-4 sm:size-5" aria-hidden />
          </div>
          <div className="min-w-0">
            <p className="font-semibold leading-tight">{title}</p>
            <p className="hidden text-sm text-muted-foreground sm:block">
              {hint}
            </p>
          </div>
        </div>
        <div className="w-full shrink-0 sm:w-auto sm:self-center [&_button]:w-full sm:[&_button]:w-auto">
          {action}
        </div>
      </div>
    </div>
  );
}

const FIELD_SELECT_CLASS =
  "flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm";

function SectionEditButton({
  label,
  onClick,
}: {
  label: string;
  onClick: () => void;
}) {
  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      className="h-7 shrink-0 gap-1.5 px-2.5 text-xs"
      onClick={onClick}
    >
      <Pencil className="size-3.5" />
      {label}
    </Button>
  );
}

// ─── Page ─────────────────────────────────────────────────────────────────────

/**
 * Buyurtmaning sexdagi joyi. Bo‘limlarga bo‘lingan qabulda joy buyumda
 * turadi (gilam — 12, parda — N-3): hammasi vergul bilan ko‘rsatiladi.
 */
function orderIntakePlaces(order: {
  intakeLocation?: string | null;
  items?: { intakeLocation?: string | null; intakeAreaName?: string | null }[];
}): string | null {
  const items = order.items ?? [];
  if (!items.some((item) => item.intakeLocation)) {
    return order.intakeLocation ?? null;
  }
  const places = new Set<string>();
  for (const item of items) {
    const place = placeWithArea(
      item.intakeLocation ?? order.intakeLocation,
      item.intakeAreaName,
    );
    if (place) places.add(place);
  }
  return [...places].join(", ") || null;
}

/** Bo‘linib yetkaziladigan holatlar (server `splitOrder` bilan bir xil). */
const DELIVERABLE_ITEM_STATUSES = ["packaged", "in_storage", "ready_for_delivery"];
/** Hali sexda ishlanayotgan buyum. */
const WORKSHOP_ITEM_STATUSES = [
  "pending_intake",
  "queued",
  "washing",
  "washed",
  "packaging",
];

export function OrderDetailPage() {
  const { t } = useTranslation();
  const { formatDateTime } = useFormatDate();
  const { orderStatus, orderStatusOnSite, cancelReasonCategories } =
    useLabels();
  const user = useAuthStore((s) => s.user);
  const sidebarCollapsed = useSidebarStore((s) => s.collapsed);
  const showCloseOrder = canCloseOrder(user?.role);
  // Operatsion buyurtma amallari (haydovchi tayinlash, split) — admin/operator.
  // Hisobchi bularni bajarmaydi (backend ham ruxsat bermaydi).
  // Menejerda — «Menejer huquqlari» sozlamasidan.
  const managerAccess = useManagerAccess();
  const [complaintOpen, setComplaintOpen] = useState(false);
  const canManageOrderFlow =
    user?.role === "company_admin" ||
    user?.role === "operator" ||
    (user?.role === "manager" && managerAccess.orders);
  const isAdmin = user?.role === "company_admin";
  // Shartnoma rasmi (imzo) — server bilan bir qoida: ofis va o'sha haydovchi.
  // Ko'rish: menejer nazorat qiladi, shuning uchun sozlamaga bog'liq emas.
  const canSeeContract =
    isAdmin ||
    user?.role === "operator" ||
    user?.role === "manager" ||
    user?.role === "driver";
  // Sexdagi joyni kim yozadi — o'sha tuzatadi (qabul huquqi bilan bir manba).
  const fieldRules = useCompanyFieldRules();
  const permissions = useCompanyPermissions();
  const allowedActions = useCompanyAllowedActions();
  const canEditIntakeLocation =
    isFieldVisible(COMPANY_FIELDS.INTAKE_LOCATION, fieldRules) &&
    canAccessIntake(user?.role, permissions, allowedActions);
  const canSeeIntakeAttention = canAccessIntake(
    user?.role,
    permissions,
    allowedActions,
  );
  const [locationOpen, setLocationOpen] = useState(false);
  const [locationDraft, setLocationDraft] = useState("");
  const updateIntakeLocation = useUpdateIntakeLocation();
  // Kassa (naqd topshirish) tasdiqlash — admin/hisobchi.
  // Pulni qabul qilish va qaytarish — faqat kassir (kassa-model.md, 0-qoida).
  const showConfirmHandover = canReceiveCash(user?.role);
  const { id } = useParams<{ id: string }>();
  const { data: order, isLoading } = useOrder(id);
  const { data: formData } = useOrderFormData();
  const catalogServices = useMemo(
    () =>
      catalogForFulfillment(
        formData?.services ?? [],
        order?.fulfillmentMode === "on_site" ? "on_site" : "workshop",
        order?.orderType === "express" ? "express" : "standard",
      ),
    [formData?.services, order?.fulfillmentMode, order?.orderType],
  );
  const agreedWorks = shownAddons(order?.serviceAddons, order?.items);
  const completePayment = useCompletePayment(id ?? "");
  const splitOrder = useSplitOrder(id ?? "");
  const cancelOrder = useCancelOrder(id ?? "");
  const assignDeliveryDriver = useAssignDeliveryDriver(id ?? "");
  const assignPickupDriver = useAssignPickupDriver(id ?? "");
  const assignOnSiteWasher = useAssignOnSiteWasher(id ?? "");
  const updateLogisticsMode = useUpdateLogisticsMode(id ?? "");
  const deleteOrderItem = useDeleteOrderItem(id ?? "");
  const itemRemoval = useItemRemoval(id ?? "");
  const orderPromo = useOrderPromo(id ?? "");
  // Buyurtmadan chiqarilgan buyum oxirgi TIRIK buyum bo'lsa, server uni rad
  // etadi (buyurtmaning o'zini bekor qilish kerak) — menyuda ham ko'rsatmaymiz.
  const liveItemCount = liveItems(order?.items ?? []).length;
  const foundOrder = {
    orderStatus: order?.status,
    // Qo'lda bekor qilishda sabab turi majburiy — avtomatik bekorda u bo'sh.
    orderCancelledByStaff: Boolean(order?.cancelReasonCategory),
  };
  const confirmHandover = useConfirmHandover();
  const resolveDigital = useResolveDigitalHandover();

  const [selectedReady, setSelectedReady] = useState<string[]>([]);
  const [paymentOpen, setPaymentOpen] = useState(false);
  const [splitOpen, setSplitOpen] = useState(false);
  // «Sex → Umumiy» dagi «Tayyorini yetkazish» shu oynani darrov ochadi.
  const [params, setParams] = useSearchParams();
  const splitAsked = params.get("split") === "1";
  const closeSplit = () => {
    setSplitOpen(false);
    if (splitAsked) setParams({}, { replace: true });
  };
  const [deliveryOpen, setDeliveryOpen] = useState(false);
  const [pickupOpen, setPickupOpen] = useState(false);
  const [onSiteWasherOpen, setOnSiteWasherOpen] = useState(false);
  const [pickupDriverId, setPickupDriverId] = useState("");
  const [pickupModeDraft, setPickupModeDraft] = useState<"driver" | "customer">(
    "driver",
  );
  const [onSiteWasherId, setOnSiteWasherId] = useState("");
  const [deliveryDriverId, setDeliveryDriverId] = useState("");
  const [deliveryModeDraft, setDeliveryModeDraft] = useState<
    "driver" | "customer"
  >("driver");
  const [deliveryWindow, setDeliveryWindow] = useState<TimeWindowDraft | null>(
    null,
  );
  const [deliveryNotes, setDeliveryNotes] = useState("");
  const [editingItem, setEditingItem] = useState<OrderItem | null>(null);
  const [editingDefect, setEditingDefect] = useState<OrderItem | null>(null);
  const [editingRack, setEditingRack] = useState<OrderItem | null>(null);
  const [deletingItem, setDeletingItem] = useState<OrderItem | null>(null);
  // Buyumni buyurtmadan chiqarish: bekor qilish yoki yo'qolgan deb belgilash.
  const [removingItem, setRemovingItem] = useState<{
    item: OrderItem;
    mode: ItemRemovalMode;
  } | null>(null);
  /** Yo'qolgan buyumni oqimga qaytarish — tasdiqsiz tugma xato bosilsa zararli. */
  const [findingItem, setFindingItem] = useState<OrderItem | null>(null);
  const [managingWashers, setManagingWashers] = useState<OrderItem | null>(
    null,
  );
  const [managingPackagers, setManagingPackagers] = useState<OrderItem | null>(
    null,
  );
  const [adminEditSection, setAdminEditSection] =
    useState<OrderAdminEditSection | null>(null);
  /** Shoshilinch dialogi: 'mark' — olish, 'clear' — chiqarish. */
  const [urgentDialog, setUrgentDialog] = useState<"mark" | "clear" | null>(
    null,
  );
  const [addItemsOpen, setAddItemsOpen] = useState(false);
  const [customerDropOffOpen, setCustomerDropOffOpen] = useState(false);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [cancelCategory, setCancelCategory] = useState("");
  const [cancelReason, setCancelReason] = useState("");
  const [confirmingPayment, setConfirmingPayment] =
    useState<OrderPayment | null>(null);
  const [refundingPayment, setRefundingPayment] = useState<OrderPayment | null>(
    null,
  );

  const waiverSettings = useWaiverSettings();
  const { data: branding } = useCompanyBranding();
  const onlineClick = Boolean(branding?.clickOnlineReady);
  const paymentSchema = useMemo(
    () => makeCompletePaymentSchema(waiverSettings.autoLimit),
    [waiverSettings.autoLimit],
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
      lines: defaultCollectTenderLines(remaining, onlineClick),
      debtDueAt: "",
      waiveAmount: "",
      waiveReason: "",
      waiveType: undefined,
    });
  }, [order, paymentForm, onlineClick]);

  const handleCompletePayment = async (data: CompletePaymentFormData) => {
    await completePayment.mutateAsync(data);
    setPaymentOpen(false);
  };

  const splitIds = () =>
    selectedReady.length || !splitAsked
      ? selectedReady
      : liveItems(order?.items ?? [])
          .filter((i) => DELIVERABLE_ITEM_STATUSES.includes(i.itemStatus))
          .map((i) => i.id);

  const handleSplit = async () => {
    const ids = splitIds();
    if (!ids.length) return;
    await splitOrder.mutateAsync(ids);
    setSelectedReady([]);
    closeSplit();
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
  const payment = resolveOrderPaymentDisplay(order);
  const { total, remaining } = payment;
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
  const pendingCashDriver = pendingCash[0]?.collectedBy?.fullName ?? "—";
  // Amal shartlari ulashilgan modulda — mobil ham AYNAN shularni o'qiydi
  // (`modules/orders/order-actions.ts`). Bu yerda qo'lda hisoblanmaydi.
  const actions = resolveOrderActions(order, {
    canEditDetails: canEditOrderDetails(user?.role, allowedActions),
    canManageFlow: canManageOrderFlow,
    canClose: showCloseOrder,
    // Shoshilinch — sozlanadigan amal, tahrir huquqidan alohida.
    canMarkUrgent: canDoAction(
      user?.role,
      "order_mark_urgent",
      permissions,
      allowedActions,
    ),
    canRemoveItem: canDoAction(
      user?.role,
      "order_item_remove",
      permissions,
      allowedActions,
    ),
    canResolveLoss: canDoAction(
      user?.role,
      "loss_resolve",
      permissions,
      allowedActions,
    ),
  });
  const canAssignDelivery = actions.assignDeliveryDriver;
  const canAssignPickup = actions.assignPickupDriver;
  const canConfirmCustomerDropOff =
    actions.customerDropOff &&
    managerMay(user?.role, "intake_confirm", allowedActions);
  const canChangePickupMode = actions.changePickupMode;
  const canChangeDeliveryMode = actions.changeDeliveryMode;
  const isOnSite = (order.fulfillmentMode ?? "workshop") === "on_site";
  const statusLabels = resolveOrderStatusLabels(
    order.fulfillmentMode,
    orderStatus,
    orderStatusOnSite,
  );
  const canAssignOnSiteWasher = actions.assignOnSiteWasher;
  const canEditOrder = actions.editOrder;
  // Olib kelish vaqti faqat haydovchi hali OLMAGAN paytda kelishiladi.
  const canEditPickupWindow =
    canEditOrder &&
    !isOnSite &&
    (order.pickupMode ?? "driver") === "driver" &&
    order.status === "pending";
  // Joyida yuvishda shoshilinch YO'Q — qoida `resolveOrderActions` da.
  const canMarkUrgent = actions.markUrgent;
  const canCancelOrder = actions.cancel && managerAccess.orderCancel;
  // Mijoz o'zi qo'ng'iroq qilib norozi bo'lsa — ofis shikoyatni qayd etadi.
  const canRecordComplaint =
    (user?.role === "operator" ||
      user?.role === "company_admin" ||
      (user?.role === "manager" && managerAccess.customers)) &&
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

  const handleSaveDelivery = async () => {
    const current = (order.deliveryMode ?? "driver") as "driver" | "customer";
    const canPickDriver =
      canAssignDelivery || (actions.allPackaged && canChangeDeliveryMode);

    try {
      if (deliveryModeDraft === "customer") {
        if (current !== "customer") {
          await updateLogisticsMode.mutateAsync({ deliveryMode: "customer" });
        }
      } else {
        if (current === "customer") {
          await updateLogisticsMode.mutateAsync({ deliveryMode: "driver" });
        }
        const shouldAssign =
          canPickDriver &&
          (current === "driver" ||
            Boolean(deliveryDriverId || deliveryWindow || deliveryNotes));
        if (shouldAssign) {
          const isScheduled =
            order.status === "ready_for_delivery" ||
            !!order.deliveryScheduledAt;
          await assignDeliveryDriver.mutateAsync({
            deliveryDriverId: deliveryDriverId || undefined,
            deliveryWindow,
            deliveryNotes: deliveryNotes || undefined,
            toastIntent: isScheduled ? "update" : "schedule",
          });
        }
      }
    } catch {
      return;
    }
    setDeliveryOpen(false);
    setDeliveryDriverId("");
    setDeliveryWindow(null);
    setDeliveryNotes("");
  };

  const handleSavePickup = async () => {
    const current = (order.pickupMode ?? "driver") as "driver" | "customer";
    try {
      if (pickupModeDraft === "customer") {
        if (current !== "customer") {
          await updateLogisticsMode.mutateAsync({ pickupMode: "customer" });
        }
      } else {
        if (current === "customer") {
          await updateLogisticsMode.mutateAsync({ pickupMode: "driver" });
        }
        const assigned = order.driverId ?? "";
        if (
          pickupDriverId !== assigned ||
          (current === "customer" && pickupDriverId)
        ) {
          await assignPickupDriver.mutateAsync(pickupDriverId || undefined);
        }
      }
    } catch {
      return;
    }
    setPickupOpen(false);
    setPickupDriverId("");
  };

  const handleAssignOnSiteWasher = async () => {
    await assignOnSiteWasher.mutateAsync(onSiteWasherId || null);
    setOnSiteWasherOpen(false);
    setOnSiteWasherId("");
  };

  const openPickupDialog = () => {
    setPickupModeDraft(
      (order.pickupMode ?? "driver") === "customer" ? "customer" : "driver",
    );
    setPickupDriverId(order.driverId ?? "");
    setPickupOpen(true);
  };

  const openOnSiteWasherDialog = () => {
    setOnSiteWasherId(order.onSiteWasherId ?? "");
    setOnSiteWasherOpen(true);
  };

  const openDeliveryDialog = () => {
    setDeliveryModeDraft(
      (order.deliveryMode ?? "driver") === "customer" ? "customer" : "driver",
    );
    setDeliveryDriverId(order.deliveryDriverId ?? "");
    setDeliveryWindow(timeWindowDraftOf(orderTimeWindow(order, "delivery")));
    setDeliveryNotes(order.deliveryNotes ?? "");
    setDeliveryOpen(true);
  };

  const headerIntakeIntent =
    order.status === "pending_intake"
      ? resolveIntakeIntent(order.intakeReason, order.intakeDisposition)
      : null;

  const showAddItems =
    Boolean(canEditOrder && catalogServices.length) &&
    !canConfirmCustomerDropOff;
  const showDropOff = Boolean(
    canConfirmCustomerDropOff && catalogServices.length,
  );
  const showSplit =
    canManageOrderFlow &&
    selectedReady.length > 0 &&
    selectedReady.length < order.items.length;
  /*
    QISMAN TAYYOR: bir bo‘lim tugadi (pardalar), boshqasi hali sexda
    (gilamlar). Tayyorini alohida yetkazish mumkin (egasi, 2026-12-09) —
    mavjud «buyurtmani bo‘lish» yo‘li ochiladi, yangi mexanizm emas.
  */
  const deliverableIds = liveItems(order.items)
    .filter((item) => DELIVERABLE_ITEM_STATUSES.includes(item.itemStatus))
    .map((item) => item.id);
  const stillInWorkshop = liveItems(order.items).filter((item) =>
    WORKSHOP_ITEM_STATUSES.includes(item.itemStatus),
  ).length;
  const showPartialReady =
    canManageOrderFlow &&
    order.status !== "completed" &&
    deliverableIds.length > 0 &&
    stillInWorkshop > 0;
  const showNextStep = showDropOff || Boolean(actions.closeOrder);
  /*
    Buyum ombor javonida turganda ombor bloki ko'rsatiladi. Belgi holat
    EMAS, jismoniy holat (`resolveOrderPhysicalState`): yetkazish
    rejalashtirilgani gilamni javondan olib qo'ymaydi.
  */
  const inWarehouse = isOrderInWarehouse(order);
  /*
    Olib berish sanasi BITTA: kelishilgan reja bo'lsa u, aks holda
    omborga qo'yishda kiritilgan taxmin. Eskirgan taxmin YO'QOLMAYDI —
    u reja qatorining ostida so'nik iz bo'lib qoladi.
  */
  const retrieval = resolveRetrievalDate(order);

  return (
    <div className={cn("space-y-6", showNextStep && "lg:pb-24")}>
      {/* ── Header: «← Buyurtmalar», keyin sarlavha + amallar ── */}
      <div className="space-y-6">
        <div>
          <BackButton to="/orders" label={t("nav.orders")} />
          {/* Identitet + kontekstli boshqaruv bir qatorda */}
          <div className="flex items-start gap-3 sm:justify-between">
            <div className="min-w-0 flex-1">
              <TitleRow
                icon={ShoppingBag}
                title={
                  <>
                    {t("orderDetail.titleWord")}{" "}
                    {/* `font-mono` emas: undagi keng «№» oldidagi so'zga yopishardi. */}
                    <span className="whitespace-nowrap tabular-nums text-primary">
                      №&nbsp;{order.orderNumber}
                    </span>
                  </>
                }
                badges={
                  <>
                    <OrderStatusBadge
                      status={order.status}
                      fulfillmentMode={order.fulfillmentMode}
                    />
                    {headerIntakeIntent && canSeeIntakeAttention ? (
                      <span className="inline-flex items-center rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-medium text-amber-800 dark:bg-amber-400/12 dark:text-amber-200">
                        {t("orders.attention.intakeTitle")}
                        {`: ${t(`tasks.intake.intent.${headerIntakeIntent}`)}`}
                      </span>
                    ) : null}
                    <OrderFlagBadges
                      orderType={order.orderType}
                      status={order.status}
                    />
                    <DeadlineBadge
                      deliveryScheduledAt={order.deliveryScheduledAt}
                      deliveryWindowEnd={order.deliveryWindowEnd}
                      deliveryWindowKind={order.deliveryWindowKind}
                      promisedAt={order.promisedAt}
                      originalPromisedAt={order.originalPromisedAt}
                      readyAt={order.readyAt}
                      status={order.status}
                      deliveredAt={order.deliveredAt}
                      completedAt={order.completedAt}
                      fulfillmentMode={order.fulfillmentMode}
                      pickedUpAt={order.pickedUpAt}
                    />
                  </>
                }
              />
              <div className="mt-0.5 flex flex-wrap items-center gap-2.5 text-sm">
                <span className="inline-flex items-center gap-1.5 text-muted-foreground">
                  <Calendar className="size-3.5 shrink-0" aria-hidden />
                  {formatDateTime(order.createdAt)}
                </span>
                {/* Operator formasidan ochilgan buyurtma ham murojaatga yoziladi
                    (`call`) — bu odatiy yo'l, belgi kerak emas. */}
                {order.fromOrderRequest &&
                order.fromOrderRequest.source !== "call" ? (
                  // Qayerdan kelgani — yaratilgan vaqt yonida. So'rov matni
                  // izohga yozilmaydi, shuning uchun manba shu belgida.
                  <span className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2 py-0.5 text-xs font-medium text-primary">
                    {order.fromOrderRequest.source === "missed_call" ? (
                      <PhoneMissed className="size-3.5 shrink-0" aria-hidden />
                    ) : (
                      <Bot className="size-3.5 shrink-0" aria-hidden />
                    )}
                    {order.fromOrderRequest.source === "missed_call"
                      ? t("orderRequests.call.fromRequest")
                      : order.fromOrderRequest.source === "outreach"
                        ? t("orderRequests.sourceCall.fromOutreach")
                        : t("orderRequests.fromRequest")}
                  </span>
                ) : null}
                {order.customer?.fullName ? (
                  <>
                    <span
                      className="h-4 w-px shrink-0 bg-muted-foreground/50 max-sm:hidden"
                      aria-hidden
                    />
                    <span className="inline-flex min-w-0 items-center gap-1.5">
                      <User className="size-3.5 shrink-0 text-muted-foreground" />
                      <span className="truncate font-medium text-foreground">
                        {order.customer.fullName}
                      </span>
                    </span>
                  </>
                ) : null}
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-1 sm:gap-2">
              <span className="sm:hidden">
                <StatusGlossaryDialog compact variant={isOnSite ? "on_site" : "order"} />
              </span>
              <StatusGlossaryDialog
                variant={isOnSite ? "on_site" : "order"}
                className="h-9 gap-1.5 px-2.5 max-sm:hidden"
              />
              {canMarkUrgent || canCancelOrder || canRecordComplaint ? (
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button
                      type="button"
                      variant="outline"
                      className="phone-icon h-9 justify-center gap-2"
                      aria-label={t("common.fields.actions")}
                    >
                      <MoreHorizontal className="size-4" />
                      <span>{t("common.fields.actions")}</span>
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="w-56">
                    {canMarkUrgent ? (
                      <DropdownMenuItem
                        onClick={() =>
                          setUrgentDialog(order.isUrgent ? "clear" : "mark")
                        }
                      >
                        <TriangleAlert
                          className={cn(
                            "size-4",
                            !order.isUrgent && "text-amber-600",
                          )}
                        />
                        {t(
                          order.isUrgent
                            ? "orderDetail.urgent.clearAction"
                            : "orderDetail.urgent.markAction",
                        )}
                      </DropdownMenuItem>
                    ) : null}
                    {canRecordComplaint ? (
                      <DropdownMenuItem onClick={() => setComplaintOpen(true)}>
                        <MessageSquareWarning className="size-4" />
                        {t("qualityComplaints.record.action")}
                      </DropdownMenuItem>
                    ) : null}
                    {canCancelOrder ? (
                      <>
                        {canMarkUrgent || canRecordComplaint ? <DropdownMenuSeparator /> : null}
                        <DropdownMenuItem
                          className="text-destructive focus:text-destructive"
                          onClick={() => {
                            setCancelCategory("");
                            setCancelReason("");
                            setCancelOpen(true);
                          }}
                        >
                          <Ban className="size-4" />
                          {t("orderDetail.cancel.button")}
                        </DropdownMenuItem>
                      </>
                    ) : null}
                  </DropdownMenuContent>
                </DropdownMenu>
              ) : null}
            </div>
          </div>
        </div>

        {order.isUrgent && !isOnSite && order.status !== "cancelled" ? (
          <div className="flex w-full items-start gap-2 rounded-lg border border-red-200/80 bg-red-50 px-3 py-2.5 text-sm text-red-900 dark:border-red-400/30 dark:bg-red-400/12 dark:text-red-100">
            <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
            <p className="min-w-0 flex-1 leading-snug">
              <span className="font-semibold">{t("orderUrgent.badge")}</span>
              {" — "}
              {order.urgentReason?.trim() || t("orderUrgent.noReason")}
            </p>
          </div>
        ) : null}

        {/*
          Status badge'i YONIDA — jismoniy holat. Badge keyingi qadamni
          aytadi, bu qator buyurtma qayerda turganini: reja buyurtmani
          javondan olmaydi, ya'ni «Yetkazishga tayyor» ostida omborda
          yotgan buyurtma ham bo'lishi mumkin.
        */}
        <OrderPhysicalStateLine order={order} />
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
                    {statusLabels[order.cancelledFromStatus] ??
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
                {Number(order.paidAmount) > 0.01 ? (
                  <p className="font-medium text-foreground">
                    {t("orderDetail.cancel.refundDue", {
                      amount: formatMoney(Number(order.paidAmount)),
                    })}
                  </p>
                ) : null}
              </div>
            </div>
          ) : (
            <StatusStepper
              status={order.status}
              intakeReason={order.intakeReason}
              intakeDisposition={order.intakeDisposition}
              labels={statusLabels}
              fulfillmentMode={order.fulfillmentMode}
              pickupMode={order.pickupMode}
              deliveryMode={order.deliveryMode}
            />
          )}
        </CardContent>
      </Card>

      {order.status !== "cancelled" ? (
        <OrderStageTimeline order={order} />
      ) : null}

      {showDropOff ? (
        <OrderNextStepBar
          icon={Package}
          title={t("orderDetail.task.dropoffTitle")}
          hint={t("orderDetail.task.dropoffHint")}
          sidebarCollapsed={sidebarCollapsed}
          action={
            <Button onClick={() => setCustomerDropOffOpen(true)}>
              <Package size={16} />
              {t("orderDetail.actions.customerDropoff")}
            </Button>
          }
        />
      ) : actions.closeOrder ? (
        <OrderNextStepBar
          icon={CreditCard}
          title={t("orderDetail.task.closeTitle")}
          hint={t("orderDetail.task.closeHint")}
          sidebarCollapsed={sidebarCollapsed}
          action={
            <Button onClick={() => setPaymentOpen(true)}>
              <CreditCard size={16} />
              {t("orderDetail.actions.closeOrder")}
            </Button>
          }
        />
      ) : null}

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
            <div
              className={cn(
                "rounded-xl p-2.5",
                payment.paid > 0.01
                  ? "bg-emerald-100 dark:bg-emerald-400/15"
                  : "bg-muted",
              )}
            >
              <CheckCircle2
                className={cn(
                  "size-5",
                  payment.paid > 0.01
                    ? "text-emerald-600 dark:text-emerald-400"
                    : "text-muted-foreground",
                )}
              />
            </div>
            <div>
              <p className="text-xs text-muted-foreground">
                {t("common.fields.paid")}
              </p>
              <p
                className={cn(
                  "text-xl font-bold tabular-nums",
                  payment.paid > 0.01
                    ? "text-emerald-600 dark:text-emerald-400"
                    : "",
                )}
              >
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
                payment.state === "due"
                  ? "bg-amber-100 dark:bg-amber-400/15"
                  : "bg-muted",
              )}
            >
              <AlertCircle
                className={cn(
                  "size-5",
                  payment.state === "due"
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
                  payment.state === "due"
                    ? "text-amber-600 dark:text-amber-400"
                    : "",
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
        <div className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 dark:border-amber-800/50 dark:bg-amber-400/12">
          <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-700 dark:bg-amber-400/15 dark:text-amber-300">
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
          <CardHeader className="flex-row items-center justify-between space-y-0">
            <CardTitle className="flex items-center gap-2 text-base">
              <User className="size-4 text-primary" />
              {t("orderDetail.sections.customer")}
            </CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <InfoRow
              icon={User}
              tone="brand"
              label={t("common.fields.customer")}
              value={
                <span className="font-semibold">
                  {order.customer?.fullName}
                </span>
              }
            />
            <InfoRow
              icon={Phone}
              tone="brand"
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
                tone="sky"
                label={t("common.fields.address")}
                value={
                  <div className="space-y-2">
                    {order.customer?.address && (
                      <p className="text-muted-foreground">
                        {addressText([order.customer.address])}
                      </p>
                    )}
                    {/* Only pass coords — address text shown above, no double MapPin */}
                    <CustomerLocationLinks
                      locationLat={order.customer?.locationLat}
                      locationLng={order.customer?.locationLng}
                      locationSource={order.customer?.locationSource}
                      prominent={user?.role === "driver"}
                    />
                  </div>
                }
              />
            )}
            {Number(order.customer?.debtBalance) > 0 && (
              <InfoRow
                icon={Banknote}
                tone="amber"
                label={t("customers.detail.debt")}
                value={
                  <span className="font-semibold text-amber-600 dark:text-amber-400">
                    {formatMoney(order.customer?.debtBalance ?? 0)}
                  </span>
                }
              />
            )}
            {order.customerRating ? (
              <InfoRow
                icon={Star}
                tone="amber"
                label={t("customerRating.title")}
                value={
                  <span className="flex flex-col gap-1">
                    <span className="inline-flex items-center gap-2">
                      <RatingStars rating={order.customerRating} />
                      <span className="text-xs text-muted-foreground">
                        {t("customerRating.viaBot")}
                      </span>
                    </span>
                    {order.customerRatingComment ? (
                      <span className="text-muted-foreground">
                        «{order.customerRatingComment}»
                      </span>
                    ) : null}
                  </span>
                }
              />
            ) : null}
            {(orderIntakePlaces(order) || canEditIntakeLocation) && (
              <InfoRow
                icon={MapPinned}
                tone="teal"
                label={t("tasks.intake.locationLabel")}
                value={
                  <span className="inline-flex flex-wrap items-center gap-2">
                    <span>
                      {orderIntakePlaces(order) ?? (
                        <span className="text-muted-foreground">—</span>
                      )}
                    </span>
                    {canEditIntakeLocation && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="size-6 shrink-0 text-muted-foreground"
                        onClick={() => {
                          setLocationDraft(order.intakeLocation ?? "");
                          setLocationOpen(true);
                        }}
                        aria-label={t("common.actions.edit")}
                        title={t("common.actions.edit")}
                      >
                        <Pencil className="size-3.5" />
                      </Button>
                    )}
                  </span>
                }
              />
            )}
            {(order.expectedItems?.length || (canEditOrder && !order.items?.length)) && (
              <InfoRow
                icon={Package}
                tone="brand"
                label={t("expectedItems.label")}
                value={
                  order.expectedItems?.length ? (
                    <span className="text-muted-foreground">
                      {expectedItemsText(t, order.expectedItems)}
                    </span>
                  ) : (
                    ""
                  )
                }
                action={
                  canEditOrder && !order.items?.length ? (
                    <SectionEditButton
                      label={t("expectedItems.edit")}
                      onClick={() => setAdminEditSection("expected")}
                    />
                  ) : undefined
                }
              />
            )}
            {(order.notes || canEditOrder) && (
              <InfoRow
                icon={StickyNote}
                tone="slate"
                label={t("common.fields.notes")}
                value={
                  order.notes ? (
                    <span className="text-muted-foreground">{order.notes}</span>
                  ) : (
                    ""
                  )
                }
                action={
                  canEditOrder ? (
                    <SectionEditButton
                      label={t("orderDetail.correction.notesTitle")}
                      onClick={() => setAdminEditSection("notes")}
                    />
                  ) : undefined
                }
              />
            )}
            {!isOnSite &&
              (agreedWorks.length ||
                (canEditOrder && addonGroups(catalogServices).length > 0)) && (
                <InfoRow
                  icon={Sparkles}
                  tone="indigo"
                  label={t("serviceAddons.title")}
                  value={
                    agreedWorks.length ? (
                      <span className="text-muted-foreground">
                        {describeAddons(agreedWorks, catalogServices)}
                      </span>
                    ) : (
                      ""
                    )
                  }
                  action={
                    canEditOrder ? (
                      <SectionEditButton
                        label={t("serviceAddons.title")}
                        onClick={() => setAdminEditSection("addons")}
                      />
                    ) : undefined
                  }
                />
              )}
            {(order.onSiteNote || order.driverNote || canEditOrder) && (
              <InfoRow
                icon={isOnSite ? Droplets : MessageSquare}
                tone="indigo"
                label={
                  isOnSite
                    ? t("createOrder.fields.onSiteNote")
                    : t("createOrder.fields.driverNote")
                }
                value={
                  (
                    isOnSite
                      ? order.onSiteNote || order.driverNote
                      : order.driverNote
                  ) ? (
                    <span className="text-muted-foreground">
                      {isOnSite
                        ? order.onSiteNote || order.driverNote
                        : order.driverNote}
                    </span>
                  ) : (
                    ""
                  )
                }
              />
            )}
          </CardContent>
        </Card>

        {/* Order meta */}
        <Card>
          <CardHeader className="flex-row items-center justify-between space-y-0">
            <CardTitle className="flex items-center gap-2 text-base">
              <ClipboardList className="size-4 text-primary" />
              {t("orderDetail.sections.orderInfo")}
            </CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <InfoRow
              icon={Calendar}
              tone="slate"
              label={t("common.fields.createdAt")}
              value={formatDateTime(order.createdAt)}
            />
            {order.operator && (
              <InfoRow
                icon={Headset}
                tone="violet"
                label={t("common.fields.operator")}
                value={
                  <span className="font-medium">{order.operator.fullName}</span>
                }
              />
            )}
            <InfoRow
              icon={isOnSite ? Home : Warehouse}
              tone={isOnSite ? "amber" : "teal"}
              label={t("orderDetail.fields.fulfillmentMode")}
              value={t(
                `fulfillmentMode.${order.fulfillmentMode ?? "workshop"}`,
              )}
            />
            {isOnSite ? (
              <InfoRow
                icon={Droplets}
                tone="sky"
                label={t("createOrder.fields.onSiteWasher")}
                value={
                  order.onSiteWasher?.fullName ? (
                    <span className="font-medium">
                      {order.onSiteWasher.fullName}
                    </span>
                  ) : (
                    <span className="text-muted-foreground">
                      {t("tasks.onSite.unassigned")}
                    </span>
                  )
                }
                action={
                  canAssignOnSiteWasher ? (
                    <SectionEditButton
                      label={
                        order.onSiteWasher
                          ? t("orderDetail.rowActions.change")
                          : t("orderDetail.rowActions.assign")
                      }
                      onClick={openOnSiteWasherDialog}
                    />
                  ) : undefined
                }
              />
            ) : canAssignPickup ||
              canChangePickupMode ||
              order.driver ||
              (order.pickupMode ?? "driver") === "customer" ||
              order.status === "pending" ? (
              <InfoRow
                icon={
                  (order.pickupMode ?? "driver") === "customer"
                    ? Store
                    : UserRound
                }
                tone="sky"
                label={t("orderDetail.fields.pickupMode")}
                value={
                  order.driver?.fullName ? (
                    <span className="font-medium">{order.driver.fullName}</span>
                  ) : (order.pickupMode ?? "driver") === "customer" ? (
                    t("createOrder.logisticsMode.customerPickup")
                  ) : (
                    <span className="text-muted-foreground">
                      {t("tasks.onSite.unassigned")}
                    </span>
                  )
                }
                action={
                  canAssignPickup || canChangePickupMode ? (
                    <SectionEditButton
                      label={
                        !order.driver &&
                        (order.pickupMode ?? "driver") !== "customer" &&
                        canAssignPickup
                          ? t("orderDetail.rowActions.assign")
                          : t("orderDetail.rowActions.change")
                      }
                      onClick={openPickupDialog}
                    />
                  ) : undefined
                }
              />
            ) : null}
            {/* Haydovchi mijozga yetib keldimi — joydan (dalil, `order_visits`). */}
            {!isOnSite && order.driver ? (
              <OrderVisitLine
                orderId={order.id}
                leg="pickup"
                enabled={canAccessVehicles(user?.role)}
              />
            ) : null}
            {/* Olib ketishda imzolangan shartnoma — rasm yoki «imzolamadi» sababi. */}
            {!isOnSite && canSeeContract ? (
              <OrderContractCard orderId={order.id} mode="detail" />
            ) : null}
            {/* Tashrif belgilanmagan bo'lsa ham qator turadi: joyida
                yuvishda muddatni qo'yishning YAGONA yo'li shu maydon. */}
            {(isOnSite
              ? order.onSiteScheduledAt ||
                order.pickupScheduledAt ||
                canEditOrder
              : order.pickupScheduledAt || canEditPickupWindow) && (
              <InfoRow
                icon={CalendarClock}
                tone="sky"
                label={
                  isOnSite
                    ? t("tasks.fields.visitAt")
                    : t("tasks.fields.pickupAt")
                }
                value={
                  isOnSite
                    ? (() => {
                        const at =
                          order.onSiteScheduledAt || order.pickupScheduledAt;
                        return at ? formatDateTime(at) : "";
                      })()
                    : // Oraliq so'z bilan («Ertaga, kun davomida»).
                      (describeTimeWindow(t, orderTimeWindow(order, "pickup")) ??
                      t("timeWindow.notAgreed"))
                }
                action={
                  isOnSite && canEditOrder ? (
                    <SectionEditButton
                      label={t("orderDetail.rowActions.change")}
                      onClick={() => setAdminEditSection("schedule")}
                    />
                  ) : canEditPickupWindow ? (
                    <SectionEditButton
                      label={t("orderDetail.rowActions.change")}
                      onClick={() => setAdminEditSection("pickup")}
                    />
                  ) : undefined
                }
              />
            )}
            {!isOnSite &&
            (order.deliveryDriver ||
              (order.deliveryMode ?? "driver") === "customer" ||
              canAssignDelivery ||
              canChangeDeliveryMode) ? (
              <InfoRow
                icon={
                  (order.deliveryMode ?? "driver") === "customer"
                    ? ShoppingBag
                    : Truck
                }
                tone="indigo"
                label={t("orderDetail.fields.deliveryMode")}
                value={
                  order.deliveryDriver?.fullName ? (
                    <span className="font-medium">
                      {order.deliveryDriver.fullName}
                    </span>
                  ) : (order.deliveryMode ?? "driver") === "customer" ? (
                    t("createOrder.logisticsMode.customerDelivery")
                  ) : (
                    <span className="text-muted-foreground">
                      {t("tasks.onSite.unassigned")}
                    </span>
                  )
                }
                action={
                  canAssignDelivery || canChangeDeliveryMode ? (
                    <SectionEditButton
                      label={
                        !order.deliveryDriver &&
                        (order.deliveryMode ?? "driver") !== "customer" &&
                        canAssignDelivery
                          ? t("orderDetail.rowActions.assign")
                          : t("orderDetail.rowActions.change")
                      }
                      onClick={openDeliveryDialog}
                    />
                  ) : undefined
                }
              />
            ) : null}
            {!isOnSite && order.deliveryDriver ? (
              <OrderVisitLine
                orderId={order.id}
                leg="delivery"
                enabled={canAccessVehicles(user?.role)}
              />
            ) : null}
            {/* Chaqmoq ikonkasi FAQAT tezkorda: standartda ham chiqsa,
                qatorni o'qimasdan «tezkor» deb tushuniladi.
                Joyida yuvishda esa qator UMUMAN chiqmaydi — u yerda
                standart/tezkor degan tushuncha yo'q (muddat = tashrif). */}
            {!isOnSite && (canEditOrder || order.orderType === "express") && (
              <InfoRow
                icon={order.orderType === "express" ? Zap : Tag}
                tone={order.orderType === "express" ? "amber" : "slate"}
                label={t("createOrder.fields.orderType")}
                value={t(`orderType.${order.orderType}`)}
                action={
                  canEditOrder ? (
                    <SectionEditButton
                      label={t("orderDetail.correction.scheduleTitle")}
                      onClick={() => setAdminEditSection("schedule")}
                    />
                  ) : undefined
                }
              />
            )}
            {order.isUrgent && !isOnSite && (
              <InfoRow
                icon={TriangleAlert}
                tone="rose"
                label={t("orderUrgent.badge")}
                value={order.urgentReason?.trim() || t("orderUrgent.noReason")}
              />
            )}
            {/* Joyida yuvishda muddat — tashrif vaqtining o'zi, u pastda
                alohida qator bo'lib turibdi. Ikkinchi marta «Va'da muddati»
                deb chiqarsak bir xil sana ikki nom bilan ko'rinardi. */}
            {!isOnSite && (order.promisedAt || canEditOrder) && (
              <InfoRow
                icon={Timer}
                tone="rose"
                label={t("orderDeadline.promisedAt")}
                value={order.promisedAt ? formatDateTime(order.promisedAt) : ""}
              />
            )}
            {/* Muddat keyinga ko'chirilgan: «vaqtida» birinchisi bilan o'lchanadi. */}
            {!isOnSite && order.originalPromisedAt ? (
              <InfoRow
                icon={Timer}
                tone="slate"
                label={t("orderDeadline.originalPromisedAt")}
                value={formatDateTime(order.originalPromisedAt)}
              />
            ) : null}
            {/* Tayyor bo'lgan payt — muddat shu bilan o'lchanadi. */}
            {!isOnSite && order.readyAt ? (
              <InfoRow
                icon={PackageCheck}
                tone="teal"
                label={t("orderDeadline.readyAt")}
                value={formatDateTime(order.readyAt)}
              />
            ) : null}
            {/*
              OMBOR BLOKI — buyum javonda turganda. Ilgari bu ma'lumot
              tafsilotda UMUMAN yo'q edi: buyum qatorlaridagi qadoqlash
              javoni ataylab so'ndirilar (u eskirgan), ombor joyi esa
              hech qayerda chizilmasdi va «joy ko'rsatilmagan» degan
              holat chiqardi. Joy bo'sh bo'lishi ham mumkin — maydon
              korxona sozlamasida o'chirilgan bo'lsa.
            */}
            {inWarehouse ? (
              <InfoRow
                icon={physicalLocationIcon("warehouse_location")}
                tone="amber"
                label={t(
                  "orderDetail.physicalLocationLabels.warehouse_location",
                )}
                value={
                  order.warehouseLocation?.trim() || (
                    <span className="text-muted-foreground">
                      {t("orderDetail.physicalState.noLocation")}
                    </span>
                  )
                }
              />
            ) : null}
            {inWarehouse && order.storageReason ? (
              <InfoRow
                icon={StickyNote}
                tone="amber"
                label={t("tasks.warehouse.reasonLabel")}
                value={
                  <span className="text-muted-foreground">
                    {order.storageReason}
                  </span>
                }
              />
            ) : null}
            {/*
              Taxminiy sana FAQAT reja yo'q bo'lganda alohida qator
              bo'ladi. Reja paydo bo'lgach u pastdagi «Yetkazish vaqti»
              qatorining izohiga tushadi — aks holda ekranda bir-biriga
              zid ikki muddat turardi.
            */}
            {inWarehouse && retrieval?.source === "expected" ? (
              <InfoRow
                icon={CalendarClock}
                tone="amber"
                label={t("tasks.warehouse.expectedLabel")}
                value={formatDateTime(retrieval.at)}
              />
            ) : null}
            {order.deliveryScheduledAt && (
              <InfoRow
                icon={CalendarCheck}
                tone="indigo"
                label={t("orderDetail.deliveryDialog.scheduleLabel")}
                value={
                  describeTimeWindow(t, orderTimeWindow(order, "delivery")) ??
                  formatDateTime(order.deliveryScheduledAt)
                }
                hint={
                  retrieval?.supersededEstimate
                    ? t("tasks.warehouse.expectedSuperseded", {
                        date: formatDateTime(retrieval.supersededEstimate),
                      })
                    : undefined
                }
              />
            )}
            {order.deliveryNotes && (
              <InfoRow
                icon={StickyNote}
                tone="slate"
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

      {/* ── Items ── */}
      <Card id="order-items" className="scroll-mt-20 overflow-hidden">
        <CardHeader className="flex-row flex-wrap items-center justify-between gap-2 space-y-0">
          <CardTitle className="flex min-w-0 items-center gap-2 text-base">
            <Package className="size-4 shrink-0 text-primary" />
            {t("orderDetail.sections.items")}
            <span className="ml-1 rounded-full bg-muted px-2 py-0.5 text-xs font-normal text-muted-foreground">
              {order.items.length}
            </span>
          </CardTitle>
          {showSplit || showAddItems ? (
            <div className="flex w-full shrink-0 flex-wrap items-center gap-2 sm:w-auto sm:justify-end">
              {showSplit ? (
                <Button
                  variant="outline"
                  size="sm"
                  className="min-w-0 flex-1 sm:flex-none"
                  onClick={() => setSplitOpen(true)}
                >
                  <Split size={16} />
                  <span className="truncate">
                    {t("orderDetail.actions.split", {
                      count: selectedReady.length,
                    })}
                  </span>
                </Button>
              ) : null}
              {showAddItems ? (
                <Button
                  variant="outline"
                  size="sm"
                  className="min-w-0 flex-1 sm:flex-none"
                  onClick={() => setAddItemsOpen(true)}
                >
                  <Plus size={16} />
                  <span className="truncate">
                    {t("orderDetail.addItems.button")}
                  </span>
                </Button>
              ) : null}
            </div>
          ) : null}
        </CardHeader>
        <CardContent className="relative p-0">
          {showPartialReady ? (
            // `p-0` karta: tepadagi oraliqni o'zi bermasa xabar sarlavha chizig'iga yopishadi.
            <div className="p-4 sm:px-6">
              <InfoCallout tone="primary" compact>
                <span className="flex flex-wrap items-center justify-between gap-2">
                  <span>
                    {t("orderDetail.partialReady.text", {
                      ready: deliverableIds.length,
                      waiting: stillInWorkshop,
                    })}
                  </span>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setSelectedReady(deliverableIds);
                      setSplitOpen(true);
                    }}
                  >
                    <Split size={16} />
                    {t("orderDetail.partialReady.action")}
                  </Button>
                </span>
              </InfoCallout>
            </div>
          ) : null}
          <div className="overflow-x-auto">
            <Table phone="cards" phoneHideEmpty>
              <TableHeader>
                <TableRow className="bg-muted/30">
                  <TableIndexHead />
                  {order.status !== "completed" && (
                    <TableHead className="w-10" />
                  )}
                  <TableHead className="font-medium">
                    <TableHeadLabel icon={Hash}>
                      {t("common.fields.id")}
                    </TableHeadLabel>
                  </TableHead>
                  <TableHead className="font-medium">
                    <TableHeadLabel icon={Layers}>
                      {t("common.fields.service")}
                    </TableHeadLabel>
                  </TableHead>
                  <TableHead className="font-medium">
                    <TableHeadLabel icon={Ruler}>
                      {t("createOrder.fields.measure")}
                    </TableHeadLabel>
                  </TableHead>
                  <TableHead className="font-medium">
                    <TableHeadLabel icon={Tag}>
                      {t("orderDetail.fields.unitPrice")}
                    </TableHeadLabel>
                  </TableHead>
                  <TableHead className="text-right font-medium">
                    <TableHeadLabel icon={Coins} align="end">
                      {t("orderDetail.fields.lineTotal")}
                    </TableHeadLabel>
                  </TableHead>
                  <TableHead className="font-medium">
                    <TableHeadLabel icon={CircleDot}>
                      {t("common.fields.status")}
                    </TableHeadLabel>
                  </TableHead>
                  <TableHead className="min-w-48 font-medium">
                    <TableHeadLabel icon={Droplets}>
                      {t("orderDetail.fields.washers")}
                    </TableHeadLabel>
                  </TableHead>
                  {!isOnSite ? (
                    <TableHead className="min-w-48 font-medium">
                      <TableHeadLabel icon={Package}>
                        {t("orderDetail.fields.packagers")}
                      </TableHeadLabel>
                    </TableHead>
                  ) : null}
                  {!isOnSite ? (
                    <TableHead className="min-w-56 font-medium">
                      <TableHeadLabel icon={MapPin}>
                        {t("orderDetail.fields.physicalLocations")}
                      </TableHeadLabel>
                    </TableHead>
                  ) : null}
                  <TableHead className="min-w-48 font-medium">
                    <TableHeadLabel icon={Camera}>
                      {t("orderDetail.fields.evidence")}
                    </TableHeadLabel>
                  </TableHead>
                  {canEditOrder && (
                    <TableHead className="w-12 font-medium">
                      <TableHeadLabel icon={Wrench}>
                        {t("common.fields.actions")}
                      </TableHeadLabel>
                    </TableHead>
                  )}
                </TableRow>
              </TableHeader>
              <TableBody>
                {order.items.length === 0 ? (
                  <TableRow className="hover:bg-transparent">
                    <TableCell
                      colSpan={
                        9 +
                        (isOnSite ? 0 : 2) +
                        (order.status !== "completed" ? 1 : 0) +
                        (canEditOrder ? 1 : 0)
                      }
                      className="h-28 p-0"
                      aria-hidden
                    />
                  </TableRow>
                ) : (
                  order.items.map((item, index) => {
                    const service = item.service
                      ? {
                          pricePerUnit: catalogUnitPrice(
                            {
                              ...item.service,
                              pricePerUnit: item.service.pricePerUnit ?? "0",
                            },
                            {
                              fulfillmentMode: order.fulfillmentMode,
                              orderType:
                                order.orderType === "express" ? "express" : "standard",
                              serviceAddons: order.serviceAddons,
                            },
                          ),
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
                        addonShift: itemAddonShift(item, order.serviceAddons),
                        works: itemPaidWorks(item, order.serviceAddons),
                      },
                      service,
                      order.servicePriceOverrides,
                    );
                    // Chiqib ketgan buyum qatordan yo'qolmaydi, lekin
                    // TIRIK qatordan ajralib turishi kerak — aks holda
                    // jadvaldagi summalar yig'indisi «Yakuniy summa»
                    // bilan mos kelmagani tushunarsiz bo'lardi.
                    const removed = isTerminalItemStatus(item.itemStatus);

                    return (
                      <TableRow
                        key={item.id}
                        className={cn(
                          "group",
                          removed && "bg-destructive/5 text-muted-foreground",
                        )}
                      >
                        <TableIndexCell index={index} />
                        {order.status !== "completed" && (
                          <TableCell>
                            {[
                              "packaged",
                              "in_storage",
                              "ready_for_delivery",
                            ].includes(item.itemStatus) && (
                              <Checkbox
                                checked={selectedReady.includes(item.id)}
                                onChange={() => toggleReadyItem(item.id)}
                              />
                            )}
                          </TableCell>
                        )}
                        <TableCell className="whitespace-nowrap font-mono font-semibold text-primary">
                          <div className="flex flex-nowrap items-center gap-1.5">
                            {isAdmin ? (
                              <Link
                                to={`/orders/${order.id}/items/${item.id}`}
                                className="whitespace-nowrap hover:underline"
                                title={t("itemDetail.openHint")}
                              >
                                {formatShortId(item.shortId)}
                              </Link>
                            ) : (
                              <span className="whitespace-nowrap">
                                {formatShortId(item.shortId)}
                              </span>
                            )}
                            {item.isRewash && (
                              <RewashBadge itemStatus={item.itemStatus} />
                            )}
                          </div>
                        </TableCell>
                        <TableCell className="whitespace-nowrap">
                          <span className={cn(removed && "line-through")}>
                            {item.service?.name}
                          </span>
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
                              addonShift: itemAddonShift(item, order.serviceAddons),
                            }}
                          works={itemPaidWorks(item, order.serviceAddons)}
                            service={service}
                            overrides={order.servicePriceOverrides}
                            pending={pending}
                          />
                        </TableCell>
                        <TableCell className="text-right">
                          <TerminalItemLineTotal
                            amount={lineTotal}
                            pending={pending}
                            unitType={service?.unitType}
                            removed={removed}
                          />
                        </TableCell>
                        <TableCell className="min-w-44">
                          {/*
                            Chiqib ketgan buyumda lifecycle StatusBadge
                            «cancelled» ni qizil, «lost» ni outline qilardi —
                            navbatdagi TerminalItemBadge (sariq/qizil/neytral)
                            bilan zid edi. Tirik buyumda esa oddiy holat.
                          */}
                          {removed ? (
                            <TerminalItemBadge item={item} />
                          ) : (
                            <StatusBadge
                              status={item.itemStatus}
                              labels={statusLabels}
                            />
                          )}
                          {/*
                            Status badge'i «Yo'qolgan» deydi-yu, NIMA
                            BO'LGANINI aytmaydi: qabulda kelmadimi,
                            ishlangandan keyin yo'qoldimi, sababi nima.
                            Odam yozgan sabab aynan shu yerda kerak —
                            buyum sahifasini ochmasdan.
                          */}
                          <TerminalItemNote item={item} className="mt-1.5" />
                        </TableCell>
                        <TableCell className="min-w-48 text-sm text-muted-foreground">
                          <div className="flex items-center gap-1.5">
                            <TeamShareList
                              members={item.washers}
                              fallbackName={item.worker?.fullName}
                            />
                            {item.washers?.some(
                              (w) => w.approved === false,
                            ) && (
                              <span className="shrink-0 rounded-full bg-amber-100 px-1.5 py-0.5 text-[10px] font-medium text-amber-700 dark:bg-amber-400/12 dark:text-amber-400">
                                {
                                  item.washers.filter(
                                    (w) => w.approved === false,
                                  ).length
                                }
                              </span>
                            )}
                          </div>
                        </TableCell>
                        {!isOnSite ? (
                          <TableCell className="min-w-48 text-sm text-muted-foreground">
                            <div className="flex items-center gap-1.5">
                              <TeamShareList
                                members={item.packagers}
                                fallbackName={item.packager?.fullName}
                              />
                              {item.packagers?.some(
                                (p) => p.approved === false,
                              ) && (
                                <span className="shrink-0 rounded-full bg-amber-100 px-1.5 py-0.5 text-[10px] font-medium text-amber-700 dark:bg-amber-400/12 dark:text-amber-400">
                                  {
                                    item.packagers.filter(
                                      (p) => p.approved === false,
                                    ).length
                                  }
                                </span>
                              )}
                            </div>
                          </TableCell>
                        ) : null}
                        {!isOnSite ? (
                          <TableCell className="min-w-56 whitespace-nowrap">
                            <ItemPhysicalLocationList
                              item={{
                                rackNumber: item.rackNumber,
                                dryingLocation: item.dryingLocation,
                                intakeLocation:
                                  item.intakeLocation ?? order.intakeLocation,
                                intakeAreaName: item.intakeAreaName,
                                dryingAreaName: item.dryingAreaName,
                                rackAreaName: item.rackAreaName,
                              }}
                              itemStatus={item.itemStatus}
                              warehouseLocation={order.warehouseLocation}
                              storedAt={order.storedAt}
                              compact
                              className="whitespace-nowrap"
                            />
                          </TableCell>
                        ) : null}
                        <TableCell className="min-w-48">
                          {(item.defectPhotos?.length ?? 0) > 0 ||
                          item.defectNote ? (
                            <DefectView
                              variant="cell"
                              photos={item.defectPhotos}
                              note={item.defectNote}
                            />
                          ) : (
                            <span className="text-muted-foreground/50">—</span>
                          )}
                        </TableCell>
                        {canEditOrder && (
                          <TableCell>
                            <DropdownMenu>
                              <DropdownMenuTrigger asChild>
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="icon"
                                  className="size-8"
                                  aria-label={t("common.fields.actions")}
                                >
                                  <MoreHorizontal className="size-4" />
                                </Button>
                              </DropdownMenuTrigger>
                              <DropdownMenuContent align="end" className="w-52">
                                {(() => {
                                  const itemActions = resolveOrderItemActions(
                                    order,
                                    item,
                                    {
                                      canEditDetails: canEditOrderDetails(user?.role, allowedActions),
                                      canManageFlow: canManageOrderFlow,
                                    },
                                  );
                                  return (
                                    <>
                                {isAdmin ? (
                                  <DropdownMenuItem asChild>
                                    <Link
                                      to={`/orders/${order.id}/items/${item.id}`}
                                    >
                                      <Eye className="size-4" />
                                      {t("common.actions.view")}
                                    </Link>
                                  </DropdownMenuItem>
                                ) : null}
                                {itemActions.edit ? (
                                  <DropdownMenuItem
                                    onClick={() => setEditingItem(item)}
                                  >
                                    <Pencil className="size-4" />
                                    {t("orderDetail.correction.editItem")}
                                  </DropdownMenuItem>
                                ) : null}
                                {itemActions.manageWashers ? (
                                  <DropdownMenuItem
                                    onClick={() => setManagingWashers(item)}
                                  >
                                    <UserPlus className="size-4" />
                                    {t("tasks.washers.edit")}
                                  </DropdownMenuItem>
                                ) : null}
                                {itemActions.managePackagers ? (
                                  <DropdownMenuItem
                                    onClick={() => setManagingPackagers(item)}
                                  >
                                    <UserPlus className="size-4" />
                                    {t("tasks.packagers.edit")}
                                  </DropdownMenuItem>
                                ) : null}
                                {itemActions.rack &&
                                isFieldVisible(
                                  COMPANY_FIELDS.PACKAGING_RACK,
                                  fieldRules,
                                ) ? (
                                  <DropdownMenuItem
                                    onClick={() => setEditingRack(item)}
                                  >
                                    <MapPin className="size-4" />
                                    {t("orderDetail.correction.editRack")}
                                  </DropdownMenuItem>
                                ) : null}
                                {itemActions.defect ? (
                                  <DropdownMenuItem
                                    onClick={() => setEditingDefect(item)}
                                  >
                                    <Camera className="size-4" />
                                    {item.defectNote ||
                                    (item.defectPhotos?.length ?? 0) > 0
                                      ? t("orderDetail.correction.editDefect")
                                      : t("orderDetail.correction.addDefect")}
                                  </DropdownMenuItem>
                                ) : null}
                                {(actions.removeItem ||
                                  actions.markItemFound) &&
                                item.itemStatus === "lost" ? (
                                  <>
                                    <DropdownMenuSeparator />
                                    {/* Yo'qolgan buyum bo'yicha IKKI qaror:
                                        topildi (oqimga qaytadi) yoki xato
                                        yozuv edi (bekor qilinadi). Ilgari
                                        faqat birinchisi bor edi va rahbar
                                        «bu umuman bo'lmagan» degan holatni
                                        yopa olmasdi.

                                        Huquqlari ham ALOHIDA: topilganini
                                        yo'qotish ishini yuritayotgan odam
                                        qayd etadi, qatorni bekor qilishni
                                        esa buyum chiqarish huquqi bor odam. */}
                                    {actions.markItemFound ? (
                                      <DropdownMenuItem
                                        onClick={() => setFindingItem(item)}
                                      >
                                        <PackageSearch className="size-4" />
                                        {t("orderDetail.itemRemoval.found")}
                                      </DropdownMenuItem>
                                    ) : null}
                                    {actions.removeItem ? (
                                      <DropdownMenuItem
                                        onClick={() =>
                                          setRemovingItem({
                                            item,
                                            mode: "cancel",
                                          })
                                        }
                                      >
                                        <Ban className="size-4" />
                                        {t("orderDetail.itemRemoval.wasMistake")}
                                      </DropdownMenuItem>
                                    ) : null}
                                  </>
                                ) : actions.removeItem &&
                                  item.itemStatus !== "cancelled" ? (
                                  <>
                                    <DropdownMenuSeparator />
                                    {/* Oxirgi buyum BEKOR qilinmaydi (buyurtma
                                        bekor qilinadi), YO'QOLGAN deb esa
                                        belgilanadi — aks holda yagona gilam
                                        bo'yicha ish ochilmasdi. */}
                                    {liveItemCount > 1 ? (
                                      <DropdownMenuItem
                                        onClick={() =>
                                          setRemovingItem({
                                            item,
                                            mode: "cancel",
                                          })
                                        }
                                      >
                                        <Ban className="size-4" />
                                        {t(
                                          "orderDetail.itemRemoval.cancel.action",
                                        )}
                                      </DropdownMenuItem>
                                    ) : null}
                                    <DropdownMenuItem
                                      className="text-destructive focus:text-destructive"
                                      onClick={() =>
                                        setRemovingItem({ item, mode: "lost" })
                                      }
                                    >
                                      <PackageX className="size-4" />
                                      {t("orderDetail.itemRemoval.lost.action")}
                                    </DropdownMenuItem>
                                    {liveItemCount > 1 &&
                                    item.itemStatus === "pending" ? (
                                      <DropdownMenuItem
                                        className="text-destructive focus:text-destructive"
                                        onClick={() => setDeletingItem(item)}
                                      >
                                        <Trash2 className="size-4" />
                                        {t("orderDetail.correction.deleteItem")}
                                      </DropdownMenuItem>
                                    ) : null}
                                  </>
                                ) : null}
                                    </>
                                  );
                                })()}
                              </DropdownMenuContent>
                            </DropdownMenu>
                          </TableCell>
                        )}
                      </TableRow>
                    );
                  })
                )}
              </TableBody>
            </Table>
          </div>
          {order.items.length === 0 ? (
            // Kompyuterda jadvalning bo'sh qatori ustida; telefonda qator past,
            // yozuv «Buyum qo'shish» tugmasiga chiqib ketardi — oqimda turadi.
            <div className="pointer-events-none absolute inset-x-0 bottom-0 z-[1] flex h-28 flex-col items-center justify-center gap-2 max-sm:static max-sm:h-auto max-sm:pb-6">
              <Package
                className="size-5 text-muted-foreground/50"
                aria-hidden
              />
              <p className="text-sm font-medium text-muted-foreground">
                {t("orderDetail.emptyItems")}
              </p>
            </div>
          ) : null}
        </CardContent>
      </Card>

      {/* ── Pricing summary ── */}
      <OrderPricingCard
        serviceAddons={order.serviceAddons}
        addonPricing={order.addonPricing}
        addonsAmount={order.addonsAmount}
        items={order.items}
        subtotalAmount={String(subtotal)}
        totalAmount={order.totalAmount}
        paidAmount={order.paidAmount}
        waivedAmount={order.waivedAmount}
        bonusAmount={order.bonusAmount}
        discountType={order.discountType}
        discountPercent={order.discountPercent}
        discountValue={order.discountValue}
        servicePriceOverrides={order.servicePriceOverrides}
        servicePriceRules={order.servicePriceRules}
        services={catalogServices}
        fulfillmentMode={order.fulfillmentMode}
        orderType={order.orderType}
        payments={order.payments}
        onConfirmPayment={
          showConfirmHandover ? setConfirmingPayment : undefined
        }
        isConfirming={confirmHandover.isPending}
        onRefundPayment={showConfirmHandover ? setRefundingPayment : undefined}
        onEditDiscount={
          canEditOrder ? () => setAdminEditSection("discount") : undefined
        }
        promotion={order.promotion}
        otherPromotions={order.otherPromotions}
        onRemovePromo={
          canEditOrder
            ? (target) => orderPromo.remove.mutate(target)
            : undefined
        }
      />

      {/* ── Activity log (faqat admin) ── */}
      {isAdmin && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <History className="size-4 text-primary" />
              {t("orderDetail.sections.activity")}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <OrderActivityTimeline
              logs={order.activityLogs}
              initialVisible={16}
            />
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
        <PaymentCollectFields
          orderId={order.id}
          remaining={remaining}
          sessionKey={paymentOpen}
          disabled={completePayment.isPending}
          existingOnlinePayment={order.pendingOnlinePayment}
          customerPhone={order.customer?.phoneNumber}
        />
      </FormDialog>

      <Dialog open={pickupOpen} onOpenChange={setPickupOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("orderDetail.fields.pickupMode")}</DialogTitle>
            <DialogDescription>
              {t("orderDetail.pickupDialog.editDescription")}
            </DialogDescription>
          </DialogHeader>
          <DialogBody className="space-y-2">
            <div className="space-y-2">
              <p className="text-sm font-medium">
                {t("createOrder.fields.pickupMode")}
              </p>
              <LogisticsModeSegment
                value={pickupModeDraft}
                onChange={setPickupModeDraft}
                driverLabel={t("createOrder.logisticsMode.driver")}
                customerLabel={t("createOrder.logisticsMode.customerShort")}
                aria-label={t("createOrder.fields.pickupMode")}
              />
            </div>
            {pickupModeDraft === "driver" ? (
              <>
                <label className="text-sm font-medium" htmlFor="pickupDriver">
                  {t("orderDetail.pickupDialog.driverLabel")}
                </label>
                <select
                  id="pickupDriver"
                  className={FIELD_SELECT_CLASS}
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
              </>
            ) : (
              <p className="text-sm text-muted-foreground">
                {t("createOrder.fields.customerPickupHint")}
              </p>
            )}
          </DialogBody>
          <DialogFooter>
            <Button variant="outline" onClick={() => setPickupOpen(false)}>
              {t("common.actions.cancel")}
            </Button>
            <Button
              onClick={() => void handleSavePickup()}
              disabled={
                assignPickupDriver.isPending || updateLogisticsMode.isPending
              }
            >
              {assignPickupDriver.isPending || updateLogisticsMode.isPending
                ? t("common.actions.saving")
                : t("common.actions.save")}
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
            <DialogTitle>{t("orderDetail.fields.deliveryMode")}</DialogTitle>
            <DialogDescription>
              {t("orderDetail.deliveryDialog.editDescription")}
            </DialogDescription>
          </DialogHeader>
          <DialogBody className="space-y-2">
            <div className="space-y-2">
              <p className="text-sm font-medium">
                {t("createOrder.fields.deliveryMode")}
              </p>
              <LogisticsModeSegment
                value={deliveryModeDraft}
                onChange={setDeliveryModeDraft}
                driverLabel={t("createOrder.logisticsMode.driver")}
                customerLabel={t("createOrder.logisticsMode.customerShort")}
                aria-label={t("createOrder.fields.deliveryMode")}
              />
            </div>
            {deliveryModeDraft === "driver" ? (
              <>
                {canAssignDelivery ||
                (actions.allPackaged && canChangeDeliveryMode) ? (
                  <>
                    <label
                      className="text-sm font-medium"
                      htmlFor="deliveryDriver"
                    >
                      {t("orderDetail.deliveryDialog.driverLabel")}
                    </label>
                    <select
                      id="deliveryDriver"
                      className={FIELD_SELECT_CLASS}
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
                    <TimeWindowField
                      label={t("orderDetail.deliveryDialog.scheduleLabel")}
                      value={deliveryWindow}
                      onChange={setDeliveryWindow}
                    />
                    <label
                      className="text-sm font-medium"
                      htmlFor="deliveryNotes"
                    >
                      {t("orderDetail.deliveryDialog.notesLabel")}
                    </label>
                    <Textarea
                      id="deliveryNotes"
                      rows={3}
                      placeholder={t("tasks.operator.deliveryNotes")}
                      value={deliveryNotes}
                      onChange={(e) => setDeliveryNotes(e.target.value)}
                    />
                  </>
                ) : (
                  <p className="text-sm text-muted-foreground">
                    {t("orderDetail.deliveryDialog.driverLaterHint")}
                  </p>
                )}
              </>
            ) : (
              <p className="text-sm text-muted-foreground">
                {t("createOrder.fields.customerDeliveryHint")}
              </p>
            )}
          </DialogBody>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeliveryOpen(false)}>
              {t("common.actions.cancel")}
            </Button>
            <Button
              onClick={() => void handleSaveDelivery()}
              disabled={
                assignDeliveryDriver.isPending ||
                updateLogisticsMode.isPending ||
                (deliveryModeDraft === "driver" &&
                  !!deliveryWindow &&
                  !!timeWindowDraftError(deliveryWindow))
              }
            >
              {assignDeliveryDriver.isPending || updateLogisticsMode.isPending
                ? t("common.actions.saving")
                : t("common.actions.save")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={splitOpen || (splitAsked && showPartialReady)}
        onOpenChange={(open) => (open ? setSplitOpen(true) : closeSplit())}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("orderDetail.splitDialog.title")}</DialogTitle>
            <DialogDescription>
              {t("orderDetail.splitDialog.description", {
                count: splitIds().length,
              })}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={closeSplit}>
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

      {editingDefect && id && (
        <OrderItemDefectDialog
          orderId={id}
          item={editingDefect}
          open={Boolean(editingDefect)}
          onOpenChange={(open) => {
            if (!open) setEditingDefect(null);
          }}
        />
      )}

      {editingRack && id && (
        <OrderItemRackDialog
          orderId={id}
          item={editingRack}
          open={Boolean(editingRack)}
          onOpenChange={(open) => {
            if (!open) setEditingRack(null);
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

      {findingItem && (
        <ConfirmDialog
          open={Boolean(findingItem)}
          onOpenChange={(open) => {
            if (!open) setFindingItem(null);
          }}
          title={t("losses.foundConfirm.title")}
          description={t(foundDescriptionKey(foundOrder), {
            shortId: findingItem.shortId,
            orderNumber: order?.orderNumber ?? "",
          })}
          confirmLabel={t("orderDetail.itemRemoval.found")}
          confirmVariant="default"
          isLoading={itemRemoval.markFound.isPending}
          onConfirm={() =>
            itemRemoval.markFound.mutate(findingItem.id, {
              onSuccess: () => setFindingItem(null),
            })
          }
        >
          {foundConfirmWarnings(foundOrder).map((key) => (
            <InfoCallout tone="warning" key={key}>
              {t(FOUND_WARNING_KEYS[key])}
            </InfoCallout>
          ))}
        </ConfirmDialog>
      )}

      <ItemRemovalDialog
        // Har amal uchun yangi nusxa — sabab maydoni o'zi tozalanadi.
        key={`${removingItem?.item.id ?? "none"}-${removingItem?.mode ?? ""}`}
        mode={removingItem?.mode ?? null}
        shortId={removingItem?.item.shortId ?? ""}
        serviceName={removingItem?.item.service?.name ?? ""}
        isLastItem={liveItemCount <= 1}
        isLoading={
          itemRemoval.cancelItem.isPending || itemRemoval.markLost.isPending
        }
        onOpenChange={(open) => {
          if (!open) setRemovingItem(null);
        }}
        onConfirm={(reason) => {
          if (!removingItem) return;
          const mutation =
            removingItem.mode === "cancel"
              ? itemRemoval.cancelItem
              : itemRemoval.markLost;
          mutation.mutate(
            { itemId: removingItem.item.id, reason },
            {
              onSuccess: (result) => {
                setRemovingItem(null);
                warnOverpaid(result);
              },
            },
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

      {canEditOrder && (
        <OrderAdminEditDialog
          order={order}
          services={catalogServices}
          section={adminEditSection}
          onOpenChange={(open) => {
            if (!open) setAdminEditSection(null);
          }}
        />
      )}

      {canMarkUrgent && urgentDialog && (
        <OrderUrgentDialog
          orderId={order.id}
          open
          makeUrgent={urgentDialog === "mark"}
          onOpenChange={(open) => {
            if (!open) setUrgentDialog(null);
          }}
        />
      )}

      {canEditOrder && catalogServices.length > 0 && (
        <OrderAddItemsDialog
          order={order}
          services={catalogServices}
          open={addItemsOpen}
          onOpenChange={setAddItemsOpen}
        />
      )}

      {canConfirmCustomerDropOff && catalogServices.length > 0 && (
        <OrderAddItemsDialog
          order={order}
          services={catalogServices}
          open={customerDropOffOpen}
          onOpenChange={setCustomerDropOffOpen}
          mode="customer-dropoff"
        />
      )}

      {canRecordComplaint ? (
        <RecordComplaintDialog
          open={complaintOpen}
          onOpenChange={setComplaintOpen}
          orderId={order.id}
          items={complaintPickItems(order.items)}
        />
      ) : null}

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
                status: statusLabels[order.status] ?? order.status,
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
                !cancelCategory || !cancelReason.trim() || cancelOrder.isPending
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
          receiptUrl={mediaUrl(confirmingPayment.receiptUrl)}
          isLoading={confirmHandover.isPending || resolveDigital.isPending}
          onConfirmCash={(acceptedAmount, note) => {
            confirmHandover.mutate(
              {
                paymentId: confirmingPayment.id,
                amount: acceptedAmount,
                note,
              },
              { onSuccess: () => setConfirmingPayment(null) },
            );
          }}
          onResolveDigital={(payload) => {
            resolveDigital.mutate(
              {
                paymentId: confirmingPayment.id,
                ...payload,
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

      {/* Sexdagi joyni o'zgartirish — buyumlar boshqa joyga ko'chganda */}
      <Dialog open={locationOpen} onOpenChange={setLocationOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{t("orderDetail.intakeLocation.title")}</DialogTitle>
            <DialogDescription>
              {t("orderDetail.intakeLocation.description")}
            </DialogDescription>
          </DialogHeader>
          <DialogBody>
            <label className="mb-1 block text-xs font-medium text-muted-foreground">
              {t("tasks.intake.locationLabel")}
            </label>
            <Input
              value={locationDraft}
              onChange={(e) => setLocationDraft(e.target.value)}
              placeholder={t("tasks.intake.locationPlaceholder")}
              maxLength={50}
            />
          </DialogBody>
          <DialogFooter>
            <Button variant="outline" onClick={() => setLocationOpen(false)}>
              {t("common.actions.cancel")}
            </Button>
            <Button
              disabled={
                updateIntakeLocation.isPending ||
                (isFieldRequired(COMPANY_FIELDS.INTAKE_LOCATION, fieldRules) &&
                  !locationDraft.trim())
              }
              onClick={async () => {
                await updateIntakeLocation.mutateAsync({
                  orderId: order.id,
                  intakeLocation: locationDraft,
                });
                setLocationOpen(false);
              }}
            >
              {updateIntakeLocation.isPending
                ? t("common.actions.saving")
                : t("common.actions.save")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
