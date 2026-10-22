import { useMemo, useState, type ReactNode } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  Car,
  Check,
  CheckCircle2,
  ChevronDown,
  List,
  Map as MapIcon,
  MapPin,
  Phone,
  RefreshCw,
  WifiOff,
  UserPlus,
} from "lucide-react";
import {
  PageHeader,
  LoadingState,
  ErrorAlert,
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
  attentionActions,
  attentionText,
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
import { formatTimeOf } from "@/modules/attendance";
import { formatRemaining } from "@/modules/notifications/lib/notification-format";
import { ordersApi } from "@/modules/orders/api/orders.api";
import { appToast, getErrorMessage } from "@/lib/app-toast";
import { cn } from "@/lib/utils";
import { useTranslation, useFormatDate } from "@/i18n";
import { OrderBadges } from "@/pages/tasks/taskCardParts";

const L = "operations.logistics";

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

/** Buyurtmaning vaqti: kechikkan bo'lsa qancha, aks holda kelishilgan vaqt. */
function useWhen() {
  const { t } = useTranslation();
  const { formatDateTime } = useFormatDate();
  const duration = useDuration();
  return (o: LogisticsOrderCard, now: number) => {
    if (o.urgency === "overdue") {
      const m = minutesSince(o.deadlineAt ?? o.scheduledAt, now) ?? 0;
      return { text: t(`${L}.queue.overdueBy`, { duration: duration(m) }), tone: "bad" as const };
    }
    if (o.scheduledAt) {
      return {
        text: formatDateTime(o.scheduledAt),
        tone: o.urgency === "today" ? ("warn" as const) : ("muted" as const),
      };
    }
    return { text: t(`${L}.queue.noTime`), tone: "muted" as const };
  };
}

function PhaseTag({ phase }: { phase: "pickup" | "delivery" }) {
  const { t } = useTranslation();
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 text-[11px] font-medium",
        phase === "pickup"
          ? "text-amber-700 dark:text-amber-300"
          : "text-violet-700 dark:text-violet-300",
      )}
    >
      <span
        className={cn(
          "size-1.5 rounded-full",
          phase === "pickup" ? "bg-amber-500" : "bg-violet-500",
        )}
      />
      {phase === "pickup" ? t(`${L}.phasePickup`) : t(`${L}.phaseDelivery`)}
    </span>
  );
}

function SectionTitle({ title, count, aside }: { title: string; count?: number; aside?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/60 px-4 py-3">
      <h2 className="text-sm font-semibold tracking-tight">
        {title}
        {count != null ? (
          <span className="ml-1.5 font-normal text-muted-foreground">{count}</span>
        ) : null}
      </h2>
      {aside}
    </div>
  );
}

// ────────────────────────────── Diqqat ──────────────────────────────

/**
 * «Diqqat talab qiladi» — xulosa JUMLA emas, AMAL ro'yxati: har band nima
 * bo'lganini va bitta tugmani beradi. Qoidalar serverda
 * (`logistics-rules.ts`), chegaralar korxona sozlamasidan.
 */
function AttentionPanel({
  report,
  onAssign,
}: {
  report: LogisticsReport;
  onAssign: (order: LogisticsOrderCard) => void;
}) {
  const { t } = useTranslation();
  const duration = useDuration();
  const items = report.attention;

  const orderById = useMemo(() => {
    const map = new Map<string, LogisticsOrderCard>();
    for (const o of [...report.unassigned.pickup, ...report.unassigned.delivery]) map.set(o.id, o);
    for (const d of report.drivers) for (const o of driverRoute(d)) map.set(o.id, o);
    return map;
  }, [report]);

  if (!items.length) {
    return (
      <Card>
        <CardContent className="flex items-center gap-3 p-4">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
            <CheckCircle2 className="size-5" />
          </span>
          <div className="min-w-0">
            <p className="text-sm font-semibold">{t(`${L}.attention.allClear`)}</p>
            <p className="text-xs text-muted-foreground">{t(`${L}.attention.allClearHint`)}</p>
          </div>
        </CardContent>
      </Card>
    );
  }

  const bad = items.some((i) => i.severity === "bad");
  const firstOrderOf = (item: LogisticsAttentionItem) => {
    if (item.orderId) return orderById.get(item.orderId) ?? null;
    const driver = report.drivers.find((d) => d.workerId === item.driverId);
    return driver ? (driverRoute(driver)[0] ?? null) : null;
  };

  return (
    <Card className={cn(bad ? "border-red-200 dark:border-red-900/60" : "border-amber-200 dark:border-amber-900/60")}>
      <CardContent className="p-0">
        <div className="flex items-center gap-2.5 px-4 py-3">
          <span
            className={cn(
              "flex size-8 shrink-0 items-center justify-center rounded-full",
              bad
                ? "bg-destructive/10 text-destructive"
                : "bg-amber-500/10 text-amber-600 dark:text-amber-400",
            )}
          >
            <AlertTriangle className="size-4" />
          </span>
          <h2 className="text-sm font-semibold">
            {t(`${L}.attention.title`)}
            <span className="ml-1.5 font-normal text-muted-foreground">{items.length}</span>
          </h2>
        </div>
        <ul className="divide-y divide-border/60 border-t border-border/60">
          {items.map((item, i) => {
            const text = attentionText(item, t, duration);
            const order = firstOrderOf(item);
            return (
              <li
                key={`${item.kind}-${item.orderId ?? item.driverId}-${i}`}
                className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center"
              >
                <span
                  className={cn(
                    "hidden size-2 shrink-0 rounded-full sm:block",
                    item.severity === "bad" ? "bg-red-500" : "bg-amber-500",
                  )}
                />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">
                    {item.orderId ? (
                      <Link to={`/orders/${item.orderId}`} className="hover:underline">
                        {text.title}
                      </Link>
                    ) : (
                      text.title
                    )}
                  </p>
                  <p
                    className={cn(
                      "text-xs",
                      item.severity === "bad"
                        ? "text-red-700 dark:text-red-300"
                        : "text-amber-800 dark:text-amber-200",
                    )}
                  >
                    {text.detail}
                  </p>
                </div>
                <div className="flex shrink-0 flex-wrap gap-1.5">
                  {attentionActions(item).map((action) => {
                    if ((action === "assign" || action === "reassign") && order) {
                      return (
                        <Button key={action} size="sm" onClick={() => onAssign(order)}>
                          <UserPlus className="size-3.5" />
                          {action === "assign"
                            ? t(`${L}.assign`)
                            : t(`${L}.attention.reassign`)}
                        </Button>
                      );
                    }
                    if (action === "call" && item.driverPhone) {
                      return (
                        <Button key={action} size="sm" variant="outline" asChild>
                          <a href={`tel:${item.driverPhone}`}>
                            <Phone className="size-3.5" />
                            {t(`${L}.attention.call`)}
                          </a>
                        </Button>
                      );
                    }
                    if (action === "open" && item.orderId) {
                      return (
                        <Button key={action} size="sm" variant="outline" asChild>
                          <Link to={`/orders/${item.orderId}`}>{t(`${L}.attention.open`)}</Link>
                        </Button>
                      );
                    }
                    return null;
                  })}
                </div>
              </li>
            );
          })}
        </ul>
      </CardContent>
    </Card>
  );
}

// ────────────────────────────── Bugun ──────────────────────────────

function TodayStrip({ report }: { report: LogisticsReport }) {
  const { t } = useTranslation();
  const p = todayProgress(report);
  const s = report.summary;
  const stats = [
    { key: "working", value: s.driversWorking, cls: "text-foreground" },
    { key: "onRoad", value: s.driversOnRoad, cls: "text-sky-700 dark:text-sky-300" },
    { key: "idle", value: s.driversIdle, cls: "text-emerald-700 dark:text-emerald-300" },
    { key: "off", value: s.driversOff + s.driversLeft, cls: "text-muted-foreground" },
  ];
  return (
    <Card>
      <CardContent className="grid gap-4 p-4 md:grid-cols-[minmax(0,1fr)_auto] md:items-center">
        <div className="min-w-0 space-y-2">
          <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
            <span className="text-xs font-medium text-muted-foreground">
              {t(`${L}.today.title`)}
            </span>
            {p.planned > 0 ? (
              <>
                <span className="text-2xl font-semibold tabular-nums tracking-tight">
                  {p.done}
                  <span className="text-base font-normal text-muted-foreground"> / {p.planned}</span>
                </span>
                <span className="text-sm text-muted-foreground">{t(`${L}.today.done`)}</span>
              </>
            ) : (
              <span className="text-sm text-muted-foreground">{t(`${L}.today.empty`)}</span>
            )}
          </div>
          {p.planned > 0 ? (
            <>
              <div className="h-2 overflow-hidden rounded-full bg-muted">
                <div
                  className="h-full rounded-full bg-emerald-500 transition-[width]"
                  style={{ width: `${p.percent}%` }}
                />
              </div>
              <p className="text-xs text-muted-foreground">
                {t(`${L}.today.pickedUp`, { count: report.today.pickedUp })}
                {" · "}
                {t(`${L}.today.delivered`, { count: report.today.delivered })}
              </p>
            </>
          ) : null}
        </div>
        <div className="grid grid-cols-4 gap-1 rounded-xl bg-muted/50 p-1 md:w-88">
          {stats.map((st) => (
            <div key={st.key} className="rounded-lg px-2 py-1.5 text-center">
              <p className={cn("text-lg font-semibold tabular-nums leading-tight", st.cls)}>
                {st.value}
              </p>
              <p className="truncate text-[11px] text-muted-foreground">
                {t(`${L}.team.${st.key}`)}
              </p>
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}

// ────────────────────────────── Navbat ──────────────────────────────

type QueueFilter = "all" | "pickup" | "delivery";

function QueueCard({
  report,
  now,
  onAssign,
}: {
  report: LogisticsReport;
  now: number;
  onAssign: (order: LogisticsOrderCard) => void;
}) {
  const { t } = useTranslation();
  const when = useWhen();
  const [filter, setFilter] = useState<QueueFilter>("all");
  const { pickup, delivery } = report.unassigned;
  const all = useMemo(() => {
    const rank = (o: LogisticsOrderCard) =>
      o.urgency === "overdue" ? 0 : o.isUrgent ? 1 : o.urgency === "today" ? 2 : 3;
    const time = (o: LogisticsOrderCard) =>
      new Date(o.deadlineAt ?? o.scheduledAt ?? 8.64e15).getTime();
    return [...pickup, ...delivery].sort((a, b) => rank(a) - rank(b) || time(a) - time(b));
  }, [pickup, delivery]);
  const shown = filter === "all" ? all : all.filter((o) => o.phase === filter);

  const filters: { key: QueueFilter; label: string; count: number }[] = [
    { key: "all", label: t(`${L}.queue.all`), count: all.length },
    { key: "pickup", label: t(`${L}.phasePickup`), count: pickup.length },
    { key: "delivery", label: t(`${L}.phaseDelivery`), count: delivery.length },
  ];

  return (
    <Card className="overflow-hidden">
      <CardContent className="p-0">
        <SectionTitle
          title={t(`${L}.queue.title`)}
          count={all.length}
          aside={
            all.length ? (
              <div className="flex gap-1">
                {filters.map((f) => (
                  <button
                    key={f.key}
                    type="button"
                    onClick={() => setFilter(f.key)}
                    className={cn(
                      "rounded-full px-2.5 py-1 text-xs transition-colors",
                      filter === f.key
                        ? "bg-foreground text-background"
                        : "text-muted-foreground hover:bg-muted",
                    )}
                  >
                    {f.label} <span className="tabular-nums opacity-70">{f.count}</span>
                  </button>
                ))}
              </div>
            ) : null
          }
        />
        {shown.length === 0 ? (
          <div className="flex flex-col items-center gap-1.5 px-4 py-10 text-center">
            <CheckCircle2 className="size-6 text-emerald-500" />
            <p className="text-sm text-muted-foreground">{t(`${L}.queue.empty`)}</p>
          </div>
        ) : (
          <ul className="divide-y divide-border/60">
            {shown.map((o) => {
              const w = when(o, now);
              return (
                <li
                  key={`${o.phase}-${o.id}`}
                  className={cn(
                    "flex items-center gap-3 border-l-[3px] px-4 py-2.5",
                    o.urgency === "overdue"
                      ? "border-l-red-500"
                      : o.urgency === "today"
                        ? "border-l-amber-400"
                        : "border-l-transparent",
                  )}
                >
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <div className="flex min-w-0 items-baseline gap-2">
                      <Link
                        to={`/orders/${o.id}`}
                        className="shrink-0 text-sm font-semibold tabular-nums hover:underline"
                      >
                        #{o.orderNumber}
                      </Link>
                      <span className="min-w-0 truncate text-sm">{o.customerName}</span>
                      <span
                        className={cn(
                          "ml-auto shrink-0 text-xs tabular-nums",
                          w.tone === "bad"
                            ? "font-medium text-red-600 dark:text-red-400"
                            : w.tone === "warn"
                              ? "text-amber-700 dark:text-amber-300"
                              : "text-muted-foreground",
                        )}
                      >
                        {w.text}
                      </span>
                    </div>
                    <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
                      <PhaseTag phase={o.phase} />
                      {o.orphan ? (
                        <Badge variant="danger" className="text-[10px]">
                          {t(`${L}.orphanBadge`)}
                        </Badge>
                      ) : null}
                      <OrderBadges orderType={o.orderType} isUrgent={o.isUrgent} reason={null} />
                      {o.address ? (
                        <span className="min-w-0 truncate text-xs text-muted-foreground">
                          {o.address}
                        </span>
                      ) : null}
                    </div>
                  </div>
                  <Button
                    size="sm"
                    variant="outline"
                    className="shrink-0"
                    onClick={() => onAssign(o)}
                  >
                    <UserPlus className="size-3.5" />
                    <span className="hidden sm:inline">{t(`${L}.assign`)}</span>
                  </Button>
                </li>
              );
            })}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}

// ────────────────────────────── Haydovchilar ──────────────────────────────

function SignalBadge({
  driver,
  limit,
  now,
}: {
  driver: LogisticsDriver;
  limit: number;
  now: number;
}) {
  const { t } = useTranslation();
  const duration = useDuration();
  const state = signalState(driver, limit, now);
  if (state === "none") return null;
  const m = minutesSince(driver.location?.at ?? null, now) ?? 0;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 text-[11px]",
        state === "fresh" ? "text-emerald-700 dark:text-emerald-400" : "text-amber-700 dark:text-amber-300",
      )}
    >
      {state === "fresh" ? <MapPin className="size-3" /> : <WifiOff className="size-3" />}
      {state === "fresh"
        ? m < 1
          ? t(`${L}.driver.signalNow`)
          : t(`${L}.driver.signalAgo`, { duration: duration(m) })
        : t(`${L}.driver.signalLost`, { duration: duration(m) })}
    </span>
  );
}

/** Haydovchining holati — hozirgi qadam va qancha vaqtdan beri. */
function StatusChip({ driver, now }: { driver: LogisticsDriver; now: number }) {
  const { t } = useTranslation();
  const duration = useDuration();
  const n = driverNow(driver, now);
  if (driver.presence !== "working" && !n.current) {
    return (
      <span className="inline-flex items-center rounded-full bg-muted px-2 py-0.5 text-[11px] text-muted-foreground">
        {t(`${L}.presence.${driver.presence}`)}
      </span>
    );
  }
  if (!n.current) {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-medium text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200">
        <span className="size-1.5 rounded-full bg-emerald-500" />
        {t(`${L}.presence.idle`)}
      </span>
    );
  }
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium",
        n.moving
          ? "bg-sky-100 text-sky-800 dark:bg-sky-950/50 dark:text-sky-200"
          : "bg-amber-100 text-amber-900 dark:bg-amber-950/50 dark:text-amber-100",
      )}
    >
      <span className={cn("size-1.5 rounded-full", n.moving ? "bg-sky-500" : "bg-amber-500")} />
      {stepLabel(t, n.current)}
      {n.minutes != null ? <span className="font-normal opacity-80">· {duration(n.minutes)}</span> : null}
    </span>
  );
}

function RouteList({
  driver,
  now,
  onAssign,
}: {
  driver: LogisticsDriver;
  now: number;
  onAssign: (order: LogisticsOrderCard) => void;
}) {
  const { t } = useTranslation();
  const when = useWhen();
  const route = driverRoute(driver);
  if (!route.length) {
    return (
      <p className="px-4 pb-3 text-xs text-muted-foreground sm:pl-15">
        {t(`${L}.driver.noOrders`)}
      </p>
    );
  }
  return (
    <ol className="space-y-1.5 px-4 pb-3 sm:pl-15">
      {route.map((o, i) => {
        const w = when(o, now);
        return (
          <li key={`${o.phase}-${o.id}`} className="flex items-start gap-2.5 rounded-lg bg-muted/40 px-3 py-2">
            <span className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full bg-background text-[10px] font-semibold tabular-nums ring-1 ring-border">
              {i + 1}
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex min-w-0 items-baseline gap-2">
                <Link to={`/orders/${o.id}`} className="shrink-0 text-sm font-semibold tabular-nums hover:underline">
                  #{o.orderNumber}
                </Link>
                <span className="min-w-0 truncate text-sm">{o.customerName}</span>
                <span
                  className={cn(
                    "ml-auto shrink-0 text-[11px] tabular-nums",
                    w.tone === "bad" ? "font-medium text-red-600 dark:text-red-400" : "text-muted-foreground",
                  )}
                >
                  {w.text}
                </span>
              </div>
              <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-muted-foreground">
                <PhaseTag phase={o.phase} />
                <span>{stepLabel(t, o)}</span>
                {o.address ? <span className="min-w-0 truncate">{o.address}</span> : null}
              </div>
            </div>
            {o.step === "assigned" ? (
              <Button
                size="sm"
                variant="ghost"
                className="h-7 shrink-0 px-2 text-[11px]"
                onClick={() => onAssign(o)}
                aria-label={t(`${L}.reassign`)}
              >
                <UserPlus className="size-3.5" />
                <span className="hidden sm:inline">{t(`${L}.reassign`)}</span>
              </Button>
            ) : null}
          </li>
        );
      })}
    </ol>
  );
}

function DriverRow({
  driver,
  report,
  now,
  onAssign,
}: {
  driver: LogisticsDriver;
  report: LogisticsReport;
  now: number;
  onAssign: (order: LogisticsOrderCard) => void;
}) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const n = driverNow(driver, now);
  const absent = driver.presence !== "working";
  const presence = driverPresenceLabel(driver);
  const dot = absent
    ? "bg-muted-foreground/40"
    : !n.current
      ? "bg-emerald-500"
      : n.moving
        ? "bg-sky-500"
        : "bg-amber-500";

  const facts = [
    n.next ? t(`${L}.driver.next`, { number: n.next.orderNumber }) : null,
    driver.totalActive > 1 ? t(`${L}.driver.total`, { count: driver.totalActive }) : null,
    driver.doneToday > 0 ? t(`${L}.driver.doneToday`, { count: driver.doneToday }) : null,
  ].filter(Boolean);

  return (
    <li className={cn(absent && driver.totalActive > 0 && "bg-amber-50/60 dark:bg-amber-950/20")}>
      <div className="flex items-start gap-3 px-4 py-3">
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className="flex min-w-0 flex-1 items-start gap-3 text-left"
          aria-expanded={open}
        >
          <span className="relative mt-0.5 shrink-0">
            <span className="flex size-9 items-center justify-center rounded-full bg-muted text-xs font-semibold text-muted-foreground">
              {initials(driver.workerName)}
            </span>
            <span className={cn("absolute -bottom-0.5 -right-0.5 size-3 rounded-full ring-2 ring-card", dot)} />
          </span>
          <span className="min-w-0 flex-1 space-y-1">
            <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <span className="truncate text-sm font-semibold">{driver.workerName}</span>
              <StatusChip driver={driver} now={now} />
            </span>
            {n.current ? (
              <span className="block truncate text-xs text-foreground/80">
                #{n.current.orderNumber} {n.current.customerName}
                {n.current.address ? (
                  <span className="text-muted-foreground"> · {n.current.address}</span>
                ) : null}
              </span>
            ) : null}
            <span className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11px] text-muted-foreground">
              {absent || !driver.vehicle ? (
                <span>{t(presence.key, { time: presence.time ? formatTimeOf(presence.time) : "" })}</span>
              ) : null}
              {driver.vehicle ? (
                <span className="inline-flex items-center gap-1">
                  <Car className="size-3" />
                  {driver.vehicle.name}
                  {driver.vehicle.plateNumber ? ` · ${driver.vehicle.plateNumber}` : ""}
                </span>
              ) : null}
              <SignalBadge driver={driver} limit={report.limits.signalMinutes} now={now} />
              {facts.map((f) => (
                <span key={f}>{f}</span>
              ))}
              {absent && driver.totalActive > 0 ? (
                <span className="font-medium text-amber-800 dark:text-amber-200">
                  {t(`${L}.absentHolds`, { count: driver.totalActive })}
                </span>
              ) : null}
            </span>
          </span>
        </button>
        <div className="flex shrink-0 items-center gap-0.5">
          <Button size="icon" variant="ghost" className="size-8" asChild>
            <a href={`tel:${driver.phone}`} aria-label={t(`${L}.attention.call`)}>
              <Phone className="size-4" />
            </a>
          </Button>
          <Button
            size="icon"
            variant="ghost"
            className="size-8"
            onClick={() => setOpen((v) => !v)}
            aria-label={t(`${L}.driver.route`)}
          >
            <ChevronDown className={cn("size-4 transition-transform", open && "rotate-180")} />
          </Button>
        </div>
      </div>
      {open ? <RouteList driver={driver} now={now} onAssign={onAssign} /> : null}
    </li>
  );
}

function DriversCard({
  report,
  now,
  onAssign,
}: {
  report: LogisticsReport;
  now: number;
  onAssign: (order: LogisticsOrderCard) => void;
}) {
  const { t } = useTranslation();
  const working = report.drivers.filter((d) => d.presence === "working");
  const absent = report.drivers.filter((d) => d.presence !== "working");
  const holding = absent.filter((d) => d.totalActive > 0);
  const [showAbsent, setShowAbsent] = useState(false);

  return (
    <Card className="overflow-hidden">
      <CardContent className="p-0">
        <SectionTitle title={t(`${L}.drivers.title`)} count={report.drivers.length} />
        {report.drivers.length === 0 ? (
          <p className="px-4 py-10 text-center text-sm text-muted-foreground">{t(`${L}.noDrivers`)}</p>
        ) : (
          <>
            <p className="bg-muted/30 px-4 py-1.5 text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
              {t(`${L}.workingSection`)} · {working.length}
            </p>
            {working.length ? (
              <ul className="divide-y divide-border/60">
                {working.map((d) => (
                  <DriverRow key={d.workerId} driver={d} report={report} now={now} onAssign={onAssign} />
                ))}
              </ul>
            ) : (
              <p className="px-4 py-6 text-center text-sm text-muted-foreground">{t(`${L}.noneWorkingYet`)}</p>
            )}
            {absent.length ? (
              <>
                <button
                  type="button"
                  onClick={() => setShowAbsent((v) => !v)}
                  className="flex w-full items-center justify-between border-t border-border/60 bg-muted/30 px-4 py-1.5 text-left text-[11px] font-medium uppercase tracking-wide text-muted-foreground"
                >
                  <span>
                    {t(`${L}.offSection`)} · {absent.length}
                  </span>
                  <ChevronDown className={cn("size-3.5 transition-transform", showAbsent && "rotate-180")} />
                </button>
                {/* Qo'lida buyurtmasi bor ishda emaslar — doim ko'rinadi. */}
                {(showAbsent ? absent : holding).length ? (
                  <ul className="divide-y divide-border/60">
                    {(showAbsent ? absent : holding).map((d) => (
                      <DriverRow key={d.workerId} driver={d} report={report} now={now} onAssign={onAssign} />
                    ))}
                  </ul>
                ) : null}
              </>
            ) : null}
          </>
        )}
      </CardContent>
    </Card>
  );
}

// ────────────────────────────── Tayinlash ──────────────────────────────

/**
 * Kimga berish — tavsiya tartibida (`rankDrivers`): ishda va bo'sh, keyin
 * band, oxirida ishda emaslar; guruh ichida mijozga yaqini. Ishda
 * bo'lmagan yashirilmaydi — operator uni chaqirishi mumkin.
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
  const queryClient = useQueryClient();
  const close = () => {
    onClose();
    setDriverId("");
  };
  const phase = target?.phase ?? "pickup";
  const isReassign = !!target && target.step !== "pool";
  const candidates = target ? rankDrivers(target, drivers) : [];

  const assign = useMutation({
    mutationFn: async () => {
      if (!target || !driverId) return;
      if (phase === "pickup") return ordersApi.assignPickupDriver(target.id, driverId);
      return ordersApi.assignDeliveryDriver(target.id, { deliveryDriverId: driverId });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["operations"] });
      queryClient.invalidateQueries({ queryKey: ["orders"] });
      appToast.success(
        phase === "pickup" ? "toast.orders.pickupDriverAssigned" : "toast.orders.deliveryDriverAssigned",
      );
      close();
    },
    onError: appToast.fromError,
  });

  const tierTitle = [
    t(`${L}.assignGroup.free`),
    t(`${L}.assignGroup.busy`),
    t(`${L}.offSection`),
  ];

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
              <p className="text-sm font-medium">
                #{target.orderNumber} · {target.customerName}
              </p>
              <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground">
                <PhaseTag phase={target.phase} />
                {target.address ? <span>{target.address}</span> : null}
              </p>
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
          <Button type="button" disabled={!driverId || assign.isPending} onClick={() => assign.mutate()}>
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

/**
 * «Ro'yxat | Xaritada» — mijozlar sahifasidagi naqsh. Ko'rinish URL'da
 * (`view=map`).
 */
function LogisticsViewTabs({ view, onChange }: { view: "list" | "map"; onChange: (v: string) => void }) {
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
        <PageHeader title={t(`${L}.title`)} description={t("driverTracking.description")} />
        <LogisticsViewTabs view={view} onChange={setView} />
        <DriversMap />
      </div>
    );
  }
  return <LogisticsBoard tabs={<LogisticsViewTabs view={view} onChange={setView} />} />;
}

/**
 * Dispetcher taxtasi. Tartib — operatorning savollari bo'yicha:
 * 1) nima diqqat talab qiladi (amal bilan), 2) kun qanday ketyapti,
 * 3) kim haydovchi kutyapti va 4) haydovchilar hozir nima qilyapti.
 * Ilgari sakkizta raqamli karta, so'ng bitta jumla turardi — ikkalasi
 * ham «nima qilishim kerak?» degan savolga javob bermasdi.
 */
function LogisticsBoard({ tabs }: { tabs: ReactNode }) {
  const { t } = useTranslation();
  const { formatDateTime } = useFormatDate();
  const { data, isLoading, isFetching, refetch, error, dataUpdatedAt } = useLogisticsOps();
  const [assignTarget, setAssignTarget] = useState<LogisticsOrderCard | null>(null);
  // «Qancha vaqtdan beri» ma'lumot kelgan paytga nisbatan — har render'da
  // soat o'zgarib, raqamlar sakramasin.
  const now = dataUpdatedAt || Date.now();

  const header = (
    <PageHeader
      title={t(`${L}.title`)}
      description={t(`${L}.description`)}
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

  return (
    <div className="space-y-4">
      {header}
      {tabs}
      <AttentionPanel report={data} onAssign={setAssignTarget} />
      <TodayStrip report={data} />
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
        <QueueCard report={data} now={now} onAssign={setAssignTarget} />
        <DriversCard report={data} now={now} onAssign={setAssignTarget} />
      </div>
      <AssignDriverDialog
        target={assignTarget}
        drivers={data.drivers}
        now={now}
        onClose={() => setAssignTarget(null)}
      />
    </div>
  );
}
