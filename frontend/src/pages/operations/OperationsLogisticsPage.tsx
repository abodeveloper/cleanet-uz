import { useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Truck,
  Package,
  RefreshCw,
  CircleDashed,
  MapPin,
  Phone,
  UserPlus,
  Replace,
  Clock3,
  List,
  Map as MapIcon,
  Car,
  ChevronDown,
  Check,
} from "lucide-react";
import {
  PageHeader,
  LoadingState,
  EmptyState,
  ErrorAlert,
  segmentTabsShell,
  segmentTabsList,
  segmentTabsTrigger,
} from "@/components/common";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { DriversMap } from "@/components/operations/DriversMap";
import { AttendanceVerdictCard } from "@/components/attendance/AttendanceVerdictCard";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  driverPresenceLabel,
  logisticsVerdict,
  useLogisticsOps,
  type LogisticsDriver,
  type LogisticsOrderCard,
  type OpsUrgency,
} from "@/modules/operations";
import { formatTimeOf } from "@/modules/attendance";
import { ordersApi } from "@/modules/orders/api/orders.api";
import { appToast, getErrorMessage } from "@/lib/app-toast";
import { cn } from "@/lib/utils";
import { useTranslation, useFormatDate } from "@/i18n";
import { OrderBadges } from "@/pages/tasks/taskCardParts";
import { DeadlineBadge } from "@/components/orders/DeadlineBadge";

const L = "operations.logistics";

function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] ?? ""}${parts[1][0] ?? ""}`.toUpperCase();
}

function urgencyAccent(u: OpsUrgency) {
  if (u === "overdue") return "border-l-red-500";
  if (u === "today") return "border-l-amber-500";
  return "border-l-border";
}

/** Gilam haydovchining qo'lida — mashinada yoki yo'lda. */
function isOnHand(order: LogisticsOrderCard) {
  return order.step !== "pool" && order.step !== "assigned";
}

function canAssign(order: LogisticsOrderCard) {
  return order.step === "pool" || order.step === "assigned" || order.orphan === true;
}

function useScheduleLabel() {
  const { t } = useTranslation();
  const { formatDateTime } = useFormatDate();

  return (iso: string | null, urgency: OpsUrgency): string | null => {
    if (!iso) return null;
    if (urgency === "overdue") {
      const hours = Math.max(
        1,
        Math.round((Date.now() - new Date(iso).getTime()) / 3_600_000),
      );
      if (hours >= 48) {
        return t(`${L}.overdueByDays`, { count: Math.round(hours / 24) });
      }
      return t(`${L}.overdueByHours`, { count: hours });
    }
    return formatDateTime(iso);
  };
}

/** Buyurtma qaysi qadamda — haydovchi ekranidagi so'z bilan. */
function useStepLabel() {
  const { t } = useTranslation();
  return (order: LogisticsOrderCard) =>
    order.step === "pool"
      ? t("operations.stage.pool")
      : t(`${L}.step.${order.phase}.${order.step}`);
}

/**
 * Haydovchi tanlash — avval BUGUN ishdagilar (yuklamasi bilan), keyin ishda
 * bo'lmaganlar. Ishda bo'lmagan yashirilmaydi: operator uni chaqirishi
 * mumkin, lekin tanlovda ular ajralib turadi.
 */
function AssignDriverDialog({
  target,
  drivers,
  onClose,
}: {
  target: LogisticsOrderCard | null;
  drivers: LogisticsDriver[];
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const [driverId, setDriverId] = useState("");
  const queryClient = useQueryClient();

  const close = () => {
    onClose();
    setDriverId("");
  };
  const phase = target?.phase ?? "pickup";
  const isReassign = !!target && target.step !== "pool";
  const working = drivers.filter((d) => d.presence === "working");
  const absent = drivers.filter((d) => d.presence !== "working");

  const assign = useMutation({
    mutationFn: async () => {
      if (!target || !driverId) return;
      if (phase === "pickup") {
        return ordersApi.assignPickupDriver(target.id, driverId);
      }
      return ordersApi.assignDeliveryDriver(target.id, {
        deliveryDriverId: driverId,
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["operations"] });
      queryClient.invalidateQueries({ queryKey: ["orders"] });
      appToast.success(
        phase === "pickup"
          ? "toast.orders.pickupDriverAssigned"
          : "toast.orders.deliveryDriverAssigned",
      );
      close();
    },
    onError: appToast.fromError,
  });

  const row = (d: LogisticsDriver) => {
    const selected = driverId === d.workerId;
    const current = target?.driverId === d.workerId;
    return (
      <button
        key={d.workerId}
        type="button"
        disabled={current}
        onClick={() => setDriverId(d.workerId)}
        className={cn(
          "flex w-full items-center gap-3 rounded-lg border px-3 py-2.5 text-left transition-colors",
          selected
            ? "border-primary bg-primary/5"
            : "border-border hover:bg-muted/50",
          current && "cursor-default opacity-60",
        )}
      >
        <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-semibold">
          {initials(d.workerName)}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-medium">{d.workerName}</span>
          <span className="block truncate text-xs text-muted-foreground">
            {[
              d.totalActive > 0
                ? t(`${L}.activeOrdersShort`, { count: d.totalActive })
                : d.presence === "working"
                  ? t(`${L}.presence.idle`)
                  : null,
              d.vehicle?.name ?? null,
            ]
              .filter(Boolean)
              .join(" · ")}
          </span>
        </span>
        {current ? (
          <Badge variant="muted" className="text-[10px]">
            {t(`${L}.assignCurrent`)}
          </Badge>
        ) : selected ? (
          <Check className="size-4 text-primary" />
        ) : null}
      </button>
    );
  };

  return (
    <Dialog open={!!target} onOpenChange={(v) => !v && close()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>
            {isReassign
              ? t(`${L}.reassignTitle`)
              : phase === "pickup"
                ? t(`${L}.assignPickup`)
                : t(`${L}.assignDelivery`)}
          </DialogTitle>
        </DialogHeader>
        <DialogBody className="space-y-4">
          {target ? (
            <p className="text-sm text-muted-foreground">
              {t("operations.orderNum", { number: target.orderNumber })}
              {" · "}
              {target.customerName}
            </p>
          ) : null}
          <div className="space-y-1.5">
            <p className="text-xs font-medium text-muted-foreground">
              {t(`${L}.workingSection`)}
            </p>
            {working.length ? (
              working.map(row)
            ) : (
              <p className="text-sm text-muted-foreground">
                {t(`${L}.noneWorkingYet`)}
              </p>
            )}
          </div>
          {absent.length ? (
            <div className="space-y-1.5">
              <p className="text-xs font-medium text-muted-foreground">
                {t(`${L}.offSection`)}
                <span className="font-normal"> — {t(`${L}.assignOffHint`)}</span>
              </p>
              {absent.map(row)}
            </div>
          ) : null}
        </DialogBody>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={close}>
            {t("common.actions.cancel")}
          </Button>
          <Button
            type="button"
            disabled={!driverId || assign.isPending}
            onClick={() => assign.mutate()}
          >
            {assign.isPending
              ? t("common.actions.saving")
              : isReassign
                ? t(`${L}.reassignSubmit`)
                : t(`${L}.assignSubmit`)}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function OrderChip({
  order,
  onAssign,
}: {
  order: LogisticsOrderCard;
  onAssign: (order: LogisticsOrderCard) => void;
}) {
  const { t } = useTranslation();
  const scheduleLabel = useScheduleLabel();
  const stepLabel = useStepLabel();
  const when = scheduleLabel(order.scheduledAt, order.urgency);
  const isReassign = order.step !== "pool";

  return (
    <div
      className={cn(
        "overflow-hidden rounded-xl border border-border bg-card shadow-sm",
        "border-l-[3px]",
        urgencyAccent(order.urgency),
      )}
    >
      <div className="space-y-2 px-3 py-2.5">
        <div className="flex flex-wrap items-center gap-1.5">
          <Link
            to={`/orders/${order.id}`}
            className="text-sm font-semibold tabular-nums tracking-tight text-foreground hover:underline"
          >
            {t("operations.orderNum", { number: order.orderNumber })}
          </Link>
          <OrderBadges
            orderType={order.orderType}
            isUrgent={order.isUrgent}
            reason={order.urgentReason}
          />
          <DeadlineBadge urgency={order.urgency} />
          <Badge
            variant="outline"
            className={cn(
              "text-[10px]",
              order.phase === "pickup"
                ? "border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-100"
                : "border-violet-300 bg-violet-50 text-violet-900 dark:border-violet-800 dark:bg-violet-950/40 dark:text-violet-100",
            )}
          >
            {order.phase === "pickup"
              ? t(`${L}.phasePickup`)
              : t(`${L}.phaseDelivery`)}
          </Badge>
          {order.step !== "pool" ? (
            <Badge
              variant="muted"
              className={cn(
                "text-[10px]",
                isOnHand(order)
                  ? "bg-sky-100 text-sky-800 dark:bg-sky-950/50 dark:text-sky-200"
                  : "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200",
              )}
            >
              {stepLabel(order)}
            </Badge>
          ) : null}
          {order.orphan ? (
            <Badge variant="danger" className="text-[10px]">
              {t(`${L}.orphanBadge`)}
            </Badge>
          ) : null}
        </div>

        <p className="truncate text-sm font-medium text-foreground">
          {order.customerName}
        </p>

        {when ? (
          <p
            className={cn(
              "inline-flex max-w-full items-center gap-1.5 rounded-md px-2 py-1 text-[11px] font-medium",
              order.urgency === "overdue"
                ? "bg-red-100 text-red-800 dark:bg-red-950/60 dark:text-red-200"
                : order.urgency === "today"
                  ? "bg-amber-100 text-amber-900 dark:bg-amber-950/50 dark:text-amber-100"
                  : "bg-muted text-muted-foreground",
            )}
          >
            <Clock3 className="size-3 shrink-0" />
            <span className="truncate">{when}</span>
          </p>
        ) : null}

        {order.address ? (
          <p className="flex items-start gap-1.5 text-[11px] leading-snug text-muted-foreground">
            <MapPin className="mt-0.5 size-3 shrink-0 opacity-70" />
            <span className="line-clamp-2">{order.address}</span>
          </p>
        ) : null}
      </div>

      {canAssign(order) ? (
        <div className="flex items-center gap-1.5 border-t border-border bg-muted/40 px-2 py-1.5">
          <Button
            type="button"
            size="sm"
            variant="secondary"
            className="h-8 w-full gap-1.5 text-[11px]"
            onClick={() => onAssign(order)}
          >
            {isReassign ? (
              <Replace className="size-3.5" />
            ) : (
              <UserPlus className="size-3.5" />
            )}
            {isReassign ? t(`${L}.reassign`) : t(`${L}.assign`)}
          </Button>
        </div>
      ) : null}
    </div>
  );
}

/** Haydovchining bugungi holati — nimadan bilindi («Keldi: 08:55», «Mashina olgan»). */
function PresenceLine({ driver }: { driver: LogisticsDriver }) {
  const { t } = useTranslation();
  const label = driverPresenceLabel(driver);
  return (
    <span className="text-xs text-muted-foreground">
      {t(label.key, { time: label.time ? formatTimeOf(label.time) : "" })}
    </span>
  );
}

function PresencePill({ driver }: { driver: LogisticsDriver }) {
  const { t } = useTranslation();
  const key =
    driver.presence === "working"
      ? driver.totalActive > 0
        ? "busy"
        : "idle"
      : driver.presence;
  const cls =
    key === "busy"
      ? "bg-sky-100 text-sky-800 dark:bg-sky-950/50 dark:text-sky-200"
      : key === "idle"
        ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200"
        : "bg-muted text-muted-foreground";
  const dot =
    key === "busy"
      ? "bg-sky-500"
      : key === "idle"
        ? "bg-emerald-500"
        : "bg-muted-foreground/50";
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-medium",
        cls,
      )}
    >
      <span className={cn("size-1.5 rounded-full", dot)} />
      {t(`${L}.presence.${key}`)}
    </span>
  );
}

/** Haydovchi ekranidagi bo'limlar bo'yicha sonlar — faqat bo'shmaganlari. */
function StepChips({ driver }: { driver: LogisticsDriver }) {
  const { t } = useTranslation();
  const s = driver.steps;
  const groups = [
    {
      phase: "pickup" as const,
      items: [
        ["assigned", s.pickupAssigned],
        ["en_route", s.pickupEnRoute],
        ["in_van", s.pickupInVan],
        ["handed_over", s.pickupHandedOver],
      ] as const,
    },
    {
      phase: "delivery" as const,
      items: [
        ["assigned", s.deliveryAssigned],
        ["in_van", s.deliveryInVan],
        ["en_route", s.deliveryEnRoute],
        ["returning", s.deliveryReturning],
      ] as const,
    },
  ];
  const rows = groups
    .map((g) => ({ ...g, items: g.items.filter(([, n]) => n > 0) }))
    .filter((g) => g.items.length > 0);
  if (!rows.length) return null;
  return (
    <div className="mt-2 space-y-1">
      {rows.map((g) => (
        <div key={g.phase} className="flex flex-wrap items-center gap-1.5">
          <span
            className={cn(
              "text-[11px] font-medium",
              g.phase === "pickup"
                ? "text-amber-800 dark:text-amber-200"
                : "text-violet-800 dark:text-violet-200",
            )}
          >
            {g.phase === "pickup" ? t(`${L}.phasePickup`) : t(`${L}.phaseDelivery`)}:
          </span>
          {g.items.map(([step, n]) => (
            <span
              key={step}
              className="inline-flex items-center gap-1 rounded-full bg-muted px-2 py-0.5 text-[11px] text-foreground"
            >
              {t(`${L}.step.${g.phase}.${step}`)}
              <span className="font-semibold tabular-nums">{n}</span>
            </span>
          ))}
        </div>
      ))}
    </div>
  );
}

function DriverCard({
  driver,
  onAssign,
}: {
  driver: LogisticsDriver;
  onAssign: (order: LogisticsOrderCard) => void;
}) {
  const { t } = useTranslation();
  const orders = [...driver.pickup.orders, ...driver.delivery.orders];
  const absent = driver.presence !== "working";
  const overdue = driver.overdue > 0;

  return (
    <article
      className={cn(
        "flex flex-col overflow-hidden rounded-2xl border bg-card shadow-sm",
        overdue
          ? "border-red-200/80 dark:border-red-900/50"
          : absent
            ? "border-amber-200/80 dark:border-amber-900/50"
            : "border-border/70",
      )}
    >
      <div className="flex items-start gap-3 border-b border-border/60 px-4 py-3.5">
        <div className="flex size-10 shrink-0 items-center justify-center rounded-full bg-muted text-sm font-semibold text-muted-foreground">
          {initials(driver.workerName)}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <h3 className="truncate text-sm font-semibold leading-tight">
                {driver.workerName}
              </h3>
              <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                <a
                  href={`tel:${driver.phone}`}
                  className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
                >
                  <Phone className="size-3" />
                  {driver.phone}
                </a>
                <PresenceLine driver={driver} />
              </div>
            </div>
            <PresencePill driver={driver} />
          </div>
          {driver.vehicle ? (
            <Link
              to={`/vehicles/${driver.vehicle.id}`}
              className="mt-2 inline-flex items-center gap-1.5 rounded-md bg-muted px-2 py-0.5 text-[11px] text-foreground hover:bg-muted/70"
            >
              <Car className="size-3" />
              {driver.vehicle.name}
              {driver.vehicle.plateNumber ? (
                <span className="text-muted-foreground">
                  · {driver.vehicle.plateNumber}
                </span>
              ) : null}
            </Link>
          ) : null}
          <StepChips driver={driver} />
          {absent && orders.length > 0 ? (
            <p className="mt-2 text-xs font-medium text-amber-800 dark:text-amber-200">
              {t(`${L}.absentHolds`, { count: orders.length })}
            </p>
          ) : null}
        </div>
      </div>

      {orders.length > 0 ? (
        <div className="flex-1 space-y-2 bg-muted/30 px-3 py-3">
          {orders.map((o) => (
            <OrderChip key={`${o.phase}-${o.id}`} order={o} onAssign={onAssign} />
          ))}
        </div>
      ) : null}
    </article>
  );
}

/**
 * Bugun ishda bo'lmaganlar — yig'iq. Qo'lida buyurtmasi borlari to'liq
 * karta bo'lib DOIM ko'rinadi (buyurtma kutib qolmasin), qolganlari bitta
 * yopiq qatorda.
 */
function AbsentDrivers({
  drivers,
  onAssign,
}: {
  drivers: LogisticsDriver[];
  onAssign: (order: LogisticsOrderCard) => void;
}) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  if (!drivers.length) return null;
  const holding = drivers.filter((d) => d.totalActive > 0);
  const rest = drivers.filter((d) => d.totalActive === 0);

  return (
    <section className="space-y-3">
      <h2 className="text-sm font-semibold tracking-tight">
        {t(`${L}.offSection`)}{" "}
        <span className="font-normal text-muted-foreground">({drivers.length})</span>
      </h2>
      {holding.length ? (
        <div className="grid items-start gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {holding.map((d) => (
            <DriverCard key={d.workerId} driver={d} onAssign={onAssign} />
          ))}
        </div>
      ) : null}
      {rest.length ? (
        <div className="overflow-hidden rounded-xl border border-border/70 bg-card">
          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left text-sm"
          >
            <span className="min-w-0 truncate text-muted-foreground">
              {rest.map((d) => d.workerName).join(", ")}
            </span>
            <ChevronDown
              className={cn("size-4 shrink-0 transition-transform", open && "rotate-180")}
            />
          </button>
          {open ? (
            <ul className="divide-y divide-border/60 border-t border-border/60">
              {rest.map((d) => (
                <li key={d.workerId} className="flex items-center gap-3 px-4 py-2.5">
                  <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-semibold text-muted-foreground">
                    {initials(d.workerName)}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">
                      {d.workerName}
                    </span>
                    <PresenceLine driver={d} />
                  </span>
                  <a
                    href={`tel:${d.phone}`}
                    className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
                  >
                    <Phone className="size-3" />
                    {d.phone}
                  </a>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}

function QueuePanel({
  title,
  orders,
  accent,
  icon: Icon,
  onAssign,
}: {
  title: string;
  orders: LogisticsOrderCard[];
  accent: "amber" | "violet";
  icon: typeof CircleDashed;
  onAssign: (order: LogisticsOrderCard) => void;
}) {
  const { t } = useTranslation();
  const iconCls =
    accent === "amber"
      ? "bg-amber-100 text-amber-800 dark:bg-amber-950/50 dark:text-amber-200"
      : "bg-violet-100 text-violet-800 dark:bg-violet-950/50 dark:text-violet-200";

  return (
    <section className="overflow-hidden rounded-2xl border border-border/70 bg-card shadow-sm">
      <div className="flex items-center justify-between gap-3 px-4 pb-2 pt-4">
        <div className="flex min-w-0 items-center gap-3">
          <span
            className={cn(
              "flex size-9 shrink-0 items-center justify-center rounded-xl",
              iconCls,
            )}
          >
            <Icon className="size-4" />
          </span>
          <h3 className="text-sm font-semibold tracking-tight">{title}</h3>
        </div>
        <span className="rounded-full bg-muted px-2.5 py-0.5 text-xs font-semibold tabular-nums">
          {orders.length}
        </span>
      </div>
      <div className="max-h-96 space-y-2 overflow-y-auto px-3 pb-3">
        {orders.length === 0 ? (
          <p className="rounded-xl border border-dashed border-border/70 px-3 py-6 text-center text-sm text-muted-foreground">
            {t(`${L}.queueEmpty`)}
          </p>
        ) : (
          orders.map((o) => <OrderChip key={o.id} order={o} onAssign={onAssign} />)
        )}
      </div>
    </section>
  );
}

/**
 * «Ro'yxat | Xaritada» — mijozlar sahifasidagi naqsh. Haydovchilar haqidagi
 * hamma narsa bitta sahifada: ish yuklamasi ro'yxatda, joyi xaritada.
 * Ko'rinish URL'da (`view=map`).
 */
function LogisticsViewTabs({
  view,
  onChange,
}: {
  view: "list" | "map";
  onChange: (v: string) => void;
}) {
  const { t } = useTranslation();
  return (
    <Tabs value={view} onValueChange={onChange}>
      <div className={segmentTabsShell}>
        <TabsList className={segmentTabsList}>
          <TabsTrigger value="list" className={segmentTabsTrigger}>
            <List className="size-3.5 shrink-0 opacity-70" />
            {t("customers.views.list")}
          </TabsTrigger>
          <TabsTrigger value="map" className={segmentTabsTrigger}>
            <MapIcon className="size-3.5 shrink-0 opacity-70" />
            {t("customers.views.map")}
          </TabsTrigger>
        </TabsList>
      </div>
    </Tabs>
  );
}

export function OperationsLogisticsPage() {
  const { t } = useTranslation();
  const [searchParams, setSearchParams] = useSearchParams();
  const view = searchParams.get("view") === "map" ? "map" : "list";
  const setView = (next: string) =>
    setSearchParams(
      (prev) => {
        const params = new URLSearchParams(prev);
        if (next === "map") params.set("view", "map");
        else params.delete("view");
        return params;
      },
      { replace: true },
    );

  if (view === "map") {
    return (
      <div className="space-y-6">
        <PageHeader
          title={t(`${L}.title`)}
          description={t("driverTracking.description")}
        />
        <LogisticsViewTabs view={view} onChange={setView} />
        <DriversMap />
      </div>
    );
  }
  return (
    <LogisticsListView tabs={<LogisticsViewTabs view={view} onChange={setView} />} />
  );
}

/**
 * Tartib: XULOSA (kim ishda, nima kutyapti) → haydovchi kutayotgan
 * buyurtmalar (operatorning ishi) → bugun ishdagilar → ishda emaslar.
 * Ilgari tepada sakkizta karta turar va hamma faol haydovchi «bo'sh» deb
 * sanalardi — uyda o'tirgani ham.
 */
function LogisticsListView({ tabs }: { tabs: React.ReactNode }) {
  const { t } = useTranslation();
  const { formatDateTime } = useFormatDate();
  const { data, isLoading, isFetching, refetch, error } = useLogisticsOps();
  const [assignTarget, setAssignTarget] = useState<LogisticsOrderCard | null>(null);

  const verdict = useMemo(() => (data ? logisticsVerdict(data) : null), [data]);

  const header = (
    <PageHeader
      title={t(`${L}.title`)}
      description={t(`${L}.description`)}
      meta={
        data ? t(`${L}.refreshedAt`, { time: formatDateTime(data.refreshedAt) }) : null
      }
      action={
        <Button
          type="button"
          variant="outline"
          onClick={() => refetch()}
          disabled={isFetching}
        >
          <RefreshCw className={cn(isFetching && "animate-spin")} />
          {t("operations.refresh")}
        </Button>
      }
    />
  );

  if (isLoading) return <LoadingState label={t("common.loading")} />;
  if (!data || !verdict) {
    return (
      <div className="space-y-6">
        {header}
        {tabs}
        <ErrorAlert message={getErrorMessage(error) ?? t("operations.empty")} />
      </div>
    );
  }

  const { drivers, unassigned } = data;
  const working = drivers.filter((d) => d.presence === "working");
  const absent = drivers.filter((d) => d.presence !== "working");
  const lineText = (l: { key: string; params?: Record<string, number> }) =>
    t(l.key, l.params);

  return (
    <div className="space-y-6">
      {header}
      {tabs}

      <AttendanceVerdictCard
        tone={verdict.tone}
        title={[verdict.title, ...verdict.titleParts].map(lineText).join(" · ")}
      >
        <p className="text-sm text-muted-foreground">
          {verdict.lines.map((l, i) => (
            <span key={l.key}>
              {i > 0 ? " · " : null}
              <span
                className={cn(
                  l.tone === "bad" && "font-medium text-destructive",
                  l.tone === "warn" && "font-medium text-amber-700 dark:text-amber-300",
                )}
              >
                {lineText(l)}
              </span>
            </span>
          ))}
        </p>
      </AttendanceVerdictCard>

      {drivers.length === 0 ? (
        <EmptyState icon={Truck} title={t(`${L}.noDrivers`)} />
      ) : null}

      <section className="space-y-3">
        <h2 className="text-sm font-semibold tracking-tight">
          {t(`${L}.waitingSection`)}
        </h2>
        <div className="grid gap-4 lg:grid-cols-2">
          <QueuePanel
            title={t(`${L}.unassignedPickup`)}
            orders={unassigned.pickup}
            accent="amber"
            icon={Package}
            onAssign={setAssignTarget}
          />
          <QueuePanel
            title={t(`${L}.unassignedDelivery`)}
            orders={unassigned.delivery}
            accent="violet"
            icon={Truck}
            onAssign={setAssignTarget}
          />
        </div>
      </section>

      {drivers.length > 0 ? (
        <section className="space-y-3">
          <h2 className="text-sm font-semibold tracking-tight">
            {t(`${L}.workingSection`)}{" "}
            <span className="font-normal text-muted-foreground">({working.length})</span>
          </h2>
          {working.length === 0 ? (
            <p className="rounded-xl border border-dashed border-border/70 px-4 py-6 text-center text-sm text-muted-foreground">
              {t(`${L}.noneWorkingYet`)}
            </p>
          ) : (
            <div className="grid items-start gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {working.map((d) => (
                <DriverCard key={d.workerId} driver={d} onAssign={setAssignTarget} />
              ))}
            </div>
          )}
        </section>
      ) : null}

      <AbsentDrivers drivers={absent} onAssign={setAssignTarget} />

      <AssignDriverDialog
        target={assignTarget}
        drivers={drivers}
        onClose={() => setAssignTarget(null)}
      />
    </div>
  );
}
