import { discountBaseOf, type AddonPricing } from "@/modules/services/utils/addon-pricing";
import { assignSourceKey } from "@/modules/dispatch";
import {
  useCallback,
  useState,
  Children,
  useMemo,
  type ReactNode,
} from "react";
import { Link } from "react-router-dom";
import { useForm, FormProvider } from "react-hook-form";
import {
  AlertCircle,
  ChevronDown,
  RefreshCw,
  CheckCircle2,
  Check,
  Banknote,
  Coins,
  Gift,
  Hash,
  Layers,
  Package,
  Percent,
  Receipt,
  Ruler,
  Smartphone,
  Tag,
  TicketPercent,
  Wallet,
  Zap,
  Clock,
  TriangleAlert,
  Camera,
  MapPin,
  User,
  Phone,
  Users,
  UserCheck,
  UserRound,
  type LucideIcon,
} from "lucide-react";
import {
  type DriverTask,
  type DriverTaskItem,
  type TerminalItemFields,
  formatShortId,
} from "@/modules/orders";
import { InfoCallout } from "@/components/common";
import {
  currentItemPhysicalLocations,
  physicalLocationLabelKey,
} from "@/modules/orders/utils/physical-locations";
import { Button } from "@/components/ui/button";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { MoneyInput } from "@/components/ui/money-input";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { PendingPaymentBannerLines } from "@/components/orders/PendingPaymentBreakdown";
import { DefectView } from "@/components/orders/DefectView";
import {
  TerminalItemBadge,
  TerminalItemLineTotal,
  TerminalItemNote,
} from "@/components/orders/TerminalItemNote";
import { ItemPriceDisplay } from "@/components/orders/ItemPriceDisplay";
import {
  MeasureGlyph,
  PricingSummaryLine,
  PricingSummaryList,
} from "@/components/orders/PricingSummary";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeadLabel,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatRewashDisplay } from "@/modules/orders/format-rewash";
import { driverTrackingApi } from "@/modules/driver-tracking";
import { DriverPinField } from "@/components/orders/address/DriverPinField";
import { customersApi, useUpdateCustomerLocation } from "@/modules/customers";
import { useUpdateOrderServiceLocation } from "@/modules/orders";
import { queryKeys } from "@/api";
import { appToast } from "@/lib/app-toast";
import { useQueryClient } from "@tanstack/react-query";
import { cn, formatMoney } from "@/lib/utils";
import {
  surfaceInsetPanel,
  surfaceOrange,
  surfaceWarning,
} from "@/lib/semantic-surfaces";
import { formatPhoneOrDash, normalizePhone } from "@/lib/phone";
import {
  REWASHED_STATUSES,
  formatItemMeasure,
  pickupItemMeasure,
  readyItemLineTotal,
  taskItemPricedService,
  type TaskCardPricedItem,
} from "./task-card.utils";
import {
  isPricePending,
  isOrderPricingIncomplete,
  type ServicePriceOverride,
} from "@/lib/order-pricing";
import {
  computeOrderDiscountBreakdown,
  resolveOrderDiscountInputs,
} from "@/lib/order-discount";
import { useTranslation } from "@/i18n";
import { useLabels } from "@/i18n/useLabels";
import { useNow } from "@/hooks/useNow";
import { formatElapsedSince } from "@/lib/stage-duration";
import {
  formatDispatchDoneElapsed,
  resolveWorkshopDispatchWait,
} from "@/modules/orders/utils/workshop-dispatch-wait";
import {
  isTerminalItemStatus,
  liveItems,
} from "@/modules/orders/utils/terminal-item";
import {
  elapsedStuckLevel,
  elapsedTitleKey,
  resolveElapsedMinutes,
  type ElapsedContext,
} from "@/components/common/ElapsedTimeBadge";

export function RewashBadge({
  className,
  itemStatus,
}: {
  className?: string;
  itemStatus?: string;
}) {
  const { t } = useTranslation();
  // Allaqachon qayta yuvilgan bo'lsa "Qayta yuvilgan", hali navbatda/yuvilayotgan
  // bo'lsa "Qayta yuvish".
  const rewashed = !!itemStatus && REWASHED_STATUSES.includes(itemStatus);
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border border-orange-200/90 bg-orange-100 px-2 py-0.5 text-xs font-semibold text-orange-800 dark:border-orange-400/40 dark:bg-black/35 dark:text-orange-200 ${className ?? ""}`}
    >
      <RefreshCw className="size-3" />
      {rewashed ? t("tasks.fields.rewashed") : t("tasks.fields.rewash")}
    </span>
  );
}

/**
 * "Bajarilgan" tarixidagi yozuv belgisi:
 * - counted — ish hisoblandi (ulushga kirdi).
 * - returned — ish hisoblanmadi — qayta yuvishga tushdi.
 */
export function WorkLogBadge({ status }: { status: "counted" | "returned" }) {
  const { t } = useTranslation();
  if (status === "returned") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-amber-200/90 bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-800 dark:border-amber-400/40 dark:bg-black/35 dark:text-amber-200">
        <RefreshCw className="size-3" />
        {t("tasks.workLog.returned")}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200/90 bg-emerald-100 px-2 py-0.5 text-xs font-semibold text-emerald-800 dark:border-emerald-400/40 dark:bg-black/35 dark:text-emerald-200">
      <CheckCircle2 className="size-3" />
      {t("tasks.workLog.counted")}
    </span>
  );
}

/**
 * Yuvuvchi uchun: buyum qayta yuvishga TUSHDI (yana yuvish kerak).
 * `attempt` — necha-marta qaytgani (rewashCount); 1 dan katta bo'lsa ko'rsatiladi.
 */
export function RewashBanner({
  requestedByName,
  requestedByRole,
  attempt,
}: {
  requestedByName?: string | null;
  requestedByRole?: string | null;
  attempt?: number;
}) {
  const { t } = useTranslation();
  const name = requestedByName?.trim();
  let who: string;
  if (requestedByRole === "driver") {
    who = name
      ? t("tasks.queue.rewashBannerByDriver", { name })
      : t("tasks.queue.rewashBannerFallback");
  } else if (requestedByRole === "packager") {
    who = name
      ? t("tasks.queue.rewashBannerByPackager", { name })
      : t("tasks.queue.rewashBannerFallback");
  } else {
    who = name
      ? t("tasks.queue.rewashBannerByPerson", { name })
      : t("tasks.queue.rewashBannerFallback");
  }
  return (
    <div className={surfaceOrange("flex items-start gap-2 px-3 py-2 text-sm")}>
      <RefreshCw className="mt-0.5 size-4 shrink-0" />
      <div className="space-y-0.5">
        <p className="font-semibold">
          {attempt && attempt > 1
            ? t("tasks.queue.toRewashTitleN", { count: attempt })
            : t("tasks.queue.toRewashTitle")}
        </p>
        <p className="text-xs opacity-90">{who}</p>
      </div>
    </div>
  );
}

/**
 * Qadoqlovchi uchun: buyum allaqachon QAYTA YUVILGAN (diqqat bilan tekshir).
 * `washCount` — jami necha marta yuvilgani.
 */
export function RewashedBanner({ washCount }: { washCount: number }) {
  const { t } = useTranslation();
  return (
    <div className={surfaceWarning("flex items-start gap-2 px-3 py-2 text-sm")}>
      <RefreshCw className="mt-0.5 size-4 shrink-0" />
      <p className="font-medium">
        {washCount > 1
          ? t("tasks.queue.rewashedNote", { count: washCount })
          : t("tasks.queue.rewashedNoteSimple")}
      </p>
    </div>
  );
}

/**
 * Buyurtma belgilari: ⚠️ Shoshilinch va ⚡ Tezkor.
 *
 * Ikkalasi MUSTAQIL — standart buyurtma ham shoshilinch bo'lishi mumkin,
 * tezkor buyurtma ham. Shuning uchun ikkita alohida badge chiqadi, biri
 * ikkinchisini yashirmaydi.
 *
 * Vazifa kartalarida `OrderHighlightStrip` shoshilinchni ko'rsatadi —
 * u yerda `hideUrgent` bering, faqat Tezkor badge qolsin.
 */
export function OrderBadges({
  orderType,
  isUrgent,
  reason,
  status,
  hideUrgent = false,
}: {
  orderType?: string | null;
  isUrgent?: boolean | null;
  reason?: string | null;
  status?: string | null;
  /** Strip allaqachon shoshilinchni aytganda badge'ni takrorlamaslik. */
  hideUrgent?: boolean;
}) {
  const { t } = useTranslation();
  const isExpress = orderType === "express";
  const showUrgent = Boolean(isUrgent) && !hideUrgent;
  if (!showUrgent && !isExpress) return null;
  const isCancelled = status === "cancelled";
  const muted = isCancelled ? "text-muted-foreground" : undefined;

  return (
    <>
      {showUrgent ? (
        <Badge
          variant={isCancelled ? "outline" : "danger"}
          className={cn(
            "min-w-0 max-w-full gap-1",
            isCancelled && "text-muted-foreground",
          )}
          title={reason?.trim() || undefined}
        >
          <TriangleAlert className={cn("size-3 shrink-0", muted)} />
          <span className="truncate">
            {t("orderUrgent.badge")}
            {reason?.trim() ? ` — ${reason.trim()}` : ""}
          </span>
        </Badge>
      ) : null}
      {isExpress ? (
        <Badge
          variant={isCancelled ? "outline" : "warning"}
          className={cn(
            "min-w-0 max-w-full gap-1",
            isCancelled && "text-muted-foreground",
          )}
        >
          <Zap className={cn("size-3 shrink-0", muted)} />
          <span className="truncate">{t("orderType.express")}</span>
        </Badge>
      ) : null}
    </>
  );
}

export type InfoIconTone =
  | "neutral"
  | "blue"
  | "amber"
  | "green"
  | "purple"
  | "orange"
  | "rose";

const INFO_ICON_TONES: Record<InfoIconTone, string> = {
  neutral:
    "bg-muted text-muted-foreground dark:border dark:border-white/10 dark:bg-black/30",
  blue: "bg-sky-100 text-sky-700 dark:border dark:border-sky-400/35 dark:bg-black/35 dark:text-sky-300",
  amber:
    "bg-amber-100 text-amber-700 dark:border dark:border-amber-400/35 dark:bg-black/35 dark:text-amber-300",
  green:
    "bg-emerald-100 text-emerald-700 dark:border dark:border-emerald-400/35 dark:bg-black/35 dark:text-emerald-300",
  purple:
    "bg-violet-100 text-violet-700 dark:border dark:border-violet-400/35 dark:bg-black/35 dark:text-violet-300",
  orange:
    "bg-orange-100 text-orange-700 dark:border dark:border-orange-400/35 dark:bg-black/35 dark:text-orange-300",
  rose: "bg-rose-100 text-rose-700 dark:border dark:border-rose-400/35 dark:bg-black/35 dark:text-rose-300",
};

/** Vazifa kartasidagi bitta ma'lumot qatori — ikonka rangli o'ramda, yorliq va qiymat ustma-ust. */
export function InfoRow({
  label,
  value,
  hint,
  icon: Icon,
  iconTone = "neutral",
}: {
  label: string;
  value: React.ReactNode;
  hint?: React.ReactNode;
  icon?: LucideIcon;
  iconTone?: InfoIconTone;
}) {
  if (!value || value === "—") return null;
  return (
    <div className="flex items-start gap-3 px-3 py-2.5">
      {Icon ? (
        <div
          className={cn(
            "flex size-8 shrink-0 items-center justify-center rounded-lg",
            INFO_ICON_TONES[iconTone],
          )}
        >
          <Icon className="size-4" />
        </div>
      ) : null}
      <div className="min-w-0 flex-1">
        <p className="text-xs leading-snug text-muted-foreground">{label}</p>
        <div className="mt-0.5 text-sm font-medium leading-snug">{value}</div>
        {hint ? (
          <div className="mt-1.5 text-xs leading-snug text-muted-foreground">
            {hint}
          </div>
        ) : null}
      </div>
    </div>
  );
}

/**
 * Sexdan berish duali — ikki tomon holati + bitta kutish soati.
 * Vaqt qadam ostida TAKRORLANMAYDI: bitta chip, hint esa faqat amal.
 */
export function WorkshopDispatchProgress({
  staffAt,
  driverAt,
  staffDone: staffDoneProp,
  driverDone: driverDoneProp,
  hint,
  className,
}: {
  /** Sex tasdiqlagan vaqt — berilsa jonli «…dan beri» chiqadi. */
  staffAt?: string | null;
  driverAt?: string | null;
  /** Eski chaqiruvlar uchun zaxira (timestamp yo‘q bo‘lsa). */
  staffDone?: boolean;
  driverDone?: boolean;
  hint?: string | null;
  className?: string;
}) {
  const { t } = useTranslation();
  const live = Boolean(staffAt || driverAt);
  const now = useNow(live);
  const wait = useMemo(
    () =>
      resolveWorkshopDispatchWait({
        staffAt,
        driverAt,
        nowMs: now,
      }),
    [staffAt, driverAt, now],
  );
  const staffDone =
    staffAt !== undefined ? Boolean(staffAt) : Boolean(staffDoneProp);
  const driverDone =
    driverAt !== undefined ? Boolean(driverAt) : Boolean(driverDoneProp);
  const waitingOnStaff =
    wait.waitingOn === "staff" || (driverDone && !staffDone);
  const waitingOnDriver =
    wait.waitingOn === "driver" || (staffDone && !driverDone);
  const isWaiting = waitingOnStaff || waitingOnDriver;
  const elapsedLabel =
    wait.waitingMinutes != null
      ? formatDispatchDoneElapsed(wait.waitingMinutes, t)
      : null;

  return (
    <div
      className={cn(
        "rounded-xl border px-3 py-3",
        waitingOnStaff
          ? "border-amber-200/90 bg-amber-50/80 dark:border-amber-800/40 dark:bg-amber-950/30"
          : waitingOnDriver
            ? "border-sky-200/90 bg-sky-50/80 dark:border-sky-800/40 dark:bg-sky-950/30"
            : "border-border/70 bg-muted/30",
        className,
      )}
    >
      <div className="grid grid-cols-[1fr_auto_1fr] items-stretch gap-2">
        <DispatchStep
          done={staffDone}
          active={waitingOnStaff}
          tone={waitingOnStaff ? "amber" : waitingOnDriver ? "sky" : "neutral"}
          label={t("tasks.dispatch.staffStep")}
          status={
            staffDone
              ? t("tasks.dispatch.stepDone")
              : waitingOnStaff
                ? t("tasks.dispatch.stepWaiting")
                : t("tasks.dispatch.stepIdle")
          }
        />
        <div className="flex items-center px-0.5" aria-hidden>
          <div
            className={cn(
              "h-px w-4 sm:w-6",
              isWaiting ? "bg-current/20" : "bg-border",
            )}
          />
        </div>
        <DispatchStep
          done={driverDone}
          active={waitingOnDriver}
          tone={waitingOnDriver ? "sky" : waitingOnStaff ? "amber" : "neutral"}
          label={t("tasks.dispatch.driverStep")}
          status={
            driverDone
              ? t("tasks.dispatch.stepDone")
              : waitingOnDriver
                ? t("tasks.dispatch.stepWaiting")
                : t("tasks.dispatch.stepIdle")
          }
        />
      </div>

      {elapsedLabel ? (
        <div className="mt-2.5 flex justify-center">
          <span
            className={cn(
              "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium tabular-nums",
              waitingOnStaff
                ? "bg-amber-500/15 text-amber-950 dark:bg-amber-400/15 dark:text-amber-50"
                : "bg-sky-500/15 text-sky-950 dark:bg-sky-400/15 dark:text-sky-50",
            )}
          >
            <Clock className="size-3.5 shrink-0 opacity-80" />
            {elapsedLabel}
          </span>
        </div>
      ) : null}

      {hint ? (
        <p
          className={cn(
            "mt-2 text-center text-xs leading-snug",
            isWaiting
              ? "font-medium text-foreground/90"
              : "text-muted-foreground",
          )}
        >
          {hint}
        </p>
      ) : null}
    </div>
  );
}

function DispatchStep({
  done,
  active,
  tone = "neutral",
  label,
  status,
}: {
  done: boolean;
  active?: boolean;
  tone?: "amber" | "sky" | "neutral";
  label: string;
  status: string;
}) {
  const activeIcon =
    tone === "sky"
      ? "bg-sky-500/20 text-sky-800 dark:text-sky-200"
      : "bg-amber-500/20 text-amber-800 dark:text-amber-200";

  return (
    <div
      className={cn(
        "flex min-w-0 items-center gap-2 rounded-lg px-2 py-1.5",
        done
          ? "bg-emerald-500/10"
          : active
            ? "bg-background/80 ring-1 ring-inset ring-black/5 dark:ring-white/10"
            : "bg-transparent",
      )}
    >
      <span
        className={cn(
          "flex size-6 shrink-0 items-center justify-center rounded-full",
          done
            ? "bg-emerald-500 text-white"
            : active
              ? activeIcon
              : "bg-muted text-muted-foreground",
        )}
      >
        {done ? (
          <Check className="size-3.5 stroke-[2.5]" />
        ) : (
          <Clock className="size-3.5" />
        )}
      </span>
      <div className="min-w-0">
        <span
          className={cn(
            "block truncate text-xs font-medium leading-tight",
            done
              ? "text-emerald-900 dark:text-emerald-100"
              : active
                ? "text-foreground"
                : "text-muted-foreground",
          )}
        >
          {label}
        </span>
        <span
          className={cn(
            "block truncate text-[11px] leading-tight",
            done
              ? "text-emerald-700/80 dark:text-emerald-300/80"
              : active
                ? "text-muted-foreground"
                : "text-muted-foreground/70",
          )}
        >
          {status}
        </span>
      </div>
    </div>
  );
}

/** Bir nechta InfoRow ni bitta ko'rinishli blokda guruhlaydi. */
export function InfoPanel({ children }: { children: React.ReactNode }) {
  const items = Children.toArray(children).filter(Boolean);
  if (items.length === 0) return null;
  return (
    <div
      className={surfaceInsetPanel("divide-y divide-border/50 overflow-hidden")}
    >
      {items}
    </div>
  );
}

/** Faol bosqichdagi o'tgan vaqt — InfoPanel ichida (sarlavhadagi badge o'rniga). */
export function TaskCardElapsedRow({
  startedAt,
  elapsedMinutes,
  context = "generic",
}: {
  startedAt?: string | null;
  elapsedMinutes?: number | null;
  context?: ElapsedContext;
}) {
  const { t } = useTranslation();
  const now = useNow(Boolean(startedAt));
  const minutes = useMemo(
    () =>
      resolveElapsedMinutes({
        startedAt,
        elapsedMinutes,
        mode: "elapsed",
        nowMs: now,
      }),
    [startedAt, elapsedMinutes, now],
  );

  if (minutes == null) return null;

  const level = elapsedStuckLevel(minutes);
  const iconTone: InfoIconTone =
    level === "stuck" ? "rose" : level === "warn" ? "amber" : "neutral";

  return (
    <InfoRow
      icon={Clock}
      iconTone={iconTone}
      label={t(elapsedTitleKey(context))}
      value={formatElapsedSince(minutes, t)}
    />
  );
}

/** Xizmat nomi va o'lchov birligi (masalan «Gilam yuvish» + «m²»). */
export function TaskCardSubject({
  serviceName,
  unitLabel,
  className,
}: {
  serviceName: string;
  unitLabel?: string | null;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-wrap items-center gap-2", className)}>
      <p className="text-base font-semibold leading-snug tracking-tight text-foreground">
        {serviceName}
      </p>
      {unitLabel ? (
        <span className="inline-flex shrink-0 rounded-md bg-primary/10 px-2 py-0.5 text-xs font-semibold text-primary">
          {unitLabel}
        </span>
      ) : null}
    </div>
  );
}

/** Buyurtma raqami va mijoz (masalan «#18 · Sardor Rahimov»). */
export function TaskCardOrderRef({
  orderNumber,
  customerName,
  orderHref,
  className,
}: {
  orderNumber: string | number;
  customerName: string;
  orderHref?: string;
  className?: string;
}) {
  const orderBadge = (
    <span className="inline-flex shrink-0 rounded-md border border-border/70 bg-muted/60 px-2 py-0.5 font-mono text-xs font-semibold text-foreground">
      № {orderNumber}
    </span>
  );

  return (
    <div className={cn("flex flex-wrap items-center gap-2.5", className)}>
      {orderHref ? (
        <Link
          to={orderHref}
          className="rounded-sm hover:opacity-80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
        >
          {orderBadge}
        </Link>
      ) : (
        orderBadge
      )}
      <span
        className="hidden h-3.5 w-px shrink-0 bg-border/70 sm:block"
        aria-hidden
      />
      <span className="inline-flex min-w-0 items-center gap-1.5 text-sm">
        <User className="size-3.5 shrink-0 text-muted-foreground" />
        <span className="truncate font-medium text-foreground">
          {customerName}
        </span>
      </span>
    </div>
  );
}

export function ItemsSummary({
  items,
  showStatus = false,
}: {
  items: DriverTaskItem[];
  showStatus?: boolean;
}) {
  const { t } = useTranslation();
  const { orderStatus } = useLabels();

  if (!items.length) return null;

  return (
    <div className="overflow-hidden rounded-xl border bg-muted/20">
      <div className="border-b border-border/50 px-3 py-2">
        <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          {t("tasks.fields.items")} ({items.length})
        </p>
      </div>
      <ul className="divide-y divide-border/50">
        {items.map((item) => (
          <li key={item.id} className="flex items-start gap-3 px-3 py-2.5">
            <span className="inline-flex shrink-0 rounded-md border border-border/70 bg-muted/60 px-2 py-0.5 font-mono text-xs font-semibold text-foreground">
              {formatShortId(item.shortId)}
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium leading-snug">
                {item.serviceName ?? "—"}
              </p>
              <p className="mt-0.5 text-xs text-muted-foreground">
                {formatItemMeasure(item, t)}
              </p>
            </div>
            {showStatus ? (
              <StatusBadge status={item.itemStatus} labels={orderStatus} />
            ) : null}
          </li>
        ))}
      </ul>
    </div>
  );
}

/**
 * Buyumlar jadvalining sarlavhasi — kartada ham, buyurtma tafsilotida
 * ham bir xil o'qilsin: ikonka + nom + TIRIK buyumlar soni.
 */
function TaskCardItemsTitle({
  title,
  count,
}: {
  title: string;
  count: number;
}) {
  return (
    <p className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
      <Layers className="size-3.5 shrink-0" aria-hidden />
      {title} ({count})
    </p>
  );
}

/** Tayyor buyurtma / ombor kartalaridagi qadoqlangan buyumlar jadvali. */
export function ReadyOrderItemsSummary({
  items,
  title,
  servicePriceOverrides,
  renderRowActions,
  footer,
  showLocations = true,
  warehouseLocation,
  storedAt,
}: {
  items: (TaskCardPricedItem &
    TerminalItemFields & {
      id: string;
      shortId: string;
      itemStatus: string;
      serviceName: string;
      width?: string | null;
      length?: string | null;
      rackNumber?: string | null;
      dryingLocation?: string | null;
      intakeLocation?: string | null;
      defectPhotos?: string[] | null;
      defectNote?: string | null;
    })[];
  title: string;
  servicePriceOverrides?: ServicePriceOverride[] | null;
  renderRowActions?: (itemId: string) => ReactNode;
  footer?: ReactNode;
  /** Sex javoni/joyi — joyida yuvishda ko‘rsatilmaydi. */
  showLocations?: boolean;
  /**
   * Buyurtmaning OMBOR joyi. Berilsa qadoqlash javoni ko'rsatilmaydi —
   * buyum u yerdan olinib omborga ko'chirilgan, ya'ni javon raqami
   * odamni noto'g'ri joyga yuboradi.
   */
  warehouseLocation?: string | null;
  /**
   * Omborga qo'yilgan vaqt — ombordaligining ASOSIY belgisi. Joy maydoni
   * korxona sozlamasida o'chirilgan bo'lsa `warehouseLocation` bo'sh
   * keladi-yu, buyum baribir ombor javonida turadi.
   */
  storedAt?: string | null;
}) {
  const { t } = useTranslation();

  if (!items.length) return null;

  /*
    FAQAT JORIY joy — ish joyi kartasida odam «gilamni qayerdan
    olaman?» degan savolga javob izlaydi. O'tgan bosqichlarning izi
    (sexdagi joy, quritish joyi) javobni ko'mib tashlardi: qadoqlangan
    buyumda uchta joy yonma-yon turardi. Izlar buyurtma tafsilotida
    va buyum sahifasida to'liq qoladi.
  */
  const locationsOf = (item: (typeof items)[number]) =>
    showLocations
      ? currentItemPhysicalLocations(item, {
          itemStatus: item.itemStatus,
          orderWarehouseLocation: warehouseLocation,
          orderStoredAt: storedAt,
        })
      : [];
  const hasLocation = items.some((item) => locationsOf(item).length > 0);
  const hasActions = Boolean(renderRowActions);
  const showEvidenceCol = items.some(
    (item) => (item.defectPhotos?.length ?? 0) > 0 || !!item.defectNote,
  );
  // Sarlavhadagi son — TIRIK buyumlar. «Qadoqlangan buyumlar (3)» deb
  // yozib, ichida bekor qilingani turgani mijozga ham, operatorga ham
  // noto'g'ri raqam berardi.
  const countedItems = liveItems(items).length;

  const rows = items.map((item) => {
    const locations = locationsOf(item);
    const service = taskItemPricedService(item);
    const pending = service
      ? isPricePending({ area: item.area, quantity: item.quantity }, service)
      : false;
    return {
      item,
      service,
      pending,
      measure: formatItemMeasure(item, t),
      lineTotal: readyItemLineTotal(item, servicePriceOverrides),
      locationText: locations
        .map(
          (entry) =>
            `${t(physicalLocationLabelKey(entry.code))}: ${entry.value}`,
        )
        .join(" · "),
      // Chiqib ketgan buyum qatordan YO'QOLMAYDI — aks holda uni
      // chiqargan odam «hech narsa bo'lmadi» deb o'ylardi va bu
      // amal o'chirishdan farq qilmasdi (qabul jadvalida shu
      // qoida bor edi, tayyor buyurtmada esa unutilgan).
      removed: isTerminalItemStatus(item.itemStatus),
    };
  });

  return (
    <div className="space-y-3">
      <TaskCardItemsTitle title={title} count={countedItems} />
      {/* Telefonda — ixcham ro'yxat: jadvalni yon tomonga surish kerak bo'lmasin. */}
      <TaskItemMobileList>
        {rows.map(({ item, service, pending, measure, lineTotal, locationText, removed }) => (
          <TaskItemMobileRow
            key={item.id}
            item={item}
            removed={removed}
            measure={measure}
            price={
              <ItemPriceDisplay
                item={{
                  serviceId: item.serviceId,
                  unitPrice: item.unitPrice,
                  area: item.area,
                  quantity: item.quantity,
                  addonShift: item.addonShift,
                }}
              works={item.works}
                service={service}
                overrides={servicePriceOverrides}
                pending={pending}
              />
            }
            total={
              <TerminalItemLineTotal
                amount={lineTotal}
                pending={pending}
                unitType={item.unitType}
                removed={removed}
              />
            }
            meta={locationText || null}
            actions={renderRowActions?.(item.id)}
            evidence={
              (item.defectPhotos?.length ?? 0) > 0 || item.defectNote ? (
                <DefectView
                  variant="link"
                  photos={item.defectPhotos}
                  note={item.defectNote}
                />
              ) : null
            }
          />
        ))}
      </TaskItemMobileList>
      {/*
        Kataklar O'RALMAYDI: ustun qisilib matn pastga tushsa qatorlar
        bir-biriga qo'shilib ketadi va jadvalni o'qib bo'lmaydi. Sig'masa
        jadvalning O'ZI gorizontal scroll qiladi (`Table` konteyneri).
      */}
      <div className="hidden sm:block">
      <Table inset className="min-w-lg">
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            <TableHead>
              <TableHeadLabel icon={Hash}>
                {t("common.fields.id")}
              </TableHeadLabel>
            </TableHead>
            <TableHead>
              <TableHeadLabel icon={Layers}>
                {t("common.fields.service")}
              </TableHeadLabel>
            </TableHead>
            <TableHead>
              <TableHeadLabel icon={Ruler}>
                {t("createOrder.fields.measure")}
              </TableHeadLabel>
            </TableHead>
            <TableHead>
              <TableHeadLabel icon={Tag}>
                {t("orderDetail.fields.unitPrice")}
              </TableHeadLabel>
            </TableHead>
            <TableHead className="text-right">
              <TableHeadLabel icon={Coins} align="end">
                {t("orderDetail.fields.lineTotal")}
              </TableHeadLabel>
            </TableHead>
            {hasLocation ? (
              <TableHead>
                <TableHeadLabel icon={MapPin}>
                  {t("orderDetail.fields.physicalLocations")}
                </TableHeadLabel>
              </TableHead>
            ) : null}
            {hasActions ? <TableHead /> : null}
            {showEvidenceCol ? (
              <TableHead className="text-right">
                <TableHeadLabel icon={Camera} align="end">
                  {t("orderDetail.defect.title")}
                </TableHeadLabel>
              </TableHead>
            ) : null}
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map(({ item, service, pending, measure, lineTotal, locationText, removed }) => {
            return (
              <TableRow
                key={item.id}
                className={cn(
                  removed && "bg-destructive/5 text-muted-foreground",
                )}
              >
                <TableCell className="whitespace-nowrap font-mono text-xs font-semibold text-primary">
                  {formatShortId(item.shortId)}
                </TableCell>
                <TableCell className="whitespace-nowrap">
                  <div className="space-y-1">
                    <span className="inline-flex items-center gap-2">
                      <Package
                        className="size-3.5 shrink-0 text-muted-foreground"
                        aria-hidden
                      />
                      <span className={cn(removed && "line-through")}>
                        {item.serviceName}
                      </span>
                    </span>
                    {/* Belgi pastida — yonma-yon turishi qatorni siqardi. */}
                    <TerminalItemBadge item={item} />
                    <TerminalItemNote item={item} className="max-w-[20rem]" />
                  </div>
                </TableCell>
                <TableCell className="whitespace-nowrap">
                  <span className="inline-flex items-center gap-2 text-muted-foreground">
                    <MeasureGlyph unitType={item.unitType} />
                    {measure}
                  </span>
                </TableCell>
                <TableCell className="whitespace-nowrap">
                  <ItemPriceDisplay
                    item={{
                      serviceId: item.serviceId,
                      unitPrice: item.unitPrice,
                      area: item.area,
                      quantity: item.quantity,
                      addonShift: item.addonShift,
                    }}
                  works={item.works}
                    service={service}
                    overrides={servicePriceOverrides}
                    pending={pending}
                  />
                </TableCell>
                <TableCell className="whitespace-nowrap text-right">
                  <TerminalItemLineTotal
                    amount={lineTotal}
                    pending={pending}
                    unitType={item.unitType}
                    removed={removed}
                  />
                </TableCell>
                {hasLocation ? (
                  <TableCell className="whitespace-nowrap text-xs text-muted-foreground">
                    {locationText || "—"}
                  </TableCell>
                ) : null}
                {hasActions ? (
                  <TableCell className="whitespace-nowrap text-right">
                    {renderRowActions?.(item.id)}
                  </TableCell>
                ) : null}
                {showEvidenceCol ? (
                  <TableCell className="whitespace-nowrap text-right">
                    {(item.defectPhotos?.length ?? 0) > 0 || item.defectNote ? (
                      <DefectView
                        variant="link"
                        photos={item.defectPhotos}
                        note={item.defectNote}
                      />
                    ) : null}
                  </TableCell>
                ) : null}
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
      </div>
      {footer}
    </div>
  );
}

/** Buyumlar jami + chegirma + avans / to‘lanishi kerak. */
export function TaskCardPricingFooter({
  items,
  servicePriceOverrides,
  discountType,
  discountPercent,
  discountValue,
  totalAmount,
  paidAmount,
  waivedAmount,
  paidCashAmount,
  paidClickAmount,
  pendingNames,
  addonPricing,
  addonsAmount,
}: {
  items: TaskCardPricedItem[];
  /** O'lchanmagan buyumlar: berilsa ma'lum qismi ham aytiladi — «294 000 so'm + parda». */
  pendingNames?: string[];
  servicePriceOverrides?: ServicePriceOverride[] | null;
  discountType?: string;
  discountPercent?: string | null;
  discountValue?: string | null;
  /** Qo'shimcha ishlar hisobi — foizli chegirma faqat yuvishdan bo'lishi mumkin. */
  addonPricing?: AddonPricing | null;
  addonsAmount?: string | number | null;
  totalAmount?: string | number | null;
  paidAmount?: string | number | null;
  waivedAmount?: string | number | null;
  /** Chaqiruv joylari eski prop uzatishi mumkin — endi ko‘rsatilmaydi. */
  advanceTotal?: string | number | null;
  /** paidAmount ichidagi naqd. */
  paidCashAmount?: string | number | null;
  /** paidAmount ichidagi Click. */
  paidClickAmount?: string | number | null;
}) {
  const { t } = useTranslation();
  const live = liveItems(items);
  const pricingIncomplete = isOrderPricingIncomplete(
    live.map((item) => ({
      area: item.area,
      quantity: item.quantity,
      unitType: item.unitType,
      servicePricePerUnit: item.servicePricePerUnit,
    })),
  );
  const subtotal = live.reduce(
    (sum, item) => sum + (readyItemLineTotal(item, servicePriceOverrides) ?? 0),
    0,
  );
  const { percent, amount } = resolveOrderDiscountInputs({
    discountType,
    discountPercent,
    discountValue,
  });
  const percentBase = discountBaseOf(subtotal, addonsAmount, addonPricing);
  const { percentDeduction, amountDeduction, total } =
    computeOrderDiscountBreakdown(subtotal, percent, amount, percentBase);
  const displayTotal =
    totalAmount != null && totalAmount !== "" ? Number(totalAmount) : total;
  const paid = Number(paidAmount ?? 0);
  const waived = Number(waivedAmount ?? 0);
  const paidCash = Number(paidCashAmount ?? 0);
  const paidClick = Number(paidClickAmount ?? 0);
  const remaining =
    !pricingIncomplete && Number.isFinite(displayTotal)
      ? Math.max(0, displayTotal - paid - waived)
      : null;
  const showBreakdown = !pricingIncomplete && (percent > 0 || amount > 0);
  const showPaidTotal = paid > 0.009;
  const showPaidCash = paidCash > 0.009;
  const showPaidClick = paidClick > 0.009;
  const showDue =
    remaining != null && (showPaidTotal || waived > 0.009 || remaining > 0.009);

  /*
    Summa bloki buyurtma tafsiloti bilan BIR XIL komponentdan chiziladi
    (`PricingSummaryList`): xodim kartada ko'rgan «Yakuniy summa» ni
    tafsilotda ham o'sha ko'rinishda topadi. Ilgari bu yerda yalang'och
    matn qatorlari edi va bir xil raqam ikki xil o'qilardi.

    O'lchovi yo'q tirik buyum bo'lsa yakuniy summa ANIQ EMAS — backend
    uni 0 deb yig'adi va qisman raqam «30 000» dek ko'rinardi.
  */
  // Chegirma bo'lsa qisman raqam chalg'itadi — unda avvalgidek «Hali aniq emas».
  const partialTotal =
    pricingIncomplete && !!pendingNames?.length && subtotal > 0 && !percent && !amount;
  const totalLabel = partialTotal
    ? `${formatMoney(subtotal)} + ${pendingNames.join(", ")}`
    : pricingIncomplete
    ? t("orderDetail.pricing.totalPending")
    : Number.isFinite(displayTotal)
      ? formatMoney(displayTotal)
      : "—";

  return (
    <PricingSummaryList>
      {showBreakdown ? (
        <PricingSummaryLine
          icon={Receipt}
          label={t("orderDetail.fields.subtotal")}
          value={formatMoney(subtotal)}
        />
      ) : null}
      {showBreakdown && percent > 0 ? (
        <PricingSummaryLine
          icon={Percent}
          label={t(
            percentBase < subtotal - 0.5
              ? "orderDetail.discount.percentWash"
              : "orderDetail.discount.percent",
            { value: String(percent) },
          )}
          value={
            percentDeduction > 0.009 ? `−${formatMoney(percentDeduction)}` : "—"
          }
          labelClassName="text-emerald-700 dark:text-emerald-400"
          valueClassName="text-emerald-700 dark:text-emerald-400"
        />
      ) : null}
      {showBreakdown && amount > 0 ? (
        <PricingSummaryLine
          icon={TicketPercent}
          label={t("orderDetail.discount.amount", {
            amount: formatMoney(amount),
          })}
          value={`−${formatMoney(
            amountDeduction > 0.009 ? amountDeduction : amount,
          )}`}
          labelClassName="text-emerald-700 dark:text-emerald-400"
          valueClassName="text-emerald-700 dark:text-emerald-400"
        />
      ) : null}
      <PricingSummaryLine
        icon={Wallet}
        label={t(partialTotal ? "tasks.pickup.costAll" : "orderDetail.fields.totalAmount")}
        value={totalLabel}
        strong
        valueClassName={
          pricingIncomplete && !partialTotal
            ? "text-muted-foreground font-medium text-sm"
            : undefined
        }
      />
      {partialTotal ? (
        <p className="px-3 pb-1 text-xs text-muted-foreground">
          {t("tasks.pickup.partialTotalHint")}
        </p>
      ) : null}
      {showPaidTotal ? (
        <PricingSummaryLine
          icon={CheckCircle2}
          label={t("tasks.driver.paidTotalLabel")}
          value={`−${formatMoney(paid)}`}
          labelClassName="text-sky-700 dark:text-sky-400"
          valueClassName="text-sky-700 dark:text-sky-400"
        />
      ) : null}
      {showPaidCash ? (
        <PricingSummaryLine
          icon={Banknote}
          label={t("tasks.driver.paidCashLabel")}
          value={`−${formatMoney(paidCash)}`}
          labelClassName="text-sky-700 dark:text-sky-400"
          valueClassName="text-sky-700 dark:text-sky-400"
        />
      ) : null}
      {showPaidClick ? (
        <PricingSummaryLine
          icon={Smartphone}
          label={t("tasks.driver.paidClickLabel")}
          value={`−${formatMoney(paidClick)}`}
          labelClassName="text-sky-700 dark:text-sky-400"
          valueClassName="text-sky-700 dark:text-sky-400"
        />
      ) : null}
      {waived > 0.009 ? (
        <PricingSummaryLine
          icon={Gift}
          label={t("common.fields.waived")}
          value={`−${formatMoney(waived)}`}
        />
      ) : null}
      {showDue && remaining != null ? (
        <PricingSummaryLine
          icon={AlertCircle}
          label={t("tasks.driver.amountDue")}
          value={formatMoney(remaining)}
          labelClassName="text-amber-700 dark:text-amber-400"
          valueClassName="font-semibold text-amber-600"
        />
      ) : null}
    </PricingSummaryList>
  );
}

/** Sexga qabul kartasidagi buyumlar jadvali (nuqson/qayta yuvish dalili bilan). */
export function IntakeItemsSummary({
  items,
  title,
  rewashCategories,
  servicePriceOverrides,
  renderRowActions,
  footer,
}: {
  items: (TaskCardPricedItem &
    TerminalItemFields & {
      id: string;
      shortId: string;
      itemStatus: string;
      serviceName: string;
      /** Qabul qiluvchi buyumni qaysi bo‘limga eltishi. */
      washLineName?: string | null;
      width?: string | null;
      length?: string | null;
      isRewash?: boolean;
      defectNote?: string | null;
      defectPhotos?: string[];
      rewashReason?: string | null;
      rewashCategory?: string | null;
      rewashExtraCategories?: string[];
      rewashPhotos?: string[];
    })[];
  title: string;
  rewashCategories: Record<string, string>;
  servicePriceOverrides?: ServicePriceOverride[] | null;
  /** Mijoz olib kelganda nuqson tugmasi — haydovchi kartasidagidek. */
  renderRowActions?: (itemId: string) => ReactNode;
  footer?: ReactNode;
}) {
  const { t } = useTranslation();

  if (!items.length) return null;

  const hasActions = Boolean(renderRowActions);
  const showEvidenceCol = items.some((item) => {
    const hasDefect = (item.defectPhotos?.length ?? 0) > 0 || !!item.defectNote;
    const hasRewash =
      !!item.isRewash &&
      ((item.rewashPhotos?.length ?? 0) > 0 ||
        !!item.rewashCategory ||
        !!item.rewashReason);
    return hasDefect || hasRewash;
  });

  const rows = items.map((item) => {
    const service = taskItemPricedService(item);
    const pending = service
      ? isPricePending({ area: item.area, quantity: item.quantity }, service)
      : false;
    return {
      item,
      service,
      pending,
      measure: formatItemMeasure(item, t),
      lineTotal: readyItemLineTotal(item, servicePriceOverrides),
      hasDefect: (item.defectPhotos?.length ?? 0) > 0 || !!item.defectNote,
      hasRewash:
        !!item.isRewash &&
        ((item.rewashPhotos?.length ?? 0) > 0 ||
          !!item.rewashCategory ||
          !!item.rewashReason),
      // Buyurtmadan chiqib ketgan buyum (kelmadi / bekor qilindi) —
      // qatordan YO'QOLMAYDI, aks holda belgilagan odam «hech narsa
      // bo'lmadi» deb o'ylardi. Aksincha: ko'zga tashlanib turadi.
      removed: isTerminalItemStatus(item.itemStatus),
    };
  });

  const evidenceOf = ({
    item,
    hasDefect,
    hasRewash,
  }: (typeof rows)[number]) =>
    hasDefect || hasRewash ? (
      <div className="space-y-2">
        {hasDefect ? (
          <DefectView
            variant="cell"
            photos={item.defectPhotos}
            note={item.defectNote}
          />
        ) : null}
        {hasRewash ? (
          <DefectView
            variant="cell"
            photos={item.rewashPhotos}
            note={formatRewashDisplay(rewashCategories, {
              category: item.rewashCategory,
              extraCategories: item.rewashExtraCategories,
              note: item.rewashReason,
            })}
            title={t("tasks.queue.rewashReasonTitle")}
          />
        ) : null}
      </div>
    ) : null;

  return (
    <div className="space-y-3">
      {/* Son TIRIK buyumlar bo'yicha: «kelmadi» deb belgilangani
          sexga kelmagan, uni sanash yolg'on raqam berardi. */}
      <TaskCardItemsTitle title={title} count={liveItems(items).length} />
      <TaskItemMobileList>
        {rows.map((row) => (
          <TaskItemMobileRow
            key={row.item.id}
            item={row.item}
            removed={row.removed}
            measure={row.measure}
            price={
              <ItemPriceDisplay
                item={{
                  serviceId: row.item.serviceId,
                  unitPrice: row.item.unitPrice,
                  area: row.item.area,
                  quantity: row.item.quantity,
                  addonShift: row.item.addonShift,
                }}
              works={row.item.works}
                service={row.service}
                overrides={servicePriceOverrides}
                pending={row.pending}
              />
            }
            total={
              <TerminalItemLineTotal
                amount={row.lineTotal}
                pending={row.pending}
                unitType={row.item.unitType}
                removed={row.removed}
              />
            }
            actions={renderRowActions?.(row.item.id)}
            evidence={evidenceOf(row)}
          />
        ))}
      </TaskItemMobileList>
      <div className="hidden sm:block">
      <Table inset className="min-w-lg">
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            <TableHead>
              <TableHeadLabel icon={Hash}>
                {t("common.fields.id")}
              </TableHeadLabel>
            </TableHead>
            <TableHead>
              <TableHeadLabel icon={Layers}>
                {t("common.fields.service")}
              </TableHeadLabel>
            </TableHead>
            <TableHead>
              <TableHeadLabel icon={Ruler}>
                {t("createOrder.fields.measure")}
              </TableHeadLabel>
            </TableHead>
            <TableHead>
              <TableHeadLabel icon={Tag}>
                {t("orderDetail.fields.unitPrice")}
              </TableHeadLabel>
            </TableHead>
            <TableHead className="text-right">
              <TableHeadLabel icon={Coins} align="end">
                {t("orderDetail.fields.lineTotal")}
              </TableHeadLabel>
            </TableHead>
            {hasActions ? <TableHead /> : null}
            {showEvidenceCol ? (
              <TableHead>
                <TableHeadLabel icon={Camera}>
                  {t("orderDetail.fields.evidence")}
                </TableHeadLabel>
              </TableHead>
            ) : null}
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((row) => {
            const { item, service, pending, measure, lineTotal, removed } = row;
            return (
              <TableRow
                key={item.id}
                className={cn(
                  removed && "bg-destructive/5 text-muted-foreground",
                )}
              >
                <TableCell className="whitespace-nowrap font-mono text-xs font-semibold text-primary">
                  {formatShortId(item.shortId)}
                </TableCell>
                <TableCell className="whitespace-nowrap">
                  <div className="space-y-1">
                    <span className="inline-flex items-center gap-2">
                      <Package
                        className="size-3.5 shrink-0 text-muted-foreground"
                        aria-hidden
                      />
                      <span className={cn(removed && "line-through")}>
                        {item.serviceName}
                      </span>
                    </span>
                    {item.washLineName && !removed ? (
                      <p className="pl-5.5 text-xs text-muted-foreground">
                        {t("tasks.fields.washLine", { name: item.washLineName })}
                      </p>
                    ) : null}
                    <TerminalItemBadge item={item} />
                    <TerminalItemNote item={item} className="max-w-[20rem]" />
                  </div>
                </TableCell>
                <TableCell className="whitespace-nowrap">
                  <span className="inline-flex items-center gap-2 text-muted-foreground">
                    <MeasureGlyph unitType={item.unitType} />
                    {measure}
                  </span>
                </TableCell>
                <TableCell className="whitespace-nowrap">
                  <ItemPriceDisplay
                    item={{
                      serviceId: item.serviceId,
                      unitPrice: item.unitPrice,
                      area: item.area,
                      quantity: item.quantity,
                      addonShift: item.addonShift,
                    }}
                  works={item.works}
                    service={service}
                    overrides={servicePriceOverrides}
                    pending={pending}
                  />
                </TableCell>
                <TableCell className="whitespace-nowrap text-right">
                  <TerminalItemLineTotal
                    amount={lineTotal}
                    pending={pending}
                    unitType={item.unitType}
                    removed={removed}
                  />
                </TableCell>
                {hasActions ? (
                  <TableCell className="whitespace-nowrap">
                    {renderRowActions?.(item.id)}
                  </TableCell>
                ) : null}
                {showEvidenceCol ? (
                  <TableCell className="align-top">
                    {evidenceOf(row) ?? (
                      <span className="text-muted-foreground/50">—</span>
                    )}
                  </TableCell>
                ) : null}
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
      </div>
      {footer}
    </div>
  );
}

function TaskItemMobileList({ children }: { children: ReactNode }) {
  return (
    <ul className="divide-y divide-border/60 overflow-hidden rounded-xl border border-border/60 sm:hidden">
      {children}
    </ul>
  );
}

/**
 * Telefondagi buyum qatori: chapda kod va xizmat, ostida o'lcham × narx,
 * o'ngda summa. Jadvaldagi ustunlar BIR XIL — faqat joylashuv boshqa.
 */
function TaskItemMobileRow({
  item,
  removed,
  measure,
  price,
  total,
  meta,
  actions,
  evidence,
}: {
  item: TerminalItemFields & {
    shortId: string;
    serviceName: string;
    itemStatus: string;
    unitType?: string | null;
  };
  removed: boolean;
  measure: ReactNode;
  price: ReactNode;
  total: ReactNode;
  meta?: ReactNode;
  actions?: ReactNode;
  evidence?: ReactNode;
}) {
  return (
    <li
      className={cn(
        "space-y-1.5 px-3 py-2.5",
        removed && "bg-destructive/5 text-muted-foreground",
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <p className="flex items-baseline gap-2">
            <span className="shrink-0 font-mono text-xs font-semibold text-primary">
              {formatShortId(item.shortId)}
            </span>
            <span
              className={cn(
                "min-w-0 text-sm font-medium",
                removed && "line-through",
              )}
            >
              {item.serviceName}
            </span>
          </p>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-muted-foreground">
            <span className="inline-flex items-center gap-1.5">
              <MeasureGlyph unitType={item.unitType} />
              {measure}
            </span>
            <span aria-hidden>×</span>
            {price}
          </div>
        </div>
        <div className="shrink-0 text-right text-sm font-semibold tabular-nums">
          {total}
        </div>
      </div>
      <TerminalItemBadge item={item} />
      <TerminalItemNote item={item} />
      {meta ? <p className="text-xs text-muted-foreground">{meta}</p> : null}
      {actions || evidence ? (
        <div className="flex flex-wrap items-center gap-2">
          {actions}
          {evidence}
        </div>
      ) : null}
    </li>
  );
}

export function TaskCardPhoneRow({
  phone,
  className,
}: {
  phone?: string | null;
  className?: string;
}) {
  const { t } = useTranslation();
  const formatted = formatPhoneOrDash(phone);
  if (formatted === "—") return null;
  const tel = normalizePhone(phone ?? "");

  return (
    <div
      className={cn(
        "flex items-center gap-3 rounded-xl border border-border/60 bg-muted/20 px-3 py-2.5",
        className,
      )}
    >
      <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-emerald-100 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300">
        <Phone className="size-4" />
      </div>
      <div className="min-w-0 flex-1">
        <p className="text-xs text-muted-foreground">
          {t("common.fields.phone")}
        </p>
        {tel ? (
          <a
            href={`tel:${tel}`}
            className="text-sm font-semibold text-primary hover:underline"
          >
            {formatted}
          </a>
        ) : (
          <p className="text-sm font-semibold">{formatted}</p>
        )}
      </div>
    </div>
  );
}

export function DriverAssignmentHint({
  task,
  phase,
}: {
  task: DriverTask;
  phase: "pickup" | "delivery";
}) {
  const { t } = useTranslation();

  type HintKind = "pool" | "mine" | "other";
  let kind: HintKind | null = null;

  if (phase === "pickup" && task.status === "pending") {
    kind = task.isAssignedToMe ? "mine" : task.driverId ? "other" : "pool";
  } else if (phase === "delivery" && task.status === "ready_for_delivery") {
    kind = task.isAssignedToMe
      ? "mine"
      : task.deliveryDriverId
        ? "other"
        : "pool";
  }

  if (!kind) return null;

  const config: Record<
    HintKind,
    { Icon: LucideIcon; box: string; icon: string; text: string }
  > = {
    pool: {
      Icon: Users,
      box: "border-sky-200 bg-sky-50 text-sky-900 dark:border-sky-800/50 dark:bg-sky-950/40 dark:text-sky-100",
      icon: "text-sky-600 dark:text-sky-300",
      text: t("tasks.driver.openPool"),
    },
    mine: {
      Icon: UserCheck,
      box: "border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-800/50 dark:bg-emerald-950/40 dark:text-emerald-100",
      icon: "text-emerald-600 dark:text-emerald-300",
      text: t("tasks.driver.assignedToMe"),
    },
    other: {
      Icon: UserRound,
      box: "border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-800/50 dark:bg-amber-950/40 dark:text-amber-100",
      icon: "text-amber-600 dark:text-amber-300",
      text: t("tasks.driver.assignedOther"),
    },
  };

  const { Icon, box, icon, text } = config[kind];

  return (
    <div
      className={cn(
        "flex items-start gap-2.5 rounded-xl border px-3 py-2.5 text-sm",
        box,
      )}
    >
      <Icon className={cn("mt-0.5 size-4 shrink-0", icon)} />
      <p className="font-medium leading-snug">
        {text}
        {/* Kim bergani — «Qaytarish» shundan farq qiladi (dispetcher
            biriktirganini faqat so'rov bilan). */}
        {kind === "mine" && assignSourceKey(task.assignSource) ? (
          <span className="font-normal opacity-80"> · {t(assignSourceKey(task.assignSource)!)}</span>
        ) : null}
      </p>
    </div>
  );
}

export function DeliveredBanner({
  pendingCashAmount = 0,
  pendingClickAmount = 0,
  debtRemaining = 0,
}: {
  pendingCashAmount?: number;
  pendingClickAmount?: number;
  /** Mijozning qolgan qarzi (haydovchiga aloqasi yo'q — faqat ma'lumot uchun). */
  debtRemaining?: number;
}) {
  const { t } = useTranslation();
  const hasPending = pendingCashAmount > 0 || pendingClickAmount > 0;

  // 1) Kassada tasdiq kutayotgan to'lovlar (naqd, Click — alohida).
  // Bu haydovchi majburiyati; pastda haqiqiy mijoz qarzi bo'lsa — alohida ko'rsatiladi.
  if (hasPending) {
    return (
      <InfoCallout
        tone="warning"
        title={t("tasks.driver.deliveredPendingTitle")}
      >
        <PendingPaymentBannerLines
          amounts={{
            cash: pendingCashAmount,
            click: pendingClickAmount,
          }}
        />
        <p>{t("tasks.driver.deliveredPendingHint")}</p>
        {debtRemaining > 0 && (
          <p>
            {t("tasks.driver.deliveredDebtDesc", {
              amount: formatMoney(String(debtRemaining)),
            })}
          </p>
        )}
      </InfoCallout>
    );
  }

  // 2) Haydovchi vazifasi tugadi, lekin mijoz qarzi qolgan.
  if (debtRemaining > 0) {
    return (
      <InfoCallout
        tone="info"
        icon={CheckCircle2}
        title={t("tasks.driver.deliveredDebtTitle")}
      >
        {t("tasks.driver.deliveredDebtDesc", {
          amount: formatMoney(String(debtRemaining)),
        })}
      </InfoCallout>
    );
  }

  // 3) Hammasi tasdiqlangan va qarz yo'q.
  return (
    <div className="flex items-start gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-900 dark:border-emerald-800/50 dark:bg-emerald-950/40 dark:text-emerald-100">
      <CheckCircle2 className="mt-0.5 size-4 shrink-0" />
      <div>
        <p className="font-medium">{t("tasks.driver.deliveredPaidTitle")}</p>
        <p className="text-emerald-700 dark:text-emerald-300">
          {t("tasks.driver.deliveredPaidDesc")}
        </p>
      </div>
    </div>
  );
}

/** Saqlangan olib-kelish buyumi qatori — nuqson o‘ngda, bosilsa galereya. */
export function PickupItemRow({
  item,
  onEvidence,
}: {
  item: DriverTaskItem;
  onEvidence?: () => void;
}) {
  const { t } = useTranslation();
  const hasEvidence = (item.defectPhotos?.length ?? 0) > 0 || !!item.defectNote;
  const measure = pickupItemMeasure(item);
  return (
    <div className="flex flex-col gap-2 px-3 py-2.5 sm:flex-row sm:items-center sm:gap-3">
      <span className="shrink-0 whitespace-nowrap rounded-md border border-border/60 bg-muted/40 px-2 py-0.5 font-mono text-xs font-semibold text-muted-foreground">
        {formatShortId(item.shortId)}
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium">
          {item.serviceName || "—"}
        </p>
        {measure && <p className="text-xs text-muted-foreground">{measure}</p>}
      </div>
      {hasEvidence ? (
        <DefectView
          variant="link"
          className="sm:ml-auto"
          photos={item.defectPhotos}
          note={item.defectNote}
        />
      ) : null}
      {onEvidence ? (
        <Button
          size="sm"
          variant={hasEvidence ? "secondary" : "outline"}
          className="w-full shrink-0 sm:w-auto"
          onClick={onEvidence}
        >
          {hasEvidence ? (
            <TriangleAlert className="size-3.5 text-amber-600" />
          ) : (
            <Camera className="size-3.5" />
          )}
          {hasEvidence
            ? t("orderDetail.correction.editDefect")
            : t("tasks.driver.addDefect")}
        </Button>
      ) : null}
    </div>
  );
}

type LocationFormValues = {
  address: string;
  locationLat: number | undefined;
  locationLng: number | undefined;
};

export function DriverLocationDialog({
  open,
  onOpenChange,
  customerId,
  orderId,
  serviceAddressOverride = false,
  defaultAddress,
  defaultLat,
  defaultLng,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  customerId: string;
  /** Buyurtma o‘z manziliga ega bo‘lsa — pin kartaga emas, shu yerga. */
  orderId?: string;
  serviceAddressOverride?: boolean;
  defaultAddress: string;
  defaultLat?: number;
  defaultLng?: number;
}) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const updateCustomer = useUpdateCustomerLocation(customerId);
  const updateOrder = useUpdateOrderServiceLocation(orderId ?? "");
  // Vazifa kartasidan — pin shu buyurtmaga yoziladi (keyin ro‘yxat
  // shu buyurtma pinini ko‘radi). Override bo‘lmasa mijoz kartasi ham.
  const useOrderTarget = Boolean(orderId);
  const [customerSyncPending, setCustomerSyncPending] = useState(false);
  const updatePending =
    updateOrder.isPending ||
    updateCustomer.isPending ||
    customerSyncPending;

  const locationForm = useForm<LocationFormValues>({
    defaultValues: {
      address: defaultAddress,
      locationLat: defaultLat,
      locationLng: defaultLng,
    },
  });

  const handleOpen = useCallback(
    (nextOpen: boolean) => {
      if (nextOpen) {
        locationForm.reset({
          address: defaultAddress,
          locationLat: defaultLat,
          locationLng: defaultLng,
        });
      }
      onOpenChange(nextOpen);
    },
    [locationForm, onOpenChange, defaultAddress, defaultLat, defaultLng],
  );

  const onSubmit = (data: LocationFormValues) => {
    if (
      data.locationLat == null ||
      data.locationLng == null ||
      !Number.isFinite(data.locationLat) ||
      !Number.isFinite(data.locationLng)
    ) {
      appToast.error(t("customers.location.pinRequiredToSave"));
      return;
    }
    const payload = {
      address: data.address?.trim() || undefined,
      locationLat: data.locationLat,
      locationLng: data.locationLng,
    };
    const close = () => onOpenChange(false);
    if (useOrderTarget) {
      updateOrder.mutate(payload, {
        onSuccess: () => {
          // Override yo‘q — kartani ham yangila (keyingi buyurtmalar).
          // Hook orqali emas: ikkinchi «saqlandi» toast chiqmasin.
          if (!serviceAddressOverride) {
            setCustomerSyncPending(true);
            void customersApi
              .updateLocation(customerId, payload)
              .catch(() => undefined)
              .finally(() => {
                void queryClient.invalidateQueries({
                  queryKey: queryKeys.customers.all,
                });
                void queryClient.invalidateQueries({
                  queryKey: queryKeys.customers.detail(customerId),
                });
                setCustomerSyncPending(false);
                close();
              });
            return;
          }
          close();
        },
      });
      return;
    }
    updateCustomer.mutate(payload, { onSuccess: close });
  };

  return (
    <Dialog open={open} onOpenChange={handleOpen}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>
            {/* Buyurtmaning O'Z manzili bo'lsagina «faqat shu buyurtma»;
                aks holda nuqta mijoz kartasiga ham yoziladi (`onSubmit`). */}
            {useOrderTarget && serviceAddressOverride
              ? t("tasks.driver.updateOrderLocationTitle")
              : t("tasks.driver.updateLocationTitle")}
          </DialogTitle>
          <DialogDescription>
            {useOrderTarget && serviceAddressOverride
              ? t("tasks.driver.updateOrderLocationDesc")
              : t("tasks.driver.updateLocationDesc")}
          </DialogDescription>
        </DialogHeader>
        <FormProvider {...locationForm}>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void locationForm.handleSubmit(onSubmit)();
            }}
            className="flex min-h-0 flex-1 flex-col gap-4"
          >
            <DialogBody className="space-y-4">
              <div>
                <label className="mb-1 block text-xs font-medium text-muted-foreground">
                  {t("common.fields.address")}
                </label>
                <Input
                  {...locationForm.register("address")}
                  placeholder={t("common.fields.address")}
                />
              </div>
              {/* Haydovchi mijoz eshigida — eng aniq nuqta uning o'z joyi.
                  Xarita «Buyurtma ochish» bilan bir xil oyna (markazdagi nuqta). */}
              <DriverPinField
                hereLabel={t("tasks.driver.markHere")}
                hereHint={t("tasks.driver.markHereHint")}
                // Tracker ixtiyoriy: yo'q / jim / mashinasiz — `null`, telefon qoladi.
                vehiclePosition={() =>
                  driverTrackingApi.vehiclePosition().catch(() => null)
                }
              />
            </DialogBody>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => onOpenChange(false)}
              >
                {t("common.actions.cancel")}
              </Button>
              <Button type="submit" disabled={updatePending}>
                {t("common.actions.save")}
              </Button>
            </DialogFooter>
          </form>
        </FormProvider>
      </DialogContent>
    </Dialog>
  );
}

/** Vazifa kartasidagi forma/amal bloki — sarlavha va tartibli maydonlar. */
export function TaskCardActionPanel({
  title,
  description,
  children,
  collapsibleOnMobile = false,
  forceOpen = false,
}: {
  title: string;
  description?: string;
  children?: React.ReactNode;
  /**
   * Telefonda forma YIG'IQ turadi, sarlavha bosilsa ochiladi; kompyuterda doim
   * ochiq. Odatda qiymatlar to'g'ri keladi (qabuldagi o'lcham, katalog narxi)
   * va ochiq forma asosiy tugmani ikki ekran pastga surib yuborardi
   * (foydalanuvchi ko'rsatgan). Hech narsa olib tashlanmaydi.
   */
  collapsibleOnMobile?: boolean;
  /** Tuzatish SHART bo'lsa (o'lcham yo'q, narx xato) — telefonda ham ochiq. */
  forceOpen?: boolean;
}) {
  const hasBody = Children.toArray(children).some(Boolean);
  const [open, setOpen] = useState(false);
  const collapsible = collapsibleOnMobile && hasBody;
  const shown = !collapsible || open || forceOpen;

  const head = (
    <>
      <p className="text-sm font-semibold leading-snug text-foreground">
        {title}
      </p>
      {description ? (
        <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
          {description}
        </p>
      ) : null}
    </>
  );

  return (
    <div className="overflow-hidden rounded-xl border border-border/80 bg-card shadow-sm">
      {collapsible && !forceOpen ? (
        <button
          type="button"
          aria-expanded={open}
          onClick={() => setOpen((v) => !v)}
          className={cn(
            "flex w-full items-start gap-3 bg-muted/20 px-4 py-3 text-left sm:pointer-events-none",
            hasBody && "sm:border-b sm:border-border/50",
            open && "border-b border-border/50",
          )}
        >
          <span className="min-w-0 flex-1">{head}</span>
          <ChevronDown
            className={cn(
              "mt-0.5 size-4 shrink-0 text-muted-foreground transition-transform sm:hidden",
              open && "rotate-180",
            )}
          />
        </button>
      ) : (
        <div
          className={cn(
            "bg-muted/20 px-4 py-3",
            hasBody && "border-b border-border/50",
          )}
        >
          {head}
        </div>
      )}
      {hasBody ? (
        <div className={cn("space-y-4 p-4", !shown && "max-sm:hidden")}>
          {children}
        </div>
      ) : null}
    </div>
  );
}

/** Forma maydoni — yorliq va kiritish maydoni. */
export function TaskCardFormField({
  label,
  hint,
  children,
  className,
}: {
  label: string;
  hint?: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("space-y-1.5", className)}>
      <label className="block text-xs font-medium text-muted-foreground">
        {label}
      </label>
      {children}
      {hint ? (
        <p className="text-xs leading-relaxed text-muted-foreground">{hint}</p>
      ) : null}
    </div>
  );
}

/** Eni × bo'yi — yuvish/qabul kartalarida o'lcham kiritish. */
export function TaskCardDimensionRow({
  widthLabel,
  lengthLabel,
  width,
  length,
  onWidthChange,
  onLengthChange,
  preview,
}: {
  widthLabel: string;
  lengthLabel: string;
  width: string;
  length: string;
  onWidthChange: (value: string) => void;
  onLengthChange: (value: string) => void;
  preview?: React.ReactNode;
}) {
  return (
    <div className="space-y-2">
      <div className="flex items-end gap-2">
        <TaskCardFormField label={widthLabel} className="min-w-0 flex-1">
          <MoneyInput
            value={width}
            onChange={onWidthChange}
            className="h-10 w-full"
          />
        </TaskCardFormField>
        <span
          className="flex h-10 shrink-0 items-center text-base font-medium text-muted-foreground"
          aria-hidden
        >
          ×
        </span>
        <TaskCardFormField label={lengthLabel} className="min-w-0 flex-1">
          <MoneyInput
            value={length}
            onChange={onLengthChange}
            className="h-10 w-full"
          />
        </TaskCardFormField>
      </div>
      {preview ? (
        <p className="rounded-lg bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
          {preview}
        </p>
      ) : null}
    </div>
  );
}

/** Ichki ogohlantirish — kutilayotgan so'rovlar va hokazo. */
export function TaskCardNotice({
  title,
  children,
}: {
  title?: string;
  children: React.ReactNode;
}) {
  return (
    <InfoCallout tone="warning" title={title}>
      {children}
    </InfoCallout>
  );
}
