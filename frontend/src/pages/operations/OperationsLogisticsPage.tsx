import { useMemo, useState, type DragEvent, type ReactNode } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  Car,
  Check,
  CheckCircle2,
  Clock3,
  List,
  Map as MapIcon,
  MapPin,
  Phone,
  RefreshCw,
  UserPlus,
  WifiOff,
} from "lucide-react";
import {
  PageHeader,
  LoadingState,
  ErrorAlert,
  InfoCallout,
  segmentTabsShell,
  segmentTabsList,
  segmentTabsTrigger,
} from "@/components/common";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Card, CardContent } from "@/components/ui/card";
import { DriversMap } from "@/components/operations/DriversMap";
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
  attentionCardNote,
  attentionIndex,
  canMoveTo,
  driverNow,
  driverPresenceLabel,
  driverRoute,
  minutesSince,
  rankDrivers,
  signalState,
  stepLabel,
  todayProgress,
  useLogisticsOps,
  type LogisticsAttentionItem,
  type LogisticsDriver,
  type LogisticsOrderCard,
  type LogisticsReport,
} from "@/modules/operations";
import { boardVisitLabel } from "@/modules/driver-tracking";
import { formatTimeOf } from "@/modules/attendance";
import { formatRemaining } from "@/modules/notifications/lib/notification-format";
import { ordersApi } from "@/modules/orders/api/orders.api";
import { appToast, getErrorMessage } from "@/lib/app-toast";
import { cn } from "@/lib/utils";
import { useTranslation, useFormatDate } from "@/i18n";
import { OrderBadges } from "@/pages/tasks/taskCardParts";

const L = "operations.logistics";
const DRAG_TYPE = "application/x-cleanet-order";

function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] ?? ""}${parts[1][0] ?? ""}`.toUpperCase();
}

function useDuration() {
  const { t } = useTranslation();
  // Sutkadan oshsa kun bilan («3 kun 2 soat»), «74 soat» emas.
  return (minutes: number) => formatRemaining(minutes, t);
}

/** Navbatdagi buyurtmaning vaqti: kechikkan bo'lsa qancha, aks holda kelishilgan vaqt. */
function useWhen() {
  const { t } = useTranslation();
  const { formatDateTime } = useFormatDate();
  const duration = useDuration();
  return (o: LogisticsOrderCard, now: number) => {
    if (o.late) {
      const m = minutesSince(o.deadlineAt ?? o.scheduledAt, now) ?? 0;
      return { text: t(`${L}.queue.overdueBy`, { duration: duration(m) }), tone: "bad" as const };
    }
    if (o.scheduledAt) {
      return {
        text: formatDateTime(o.scheduledAt),
        tone: o.urgency === "today" ? ("warn" as const) : ("muted" as const),
      };
    }
    // Vaqt kelishilmagan, lekin va'da muddati bor — uni aytamiz.
    if (o.deadlineAt) {
      return {
        text: t(`${L}.queue.deadline`, { time: formatDateTime(o.deadlineAt) }),
        tone: o.urgency === "today" ? ("warn" as const) : ("muted" as const),
      };
    }
    return { text: t(`${L}.queue.noTime`), tone: "muted" as const };
  };
}

/** Haydovchini tayinlash — tashlash (drag) ham, oyna ham shu bitta yo'l. */
function useAssignDriver(onDone?: () => void) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ order, driverId }: { order: LogisticsOrderCard; driverId: string }) =>
      order.phase === "pickup"
        ? ordersApi.assignPickupDriver(order.id, driverId)
        : ordersApi.assignDeliveryDriver(order.id, { deliveryDriverId: driverId }),
    onSuccess: (_r, { order }) => {
      queryClient.invalidateQueries({ queryKey: ["operations"] });
      queryClient.invalidateQueries({ queryKey: ["orders"] });
      appToast.success(
        order.phase === "pickup"
          ? "toast.orders.pickupDriverAssigned"
          : "toast.orders.deliveryDriverAssigned",
      );
      onDone?.();
    },
    onError: appToast.fromError,
  });
}

function PhaseTag({ phase }: { phase: "pickup" | "delivery" }) {
  const { t } = useTranslation();
  return (
    <span
      className={cn(
        "inline-flex items-center rounded px-1.5 py-px text-[10px] font-semibold uppercase tracking-wide",
        phase === "pickup"
          ? "bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-200"
          : "bg-violet-100 text-violet-800 dark:bg-violet-950/60 dark:text-violet-200",
      )}
    >
      {phase === "pickup" ? t(`${L}.phasePickup`) : t(`${L}.phaseDelivery`)}
    </span>
  );
}

// ────────────────────────────── Karta ──────────────────────────────

/**
 * Bitta buyurtma kartasi. Muammo bo'lsa chegarasi qizil/sariq va ostida
 * NIMA bo'lgani yoziladi — alohida «Diqqat» ro'yxati yo'q.
 */
function OrderCard({
  order,
  attention,
  now,
  inQueue,
  dimmed,
  pending,
  onAssign,
  onDragState,
}: {
  order: LogisticsOrderCard;
  attention?: LogisticsAttentionItem;
  now: number;
  inQueue: boolean;
  dimmed: boolean;
  pending: boolean;
  onAssign: (order: LogisticsOrderCard) => void;
  onDragState: (order: LogisticsOrderCard | null) => void;
}) {
  const { t } = useTranslation();
  const when = useWhen();
  const duration = useDuration();
  const movable = canMoveTo(order, "");
  const since = minutesSince(order.since, now);
  const w = when(order, now);
  const issue = attention ? attentionCardNote(attention, t, duration) : null;
  const visitLabel = boardVisitLabel(t, order.visit, now);

  return (
    <div
      draggable={movable && !pending}
      onDragStart={(e: DragEvent) => {
        e.dataTransfer.setData(DRAG_TYPE, order.id);
        e.dataTransfer.effectAllowed = "move";
        onDragState(order);
      }}
      onDragEnd={() => onDragState(null)}
      className={cn(
        "rounded-xl border bg-card p-3 shadow-sm transition",
        movable && "cursor-grab active:cursor-grabbing",
        attention?.severity === "bad"
          ? "border-red-300 ring-1 ring-red-200 dark:border-red-800 dark:ring-red-900/60"
          : attention
            ? "border-amber-300 ring-1 ring-amber-200 dark:border-amber-800 dark:ring-amber-900/60"
            : "border-border/70",
        dimmed && "opacity-35",
        pending && "animate-pulse opacity-60",
      )}
    >
      <div className="flex items-center gap-1.5">
        <Link
          to={`/orders/${order.id}`}
          className="text-sm font-semibold tabular-nums hover:underline"
          draggable={false}
        >
          #{order.orderNumber}
        </Link>
        <PhaseTag phase={order.phase} />
        <OrderBadges orderType={order.orderType} isUrgent={order.isUrgent} reason={null} />
      </div>
      <p className="mt-1.5 truncate text-sm font-medium">{order.customerName}</p>
      {order.customerLat == null || order.customerLng == null ? (
        <Badge variant="warning" className="mt-1">
          {t("customers.location.missingCoords")}
        </Badge>
      ) : null}
      {order.address || order.addressDetails ? (
        <p className="mt-0.5 flex items-start gap-1 text-xs text-muted-foreground">
          <MapPin className="mt-0.5 size-3 shrink-0 opacity-70" />
          <span className="line-clamp-2">
            {[order.address, order.addressDetails?.trim()].filter(Boolean).join(' · ')}
          </span>
        </p>
      ) : null}

      <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px]">
        {inQueue ? (
          <span
            className={cn(
              "inline-flex items-center gap-1",
              w.tone === "bad"
                ? "font-medium text-red-600 dark:text-red-400"
                : w.tone === "warn"
                  ? "text-amber-700 dark:text-amber-300"
                  : "text-muted-foreground",
            )}
          >
            <Clock3 className="size-3" />
            {w.text}
          </span>
        ) : (
          <>
            <span className="rounded-md bg-muted px-2 py-0.5 font-medium text-foreground/80">
              {stepLabel(t, order)}
              {since != null ? <span className="font-normal text-muted-foreground"> · {duration(since)}</span> : null}
            </span>
            {visitLabel ? (
              <span
                className={cn(
                  "inline-flex items-center gap-1 rounded-md px-2 py-0.5 font-medium",
                  visitLabel.tone === "ok"
                    ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                    : "bg-amber-500/10 text-amber-800 dark:text-amber-300",
                )}
              >
                {visitLabel.tone === "ok" ? (
                  <MapPin className="size-3" />
                ) : (
                  <AlertTriangle className="size-3" />
                )}
                {visitLabel.text}
              </span>
            ) : null}
            {order.late && !attention ? (
              <span className="font-medium text-red-600 dark:text-red-400">{t(`${L}.overdueBadge`)}</span>
            ) : null}
          </>
        )}
        {order.orphan ? (
          <Badge variant="danger" className="text-[10px]">
            {t(`${L}.orphanBadge`)}
          </Badge>
        ) : null}
      </div>

      {issue ? (
        <p
          className={cn(
            "mt-2 flex items-start gap-1.5 rounded-md px-2 py-1.5 text-[11px] leading-snug",
            attention?.severity === "bad"
              ? "bg-red-50 text-red-800 dark:bg-red-950/40 dark:text-red-200"
              : "bg-amber-50 text-amber-900 dark:bg-amber-950/40 dark:text-amber-100",
          )}
        >
          <AlertTriangle className="mt-px size-3 shrink-0" />
          {issue}
        </p>
      ) : null}

      {movable ? (
        <Button
          size="sm"
          variant={inQueue ? "secondary" : "ghost"}
          className="mt-2 h-7 w-full gap-1.5 text-[11px]"
          onClick={() => onAssign(order)}
          disabled={pending}
        >
          <UserPlus className="size-3.5" />
          {inQueue ? t(`${L}.assign`) : t(`${L}.reassign`)}
        </Button>
      ) : null}
    </div>
  );
}

// ────────────────────────────── Ustun ──────────────────────────────

function DriverStatus({ driver, now }: { driver: LogisticsDriver; now: number }) {
  const { t } = useTranslation();
  const duration = useDuration();
  const n = driverNow(driver, now);
  if (driver.presence !== "working") {
    const p = driverPresenceLabel(driver);
    return (
      <p className="text-xs font-medium text-amber-800 dark:text-amber-200">
        {t(`${L}.presence.${driver.presence}`)}
        <span className="font-normal text-muted-foreground">
          {" · "}
          {t(p.key, { time: p.time ? formatTimeOf(p.time) : "" })}
        </span>
      </p>
    );
  }
  const tone = !n.current ? "idle" : n.moving ? "moving" : "waiting";
  return (
    <p
      className={cn(
        "text-xs font-medium leading-snug",
        tone === "idle"
          ? "text-emerald-700 dark:text-emerald-300"
          : tone === "moving"
            ? "text-sky-700 dark:text-sky-300"
            : "text-amber-700 dark:text-amber-300",
      )}
    >
      <span
        className={cn(
          "mr-1.5 inline-block size-2 rounded-full align-middle",
          tone === "idle" ? "bg-emerald-500" : tone === "moving" ? "bg-sky-500" : "bg-amber-500",
        )}
      />
      {n.current ? stepLabel(t, n.current) : t(`${L}.presence.idle`)}
      {n.current && n.minutes != null ? (
        <span className="font-normal text-muted-foreground"> · {duration(n.minutes)}</span>
      ) : null}
    </p>
  );
}

/**
 * Ustun — tashlash (drop) joyi. Faqat ko'chirib bo'ladigan karta ustida
 * yonadi; bo'lmasa kursor «taqiq» ko'rsatadi.
 */
function Column({
  header,
  count,
  tone = "default",
  dropTo,
  dragging,
  onDrop,
  children,
}: {
  header: ReactNode;
  count: number;
  tone?: "default" | "queue" | "absent";
  dropTo: string | null;
  dragging: LogisticsOrderCard | null;
  onDrop: (driverId: string) => void;
  children: ReactNode;
}) {
  const [over, setOver] = useState(false);
  const accepts = !!dropTo && !!dragging && canMoveTo(dragging, dropTo);
  return (
    <section
      onDragOver={(e) => {
        if (!accepts) return;
        e.preventDefault();
        e.dataTransfer.dropEffect = "move";
        if (!over) setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setOver(false);
        if (accepts && dropTo) onDrop(dropTo);
      }}
      className={cn(
        "flex w-[85vw] shrink-0 snap-start flex-col rounded-2xl border transition-colors sm:w-76",
        tone === "queue"
          ? "border-border/70 bg-muted/60"
          : tone === "absent"
            ? "border-amber-200 bg-amber-50/50 dark:border-amber-900/50 dark:bg-amber-950/15"
            : "border-border/70 bg-muted/30",
        accepts && "border-dashed border-primary/50",
        over && "border-primary bg-primary/5",
      )}
    >
      <div className="border-b border-border/60 px-3 py-2.5">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0 flex-1">{header}</div>
          <span className="mt-0.5 shrink-0 rounded-full bg-background px-2 py-0.5 text-xs font-semibold tabular-nums shadow-sm">
            {count}
          </span>
        </div>
      </div>
      <div className="flex min-h-24 flex-1 flex-col gap-2 p-2">{children}</div>
    </section>
  );
}

function DriverHeader({
  driver,
  report,
  issues,
  now,
}: {
  driver: LogisticsDriver;
  report: LogisticsReport;
  issues: LogisticsAttentionItem[];
  now: number;
}) {
  const { t } = useTranslation();
  const duration = useDuration();
  const signal = signalState(driver, report.limits.signalMinutes, now);
  const ago = minutesSince(driver.location?.at ?? null, now);
  const signalIssue = issues.find((i) => i.kind === "signal_lost");
  return (
    <div className="space-y-1.5">
      <div className="flex items-center gap-2">
        <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-background text-xs font-semibold text-muted-foreground shadow-sm">
          {initials(driver.workerName)}
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold leading-tight">{driver.workerName}</p>
          <DriverStatus driver={driver} now={now} />
        </div>
        <Button size="icon" variant="ghost" className="size-7 shrink-0" asChild>
          <a href={`tel:${driver.phone}`} aria-label={t(`${L}.attention.call`)}>
            <Phone className="size-3.5" />
          </a>
        </Button>
      </div>
      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] text-muted-foreground">
        {driver.vehicle ? (
          <Link
            to={`/vehicles/${driver.vehicle.id}`}
            className="inline-flex items-center gap-1 hover:text-foreground"
          >
            <Car className="size-3" />
            {driver.vehicle.name}
          </Link>
        ) : null}
        {driver.doneToday > 0 ? (
          <span className="inline-flex items-center gap-1">
            <Check className="size-3" />
            {t(`${L}.driver.doneToday`, { count: driver.doneToday })}
          </span>
        ) : null}
        {signal === "fresh" && ago != null ? (
          <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400">
            <MapPin className="size-3" />
            {ago < 1 ? t(`${L}.driver.signalNow`) : t(`${L}.driver.signalAgo`, { duration: duration(ago) })}
          </span>
        ) : null}
      </div>
      {driver.presence !== "working" && driver.totalActive > 0 ? (
        <InfoCallout tone="warning" size="sm">
          {t(`${L}.absentHolds`, { count: driver.totalActive })}
        </InfoCallout>
      ) : null}
      {signalIssue ? (
        <InfoCallout tone="warning" size="sm" icon={WifiOff}>
          {t(`${L}.driver.signalLost`, { duration: duration(signalIssue.minutes ?? 0) })}
        </InfoCallout>
      ) : null}
    </div>
  );
}

// ────────────────────────────── Yuqori qator ──────────────────────────────

function BoardSummary({
  report,
  onlyIssues,
  onToggleIssues,
}: {
  report: LogisticsReport;
  onlyIssues: boolean;
  onToggleIssues: () => void;
}) {
  const { t } = useTranslation();
  const p = todayProgress(report);
  const s = report.summary;
  const issues = report.attention.length;
  const bad = report.attention.some((i) => i.severity === "bad");
  return (
    <Card>
      <CardContent className="flex flex-col gap-4 p-4 lg:flex-row lg:items-center">
        <div className="min-w-0 flex-1 space-y-1.5">
          <div className="flex flex-wrap items-baseline gap-x-2">
            <span className="text-xs font-medium text-muted-foreground">{t(`${L}.today.title`)}</span>
            {p.planned > 0 ? (
              <>
                <span className="text-xl font-semibold tabular-nums">
                  {p.done}
                  <span className="text-sm font-normal text-muted-foreground"> / {p.planned}</span>
                </span>
                <span className="text-sm text-muted-foreground">{t(`${L}.today.done`)}</span>
                <span className="text-xs text-muted-foreground">
                  · {t(`${L}.today.pickedUp`, { count: report.today.pickedUp })} ·{" "}
                  {t(`${L}.today.delivered`, { count: report.today.delivered })}
                </span>
              </>
            ) : (
              <span className="text-sm text-muted-foreground">{t(`${L}.today.empty`)}</span>
            )}
          </div>
          {p.planned > 0 ? (
            <div className="h-1.5 overflow-hidden rounded-full bg-muted">
              <div className="h-full rounded-full bg-emerald-500" style={{ width: `${p.percent}%` }} />
            </div>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
          {[
            { key: "working", value: s.driversWorking, dot: "bg-foreground/60" },
            { key: "onRoad", value: s.driversOnRoad, dot: "bg-sky-500" },
            { key: "idle", value: s.driversIdle, dot: "bg-emerald-500" },
          ].map((x) => (
            <span key={x.key} className="inline-flex items-center gap-1.5">
              <span className={cn("size-2 rounded-full", x.dot)} />
              <span className="font-semibold tabular-nums">{x.value}</span>
              <span className="text-muted-foreground">{t(`${L}.team.${x.key}`)}</span>
            </span>
          ))}
          {issues > 0 ? (
            <button
              type="button"
              onClick={onToggleIssues}
              aria-pressed={onlyIssues}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium transition-colors",
                onlyIssues
                  ? bad
                    ? "bg-red-600 text-white"
                    : "bg-amber-500 text-white"
                  : bad
                    ? "bg-red-100 text-red-800 hover:bg-red-200 dark:bg-red-950/60 dark:text-red-200"
                    : "bg-amber-100 text-amber-900 hover:bg-amber-200 dark:bg-amber-950/60 dark:text-amber-100",
              )}
            >
              <AlertTriangle className="size-3.5" />
              {t(`${L}.attention.count`, { count: issues })}
            </button>
          ) : (
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-300">
              <CheckCircle2 className="size-3.5" />
              {t(`${L}.attention.allClear`)}
            </span>
          )}
        </div>
      </CardContent>
    </Card>
  );
}

// ────────────────────────────── Tayinlash oynasi ──────────────────────────────

/**
 * Kimga berish — tavsiya tartibida (`rankDrivers`): ishda va bo'sh, keyin
 * band, oxirida ishda emaslar; guruh ichida mijozga yaqini. Telefonda
 * (sudrab bo'lmaydi) va aniq tanlash kerak bo'lganda shu oyna.
 */
function AssignDriverDialog({
  target,
  drivers,
  now,
  onClose,
}: {
  target: LogisticsOrderCard | null;
  drivers: LogisticsDriver[];
  now: number;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const duration = useDuration();
  const [driverId, setDriverId] = useState("");
  const close = () => {
    onClose();
    setDriverId("");
  };
  const assign = useAssignDriver(close);
  const phase = target?.phase ?? "pickup";
  const isReassign = !!target && target.step !== "pool";
  const candidates = target ? rankDrivers(target, drivers) : [];
  const tierTitle = [t(`${L}.assignGroup.free`), t(`${L}.assignGroup.busy`), t(`${L}.offSection`)];

  return (
    <Dialog open={!!target} onOpenChange={(v) => !v && close()}>
      <DialogContent className="sm:max-w-lg">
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
            <div className="rounded-lg bg-muted/50 px-3 py-2.5">
              <p className="flex items-center gap-2 text-sm font-medium">
                #{target.orderNumber} · {target.customerName}
                <PhaseTag phase={target.phase} />
              </p>
              {target.address ? (
                <p className="mt-0.5 text-xs text-muted-foreground">{target.address}</p>
              ) : null}
            </div>
          ) : null}
          {[0, 1, 2].map((tier) => {
            const group = candidates.filter((c) => c.tier === tier);
            if (!group.length) return null;
            return (
              <div key={tier} className="space-y-1.5">
                <p className="text-xs font-medium text-muted-foreground">
                  {tierTitle[tier]}
                  {tier === 2 ? <span className="font-normal"> — {t(`${L}.assignOffHint`)}</span> : null}
                </p>
                {group.map(({ driver: d, distanceKm }) => {
                  const selected = driverId === d.workerId;
                  const current = target?.driverId === d.workerId;
                  const n = driverNow(d, now);
                  return (
                    <button
                      key={d.workerId}
                      type="button"
                      disabled={current}
                      onClick={() => setDriverId(d.workerId)}
                      className={cn(
                        "flex w-full items-center gap-3 rounded-lg border px-3 py-2.5 text-left transition-colors",
                        selected ? "border-primary bg-primary/5 ring-1 ring-primary" : "border-border hover:bg-muted/50",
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
                            n.current
                              ? `${stepLabel(t, n.current)}${n.minutes != null ? ` · ${duration(n.minutes)}` : ""}`
                              : d.presence === "working"
                                ? t(`${L}.presence.idle`)
                                : t(driverPresenceLabel(d).key, {
                                    time: d.checkedOutAt ? formatTimeOf(d.checkedOutAt) : "",
                                  }),
                            d.totalActive > 0 ? t(`${L}.driver.total`, { count: d.totalActive }) : null,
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
                      ) : distanceKm != null ? (
                        <span className="shrink-0 text-xs tabular-nums text-muted-foreground">
                          {t(`${L}.assignDistance`, { km: distanceKm.toLocaleString("ru-RU") })}
                        </span>
                      ) : null}
                      {selected ? <Check className="size-4 shrink-0 text-primary" /> : null}
                    </button>
                  );
                })}
              </div>
            );
          })}
        </DialogBody>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={close}>
            {t("common.actions.cancel")}
          </Button>
          <Button
            type="button"
            disabled={!driverId || !target || assign.isPending}
            onClick={() => target && assign.mutate({ order: target, driverId })}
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

// ────────────────────────────── Sahifa ──────────────────────────────

function LogisticsViewTabs({ view, onChange }: { view: "list" | "map"; onChange: (v: string) => void }) {
  const { t } = useTranslation();
  return (
    <Tabs value={view} onValueChange={onChange}>
      <div className={segmentTabsShell}>
        <TabsList className={segmentTabsList}>
          <TabsTrigger value="list" className={segmentTabsTrigger}>
            <List className="size-3.5 shrink-0 opacity-70" />
            {t(`${L}.boardTab`)}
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
        <PageHeader title={t(`${L}.title`)} description={t("driverTracking.description")} />
        <LogisticsViewTabs view={view} onChange={setView} />
        <DriversMap />
      </div>
    );
  }
  return <LogisticsBoard tabs={<LogisticsViewTabs view={view} onChange={setView} />} />;
}

/**
 * Ustunli taxta (Kanban): birinchi ustun — haydovchi kutayotganlar, keyin
 * har ishdagi haydovchi o'z bekatlari bilan (hozirgi ishidan boshlab),
 * keyin bugun ishda bo'lmagan, lekin buyurtmasi bor haydovchilar.
 * Kartani boshqa ustunga sudrab tashlash — tayinlash. Muammo kartaning
 * O'ZIDA ko'rsatiladi; tepadagi «N ta muammo» faqat filtr.
 *
 * Tarixi: avval sakkizta raqamli karta, keyin bitta jumla, keyin
 * ro'yxatlar to'plami — uchalasi ham «tushunarsiz» deb rad etilgan;
 * foydalanuvchi kanbanni o'zi tanlagan.
 */
function LogisticsBoard({ tabs }: { tabs: ReactNode }) {
  const { t } = useTranslation();
  const { formatDateTime } = useFormatDate();
  const { data, isLoading, isFetching, refetch, error, dataUpdatedAt } = useLogisticsOps();
  const [assignTarget, setAssignTarget] = useState<LogisticsOrderCard | null>(null);
  const [dragging, setDragging] = useState<LogisticsOrderCard | null>(null);
  const [onlyIssues, setOnlyIssues] = useState(false);
  const drop = useAssignDriver();
  // «Qancha vaqtdan beri» ma'lumot kelgan paytga nisbatan — raqamlar sakramasin.
  // Ma'lumot bor ekan, `dataUpdatedAt` doim to'ldirilgan (pastda `!data` da chiqiladi).
  const now = dataUpdatedAt;
  const index = useMemo(() => attentionIndex(data?.attention ?? []), [data?.attention]);

  const header = (
    <PageHeader
      title={t(`${L}.title`)}
      description={t(`${L}.boardDescription`)}
      meta={data ? t(`${L}.refreshedAt`, { time: formatDateTime(data.refreshedAt) }) : null}
      action={
        <Button type="button" variant="outline" onClick={() => refetch()} disabled={isFetching}>
          <RefreshCw className={cn(isFetching && "animate-spin")} />
          {t("operations.refresh")}
        </Button>
      }
    />
  );

  if (isLoading) return <LoadingState label={t("common.loading")} />;
  if (!data) {
    return (
      <div className="space-y-6">
        {header}
        {tabs}
        <ErrorAlert message={getErrorMessage(error) ?? t("operations.empty")} />
      </div>
    );
  }

  const queue = [...data.unassigned.pickup, ...data.unassigned.delivery].sort((a, b) => {
    const rank = (o: LogisticsOrderCard) =>
      o.late ? 0 : o.isUrgent ? 1 : o.urgency === "today" ? 2 : 3;
    const time = (o: LogisticsOrderCard) => new Date(o.deadlineAt ?? o.scheduledAt ?? 8.64e15).getTime();
    return rank(a) - rank(b) || time(a) - time(b);
  });
  const working = data.drivers.filter((d) => d.presence === "working");
  const absentHolding = data.drivers.filter((d) => d.presence !== "working" && d.totalActive > 0);
  const absentFree = data.drivers.filter((d) => d.presence !== "working" && d.totalActive === 0);

  const onDrop = (driverId: string) => {
    if (dragging) drop.mutate({ order: dragging, driverId });
    setDragging(null);
  };
  const pendingId = drop.isPending ? drop.variables?.order.id : null;

  const card = (o: LogisticsOrderCard, inQueue: boolean) => {
    const attention = index.byOrder.get(o.id);
    return (
      <OrderCard
        key={`${o.phase}-${o.id}`}
        order={o}
        attention={attention}
        now={now}
        inQueue={inQueue}
        dimmed={onlyIssues && !attention}
        pending={pendingId === o.id}
        onAssign={setAssignTarget}
        onDragState={setDragging}
      />
    );
  };

  const driverColumn = (d: LogisticsDriver, absent: boolean) => {
    const issues = index.byDriver.get(d.workerId) ?? [];
    const route = driverRoute(d);
    return (
      <Column
        key={d.workerId}
        tone={absent ? "absent" : "default"}
        count={route.length}
        dropTo={d.workerId}
        dragging={dragging}
        onDrop={onDrop}
        header={<DriverHeader driver={d} report={data} issues={issues} now={now} />}
      >
        {route.length ? (
          route.map((o) => card(o, false))
        ) : (
          <p className="flex flex-1 items-center justify-center px-3 py-6 text-center text-xs text-muted-foreground">
            {t(`${L}.board.dropHere`)}
          </p>
        )}
      </Column>
    );
  };

  return (
    <div className="space-y-4">
      {header}
      {tabs}
      <BoardSummary
        report={data}
        onlyIssues={onlyIssues}
        onToggleIssues={() => setOnlyIssues((v) => !v)}
      />

      <div className="-mx-4 snap-x overflow-x-auto px-4 pb-2 sm:mx-0 sm:px-0">
        <div className="flex items-start gap-3">
          <Column
            tone="queue"
            count={queue.length}
            dropTo={null}
            dragging={dragging}
            onDrop={() => undefined}
            header={
              <div>
                <p className="text-sm font-semibold">{t(`${L}.queue.title`)}</p>
                <p className="text-xs text-muted-foreground">{t(`${L}.board.queueHint`)}</p>
              </div>
            }
          >
            {queue.length ? (
              queue.map((o) => card(o, true))
            ) : (
              <p className="flex flex-1 flex-col items-center justify-center gap-1.5 px-3 py-6 text-center text-xs text-muted-foreground">
                <CheckCircle2 className="size-5 text-emerald-500" />
                {t(`${L}.queue.empty`)}
              </p>
            )}
          </Column>

          {working.map((d) => driverColumn(d, false))}
          {absentHolding.map((d) => driverColumn(d, true))}

          {working.length === 0 && absentHolding.length === 0 ? (
            <div className="flex w-72 shrink-0 items-center justify-center rounded-2xl border border-dashed border-border/70 p-6 text-center text-sm text-muted-foreground">
              {data.drivers.length ? t(`${L}.noneWorkingYet`) : t(`${L}.noDrivers`)}
            </div>
          ) : null}
        </div>
      </div>

      {absentFree.length ? (
        <p className="text-xs text-muted-foreground">
          <span className="font-medium text-foreground/70">{t(`${L}.offSection`)}:</span>{" "}
          {absentFree
            .map((d) => {
              const p = driverPresenceLabel(d);
              return d.presence === "left"
                ? `${d.workerName} (${t(p.key, { time: p.time ? formatTimeOf(p.time) : "" })})`
                : d.workerName;
            })
            .join(", ")}
        </p>
      ) : null}

      <AssignDriverDialog
        target={assignTarget}
        drivers={data.drivers}
        now={now}
        onClose={() => setAssignTarget(null)}
      />
    </div>
  );
}
