import { useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Truck,
  Package,
  TriangleAlert,
  Users,
  Navigation,
  RefreshCw,
  CircleDashed,
  MapPin,
  Phone,
  UserPlus,
  Replace,
  Clock3,
  Gauge,
  UserRound,
  List,
  Map as MapIcon,
} from "lucide-react";
import {
  PageHeader,
  LoadingState,
  EmptyState,
  segmentTabsShell,
  segmentTabsList,
  segmentTabsTrigger,
} from "@/components/common";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { DriversMap } from "@/components/operations/DriversMap";
import { MetricCard } from "@/pages/dashboard/_components";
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
  useLogisticsOps,
  type LogisticsDriver,
  type LogisticsOrderCard,
  type OpsUrgency,
} from "@/modules/operations";
import { useOrderFormData } from "@/modules/orders";
import { ordersApi } from "@/modules/orders/api/orders.api";
import { appToast } from "@/lib/app-toast";
import { cn } from "@/lib/utils";
import { useTranslation, useFormatDate } from "@/i18n";
import { OrderBadges } from "@/pages/tasks/taskCardParts";
import { DeadlineBadge } from "@/components/orders/DeadlineBadge";
import { spotlightClass } from "./spotlight-card";

function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] ?? ""}${parts[1][0] ?? ""}`.toUpperCase();
}

function DriverStatusPills({ busy, idle }: { busy: number; idle: number }) {
  const { t } = useTranslation();
  return (
    <div className="flex flex-wrap gap-1.5">
      <span className="inline-flex items-center gap-1 rounded-full bg-sky-100/90 px-2 py-0.5 text-[11px] font-medium text-sky-800 dark:bg-sky-950/50 dark:text-sky-200">
        <span className="size-1.5 rounded-full bg-sky-500" />
        {t("operations.logistics.busyCount", { count: busy })}
      </span>
      <span className="inline-flex items-center gap-1 rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
        <span className="size-1.5 rounded-full bg-muted-foreground/45" />
        {t("operations.logistics.idleCount", { count: idle })}
      </span>
    </div>
  );
}

function OverduePills({
  pickup,
  delivery,
}: {
  pickup: number;
  delivery: number;
}) {
  const { t } = useTranslation();
  return (
    <div className="flex flex-wrap gap-1.5">
      <span className="inline-flex items-center gap-1 rounded-full bg-amber-100/90 px-2 py-0.5 text-[11px] font-medium text-amber-900 dark:bg-amber-950/50 dark:text-amber-100">
        {t("operations.logistics.overduePickupSub", { count: pickup })}
      </span>
      <span className="inline-flex items-center gap-1 rounded-full bg-violet-100/90 px-2 py-0.5 text-[11px] font-medium text-violet-900 dark:bg-violet-950/50 dark:text-violet-100">
        {t("operations.logistics.overdueDeliverySub", { count: delivery })}
      </span>
    </div>
  );
}

function urgencyAccent(u: OpsUrgency) {
  if (u === "overdue") return "border-l-red-500";
  if (u === "today") return "border-l-amber-500";
  return "border-l-border";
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
        return t("operations.logistics.overdueByDays", {
          count: Math.round(hours / 24),
        });
      }
      return t("operations.logistics.overdueByHours", { count: hours });
    }
    return formatDateTime(iso);
  };
}

type AssignTarget = {
  order: LogisticsOrderCard;
} | null;

function AssignDriverDialog({
  target,
  onClose,
}: {
  target: AssignTarget;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const { data: formData } = useOrderFormData();
  const [driverId, setDriverId] = useState("");
  const queryClient = useQueryClient();

  const open = !!target;
  const phase = target?.order.phase ?? "pickup";
  const isReassign =
    !!target &&
    (target.order.stage === "assigned" ||
      target.order.stage === "en_route" ||
      target.order.orphan === true);

  const assign = useMutation({
    mutationFn: async () => {
      if (!target || !driverId) return;
      if (phase === "pickup") {
        return ordersApi.assignPickupDriver(target.order.id, driverId);
      }
      return ordersApi.assignDeliveryDriver(target.order.id, {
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
      onClose();
      setDriverId("");
    },
    onError: appToast.fromError,
  });

  return (
    <Dialog
      open={open}
      onOpenChange={(v) => {
        if (!v) {
          onClose();
          setDriverId("");
        }
      }}
    >
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>
            {isReassign
              ? t("operations.logistics.reassignTitle")
              : phase === "pickup"
                ? t("operations.logistics.assignPickup")
                : t("operations.logistics.assignDelivery")}
          </DialogTitle>
        </DialogHeader>
        <DialogBody className="space-y-3">
          {target ? (
            <p className="text-sm text-muted-foreground">
              {t("operations.orderNum", { number: target.order.orderNumber })}
              {" · "}
              {target.order.customerName}
            </p>
          ) : null}
          <div>
            <label className="mb-1.5 block text-xs font-medium text-muted-foreground">
              {t("operations.logistics.assignDriverLabel")}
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
        </DialogBody>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose}>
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
                ? t("operations.logistics.reassignSubmit")
                : t("operations.logistics.assignSubmit")}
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
  onAssign?: (order: LogisticsOrderCard) => void;
}) {
  const { t } = useTranslation();
  const scheduleLabel = useScheduleLabel();
  const stageLabel =
    order.stage === "en_route"
      ? t("operations.stage.enRoute")
      : order.stage === "assigned"
        ? t("operations.stage.assigned")
        : t("operations.stage.pool");
  const phaseLabel =
    order.phase === "pickup"
      ? t("operations.logistics.phasePickup")
      : t("operations.logistics.phaseDelivery");
  const when = scheduleLabel(order.scheduledAt, order.urgency);
  const canAssign =
    !!onAssign &&
    (order.stage === "pool" ||
      order.stage === "assigned" ||
      order.orphan === true);
  const isReassign =
    order.stage === "assigned" || order.orphan === true;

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
            {phaseLabel}
          </Badge>
          <Badge
            variant="muted"
            className={cn(
              "text-[10px]",
              order.stage === "en_route" &&
                "bg-sky-100 text-sky-800 dark:bg-sky-950/50 dark:text-sky-200",
              order.stage === "assigned" &&
                "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200",
            )}
          >
            {stageLabel}
          </Badge>
          {order.orphan ? (
            <Badge variant="danger" className="text-[10px]">
              {t("operations.logistics.orphanBadge")}
            </Badge>
          ) : null}
          {order.urgency === "overdue" ? (
            <Badge variant="danger" className="text-[10px]">
              {t("operations.logistics.overdueBadge")}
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

      {canAssign ? (
        <div className="flex items-center gap-1.5 border-t border-border bg-muted/40 px-2 py-1.5">
          <Button
            type="button"
            size="sm"
            variant="secondary"
            className="h-8 w-full gap-1.5 text-[11px]"
            onClick={() => onAssign?.(order)}
          >
            {isReassign ? (
              <Replace className="size-3.5" />
            ) : (
              <UserPlus className="size-3.5" />
            )}
            {isReassign
              ? t("operations.logistics.reassign")
              : t("operations.logistics.assign")}
          </Button>
        </div>
      ) : null}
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
  const busy = driver.status !== "idle";
  const orders = [...driver.pickup.orders, ...driver.delivery.orders];
  const overdue = driver.overdue > 0;

  return (
    <article
      className={cn(
        "flex flex-col overflow-hidden rounded-2xl border bg-card shadow-sm",
        overdue
          ? "border-red-200/80 dark:border-red-900/50"
          : busy
            ? "border-sky-200/70 dark:border-sky-900/40"
            : "border-border/70 opacity-90",
      )}
    >
      <div className="flex items-start gap-3 border-b border-border/60 px-4 py-3.5">
        <div
          className={cn(
            "flex size-10 shrink-0 items-center justify-center rounded-full text-sm font-semibold",
            overdue
              ? "bg-red-100 text-red-800 dark:bg-red-950/60 dark:text-red-200"
              : busy
                ? "bg-sky-100 text-sky-800 dark:bg-sky-950/60 dark:text-sky-200"
                : "bg-muted text-muted-foreground",
          )}
        >
          {initials(driver.workerName)}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <h3 className="truncate text-sm font-semibold leading-tight">
                {driver.workerName}
              </h3>
              <a
                href={`tel:${driver.phone}`}
                className="mt-0.5 inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-sky-700 dark:hover:text-sky-300"
              >
                <Phone className="size-3" />
                {driver.phone}
              </a>
            </div>
            <span
              className={cn(
                "inline-flex shrink-0 items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-medium",
                busy
                  ? "bg-sky-100 text-sky-800 dark:bg-sky-950/50 dark:text-sky-200"
                  : "bg-muted text-muted-foreground",
              )}
            >
              <span
                className={cn(
                  "size-1.5 rounded-full",
                  busy ? "bg-sky-500" : "bg-muted-foreground/50",
                )}
              />
              {busy ? t("operations.status.busy") : t("operations.status.idle")}
            </span>
          </div>
          <div className="mt-2 flex flex-wrap gap-1.5">
            <span className="inline-flex items-center gap-1 rounded-full bg-amber-100/90 px-2 py-0.5 text-[11px] font-medium text-amber-900 dark:bg-amber-950/50 dark:text-amber-100">
              {t("operations.logistics.pickupShort", {
                assigned: driver.pickup.assigned,
                enRoute: driver.pickup.enRoute,
              })}
            </span>
            <span className="inline-flex items-center gap-1 rounded-full bg-violet-100/90 px-2 py-0.5 text-[11px] font-medium text-violet-900 dark:bg-violet-950/50 dark:text-violet-100">
              {t("operations.logistics.deliveryShort", {
                assigned: driver.delivery.assigned,
                enRoute: driver.delivery.enRoute,
              })}
            </span>
            {overdue ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-red-100/90 px-2 py-0.5 text-[11px] font-medium text-red-800 dark:bg-red-950/50 dark:text-red-200">
                {t("operations.logistics.overdueCount", {
                  count: driver.overdue,
                })}
              </span>
            ) : null}
          </div>
        </div>
      </div>

      <div className="flex-1 space-y-2 bg-muted/30 px-3 py-3">
        {orders.length === 0 ? (
          <p className="px-1 py-3 text-center text-sm text-muted-foreground">
            {t("operations.logistics.noActiveOrders")}
          </p>
        ) : (
          orders.map((o) => (
            <OrderChip
              key={`${o.phase}-${o.id}`}
              order={o}
              onAssign={onAssign}
            />
          ))
        )}
      </div>
    </article>
  );
}

function QueuePanel({
  title,
  hint,
  orders,
  accent,
  icon: Icon,
  onAssign,
}: {
  title: string;
  hint: string;
  orders: LogisticsOrderCard[];
  accent: "amber" | "violet";
  icon: typeof CircleDashed;
  onAssign: (order: LogisticsOrderCard) => void;
}) {
  const { t } = useTranslation();
  const accentCls =
    accent === "amber"
      ? "from-amber-500/15 via-amber-500/5 to-transparent border-amber-200/60 dark:border-amber-900/40"
      : "from-violet-500/15 via-violet-500/5 to-transparent border-violet-200/60 dark:border-violet-900/40";
  const iconCls =
    accent === "amber"
      ? "bg-amber-100 text-amber-800 dark:bg-amber-950/50 dark:text-amber-200"
      : "bg-violet-100 text-violet-800 dark:bg-violet-950/50 dark:text-violet-200";

  return (
    <section
      className={cn(
        "overflow-hidden rounded-2xl border bg-gradient-to-b shadow-sm",
        accentCls,
      )}
    >
      <div className="flex items-start justify-between gap-3 px-4 pb-2 pt-4">
        <div className="flex min-w-0 items-start gap-3">
          <span
            className={cn(
              "flex size-9 shrink-0 items-center justify-center rounded-xl",
              iconCls,
            )}
          >
            <Icon className="size-4" />
          </span>
          <div className="min-w-0">
            <h2 className="text-sm font-semibold tracking-tight">{title}</h2>
            <p className="mt-0.5 text-xs text-muted-foreground">{hint}</p>
          </div>
        </div>
        <span className="rounded-full bg-background/80 px-2.5 py-0.5 text-xs font-semibold tabular-nums shadow-sm">
          {orders.length}
        </span>
      </div>
      <div className="max-h-80 space-y-2 overflow-y-auto px-3 pb-3">
        {orders.length === 0 ? (
          <p className="rounded-xl border border-dashed border-border/70 bg-background/50 px-3 py-6 text-center text-sm text-muted-foreground">
            {t("operations.logistics.queueEmpty")}
          </p>
        ) : (
          orders.map((o) => (
            <OrderChip key={o.id} order={o} onAssign={onAssign} />
          ))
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
  view: 'list' | 'map';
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
          title={t("operations.logistics.title")}
          description={t("driverTracking.description")}
        />
        <LogisticsViewTabs view={view} onChange={setView} />
        <DriversMap />
      </div>
    );
  }
  return <LogisticsListView tabs={<LogisticsViewTabs view={view} onChange={setView} />} />;
}

function LogisticsListView({ tabs }: { tabs: React.ReactNode }) {
  const { t } = useTranslation();
  const { formatDateTime } = useFormatDate();
  const { data, isLoading, isFetching, refetch, dataUpdatedAt } =
    useLogisticsOps();
  const [assignTarget, setAssignTarget] = useState<AssignTarget>(null);

  const refreshedLabel = useMemo(() => {
    const ts =
      data?.refreshedAt ??
      (dataUpdatedAt ? new Date(dataUpdatedAt).toISOString() : null);
    if (!ts) return null;
    return t("operations.logistics.refreshedAt", {
      time: formatDateTime(ts),
    });
  }, [data?.refreshedAt, dataUpdatedAt, formatDateTime, t]);

  if (isLoading) {
    return <LoadingState label={t("common.loading")} />;
  }

  if (!data) {
    return <EmptyState title={t("operations.empty")} />;
  }

  const { summary, drivers, unassigned } = data;

  const busiestName =
    summary.busiestDriverOrders > 0 && summary.busiestDriverName
      ? summary.busiestDriverName
      : "—";
  const busiestHasPerson = busiestName !== "—";
  const idleReady = summary.driversIdle > 0;

  return (
    <div className="space-y-6">
      <PageHeader
        title={t("operations.logistics.title")}
        description={t("operations.logistics.description")}
        meta={refreshedLabel}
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

      {tabs}

      <div className="grid gap-3 sm:grid-cols-3">
        <MetricCard
          label={t("operations.logistics.busiestLabel")}
          value={
            busiestHasPerson ? (
              <span className="flex min-w-0 items-center gap-2.5">
                <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-sky-100 text-xs font-semibold text-sky-800 dark:bg-sky-950/60 dark:text-sky-200">
                  {initials(busiestName)}
                </span>
                <span className="min-w-0 truncate text-base font-semibold leading-snug tracking-tight">
                  {busiestName}
                </span>
              </span>
            ) : (
              "—"
            )
          }
          icon={Gauge}
          tone={busiestHasPerson ? "blue" : "default"}
          hint={t("operations.logistics.hints.busiestLabel")}
          className={spotlightClass(busiestHasPerson ? "info" : "ok")}
          sub={
            busiestHasPerson
              ? t("operations.logistics.activeOrdersShort", {
                  count: summary.busiestDriverOrders,
                })
              : t("operations.logistics.loadHintIdle")
          }
        />
        <MetricCard
          label={t("operations.logistics.idleDriversLabel")}
          value={summary.driversIdle}
          icon={UserRound}
          tone={idleReady ? "green" : "default"}
          hint={t("operations.logistics.hints.idleDriversLabel")}
          className={spotlightClass(idleReady ? "success" : "ok")}
          sub={
            summary.driversTotal === 0
              ? t("operations.logistics.noDrivers")
              : idleReady
                ? t("operations.logistics.idleReady")
                : t("operations.logistics.idleAllBusy")
          }
        />
        <MetricCard
          label={t("operations.logistics.orphanLabel")}
          value={summary.orphanCount}
          icon={TriangleAlert}
          tone={summary.orphanCount > 0 ? "red" : "default"}
          hint={t("operations.logistics.hints.orphanLabel")}
          className={spotlightClass(
            summary.orphanCount > 0 ? "danger" : "ok",
          )}
          sub={
            summary.orphanCount > 0
              ? t("operations.logistics.orphanBusy")
              : t("operations.logistics.orphanClear")
          }
        />
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
        <MetricCard
          label={t("operations.logistics.driversBusy")}
          value={`${summary.driversBusy} / ${summary.driversTotal}`}
          icon={Users}
          tone="blue"
          hint={t("operations.logistics.hints.driversBusy")}
          sub={
            <DriverStatusPills
              busy={summary.driversBusy}
              idle={summary.driversIdle}
            />
          }
        />
        <MetricCard
          label={t("operations.logistics.pickupPool")}
          value={summary.pickupPool}
          icon={CircleDashed}
          tone="amber"
          hint={t("operations.logistics.hints.pickupPool")}
        />
        <MetricCard
          label={t("operations.logistics.pickupEnRoute")}
          value={summary.pickupEnRoute}
          icon={Navigation}
          tone="teal"
          hint={t("operations.logistics.hints.pickupEnRoute")}
          sub={t("operations.logistics.assignedSub", {
            count: summary.pickupAssigned,
          })}
        />
        <MetricCard
          label={t("operations.logistics.deliveryEnRoute")}
          value={summary.deliveryEnRoute}
          icon={Truck}
          tone="violet"
          hint={t("operations.logistics.hints.deliveryEnRoute")}
          sub={t("operations.logistics.assignedSub", {
            count: summary.deliveryAssigned,
          })}
        />
        <MetricCard
          label={t("operations.logistics.overdue")}
          value={summary.overdue}
          icon={TriangleAlert}
          tone={summary.overdue > 0 ? "red" : "default"}
          hint={t("operations.logistics.hints.overdue")}
          sub={
            <OverduePills
              pickup={summary.overduePickup}
              delivery={summary.overdueDelivery}
            />
          }
        />
      </div>

      <div>
        <h2 className="mb-3 text-sm font-semibold tracking-tight">
          {t("operations.logistics.teamSection")}
        </h2>
        {drivers.length === 0 ? (
          <EmptyState title={t("operations.logistics.noDrivers")} />
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {drivers.map((d) => (
              <DriverCard
                key={d.workerId}
                driver={d}
                onAssign={(order) => setAssignTarget({ order })}
              />
            ))}
          </div>
        )}
      </div>

      <div>
        <h2 className="mb-3 text-sm font-semibold tracking-tight">
          {t("operations.logistics.queuesSection")}
        </h2>
        <div className="grid gap-4 lg:grid-cols-2">
          <QueuePanel
            title={t("operations.logistics.unassignedPickup")}
            hint={t("operations.logistics.pickupQueueHint")}
            orders={unassigned.pickup}
            accent="amber"
            icon={Package}
            onAssign={(order) => setAssignTarget({ order })}
          />
          <QueuePanel
            title={t("operations.logistics.unassignedDelivery")}
            hint={t("operations.logistics.deliveryQueueHint")}
            orders={unassigned.delivery}
            accent="violet"
            icon={Truck}
            onAssign={(order) => setAssignTarget({ order })}
          />
        </div>
      </div>

      <AssignDriverDialog
        target={assignTarget}
        onClose={() => setAssignTarget(null)}
      />
    </div>
  );
}
