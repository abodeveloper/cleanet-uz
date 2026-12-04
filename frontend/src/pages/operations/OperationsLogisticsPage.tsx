import { dispatchBlockKey, useCallDrivers, useDispatchSettings } from "@/modules/dispatch";
import { useMemo, useState, type ReactNode } from "react";
import { Link, Navigate, useSearchParams } from "react-router-dom";
import {
  AlertTriangle,
  Car,
  CheckCircle2,
  ChevronRight,
  Clock3,
  Inbox,
  Info,
  MapPin,
  MapPinOff,
  Navigation,
  Package,
  Truck,
  UserPlus,
  UserX,
  Users,
  IdCard,
  Warehouse,
  WifiOff,
  type LucideIcon,
  Map as MapIcon,
  Phone,
  PhoneCall,
  RefreshCw,
  Scale,
  PauseCircle,
  Undo2,
  Workflow,
} from "lucide-react";
import {
  ConfirmDialog,
  PageHeader,
  LoadingState,
  ErrorAlert,
  UserAvatar,
} from "@/components/common";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  attentionActions,
  attentionText,
  demandText,
  deskAttention,
  deskRows,
  driverLoad,
  findOrder,
  offDuty,
  queueRows,
  todayProgress,
  useLogisticsOps,
  type DeskAttention,
  type DriverDeskState,
  type LogisticsAttentionItem,
  type LogisticsDemand,
  driverDutyPending,
  type LogisticsDriver,
  type LogisticsOrderCard,
  type LogisticsReport,
} from "@/modules/operations";
import {
  etaText,
  useDriversLive,
  useVehicles,
  vehicleStatus,
  vehicleTitle,
} from "@/modules/driver-tracking";
import { getErrorMessage } from "@/lib/app-toast";
import { useAuthStore } from "@/stores/auth-store";
import { cn } from "@/lib/utils";
import { useTranslation, useFormatDate } from "@/i18n";
import { OrderBadges } from "@/pages/tasks/taskCardParts";
import { AssignDriverDialog } from "./logistics/AssignDriverDialog";
import { DeskStateText } from "./logistics/DeskStateText";
import { DriverDetailSheet } from "./logistics/DriverDetailSheet";
import { RejectReturnDialog } from "./logistics/RejectReturnDialog";
import {
  D,
  L,
  PHASE_TONE,
  useDuration,
  useDriverSubline,
  usePresenceText,
  useSideIssue,
  useWhen,
} from "./logistics/logistics-hooks";
import { AttentionTile, DriverAvatar, PhaseBadge, ToneDot } from "./logistics/logistics-ui";
import { FailedVisitTile } from "./logistics/FailedVisitTile";
import { useManagerAccess } from '@/lib/use-manager-access';

/**
 * «Logistika — Bugun»: nazoratchi ekrani. Uchta savol, tepadan pastga:
 *  1. nima joyida emas (amallar ro'yxati, har band o'z tugmasi bilan);
 *  2. har haydovchi hozir nima qilyapti (BITTA qator, bosilsa tafsilot);
 *  3. hech kimga berilmagan ish va kimga bersa bo'ladi.
 * Mantiq — `modules/operations/logistics-desk.ts`.
 *
 * Tarixi: raqamli kartalar, bitta jumla, ro'yxatlar to'plami va
 * haydovchi-ustunli kanban — to'rttasi ham rad etilgan: «kim ishda, nima
 * qilyapti — bilmayapman, hammasi qorishib ketgan». Kanban'dagi sudrab
 * tashlash ham ketdi — tayinlash faqat oyna orqali.
 */
export function OperationsLogisticsPage() {
  const { t } = useTranslation();
  const { formatDateTime } = useFormatDate();
  const { data, isLoading, isFetching, refetch, error, dataUpdatedAt } =
    useLogisticsOps();
  const live = useDriversLive();
  const [handOff, setHandOff] = useState<{
    fromId: string;
    fromName: string;
    orders: LogisticsOrderCard[];
    staying: LogisticsOrderCard[];
  } | null>(null);
  const [assignTarget, setAssignTarget] = useState<LogisticsOrderCard | null>(
    null,
  );
  const [openDriverId, setOpenDriverId] = useState<string | null>(null);
  const [rejectTarget, setRejectTarget] =
    useState<LogisticsAttentionItem | null>(null);
  // Eski havola (`?view=map`) — xarita endi alohida sahifa.
  const [searchParams] = useSearchParams();
  const legacyMap = searchParams.get("view") === "map";
  // «Qancha vaqtdan beri» ma'lumot kelgan paytga nisbatan — raqamlar sakramasin.
  const now = dataUpdatedAt;

  // Mijozgacha yo'l bo'ylab qolgani — xarita bilan BIR manba (`driverTracking.live`).
  const etaByOrder = useMemo(() => {
    const m = new Map<string, string>();
    for (const d of live.data?.drivers ?? []) {
      for (const o of d.orders) if (o.eta) m.set(o.id, etaText(t, o.eta));
    }
    return m;
  }, [live.data, t]);

  const header = (
    <PageHeader
      title={t(`${L}.title`)}
      icon={IdCard}
      description={t(`${D}.description`)}
      meta={
        data
          ? t(`${L}.refreshedAt`, { time: formatDateTime(data.refreshedAt) })
          : null
      }
      action={
        <div className="flex flex-wrap items-center gap-2">
          <DispatchModeChip />
          <Button asChild variant="outline">
            <Link to="/operations/logistics/map">
              <MapIcon className="size-4" />
              {t(`${D}.openMap`)}
            </Link>
          </Button>
          <Button
            type="button"
            variant="outline"
            size="icon"
            aria-label={t("operations.refresh")}
            onClick={() => refetch()}
            disabled={isFetching}
          >
            <RefreshCw className={cn("size-4", isFetching && "animate-spin")} />
          </Button>
        </div>
      }
    />
  );

  if (legacyMap) return <Navigate to="/operations/logistics/map" replace />;
  if (isLoading) return <LoadingState />;
  if (!data) {
    return (
      <div className="space-y-6">
        {header}
        <ErrorAlert message={getErrorMessage(error) ?? t("operations.empty")} />
      </div>
    );
  }

  const rows = deskRows(data, now);
  const openRow = rows.find((r) => r.driver.workerId === openDriverId) ?? null;
  const stateEta = (s: DriverDeskState) =>
    s.order && (s.key === "pickupRoad" || s.key === "deliveryRoad")
      ? (etaByOrder.get(s.order.id) ?? null)
      : null;

  return (
    <div className="space-y-5">
      {header}
      {data.demand ? <DemandStrip demand={data.demand} /> : null}
      {/*
        Kompyuterda IKKI ustun: chapda asosiy savol — haydovchilar (sahifa
        ochilishi bilan ko'rinadi), o'ngda tor ustunda muammolar va navbat.
        Telefonda ustma-ust: muammolar → haydovchilar → navbat (DOM tartibi).
        Ilgari uchta keng karta ketma-ket turib, jadval pastga tushib ketardi.
      */}
      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_380px]">
        <div className="min-w-0 xl:col-start-2 xl:row-start-1">
          <AttentionCard
            report={data}
            onAssign={setAssignTarget}
            onOpenDriver={setOpenDriverId}
            onReject={setRejectTarget}
          />
        </div>
        <div className="min-w-0 xl:col-start-1 xl:row-span-2 xl:row-start-1">
          <DriversCard
            report={data}
            rows={rows}
            stateEta={stateEta}
            onOpen={setOpenDriverId}
          />
        </div>
        <div className="min-w-0 xl:col-start-2 xl:row-start-2">
          <QueueCard report={data} now={now} onAssign={setAssignTarget} />
        </div>
      </div>

      <DriverDetailSheet
        driver={openRow?.driver ?? null}
        state={openRow?.state ?? null}
        attention={data.attention}
        eta={openRow ? stateEta(openRow.state) : null}
        now={now}
        onClose={() => setOpenDriverId(null)}
        onReassign={setAssignTarget}
        onHandOff={(d, orders, staying) =>
          setHandOff({ fromId: d.workerId, fromName: d.workerName, orders, staying })
        }
      />
      <RejectReturnDialog
        item={rejectTarget}
        onClose={() => setRejectTarget(null)}
      />
      <AssignDriverDialog
        target={assignTarget}
        bulk={handOff}
        drivers={data.drivers}
        now={now}
        onClose={() => {
          setAssignTarget(null);
          setHandOff(null);
        }}
      />
    </div>
  );
}

// ────────────────────────────── Haydovchi ehtiyoji ──────────────────────────────

/**
 * «Nechta haydovchi kerak» — sahifa tepasida BITTA qator: xulosa jumla,
 * ostida isboti, yetmasa «Haydovchilarni chaqirish». Ortiqcha haydovchi
 * sokin ko'rinadi — ish haqi asosan buyurtma soniga, bu xavotir emas.
 */
function DemandStrip({ demand }: { demand: LogisticsDemand }) {
  const { t } = useTranslation();
  const duration = useDuration();
  const call = useCallDrivers();
  const [confirming, setConfirming] = useState(false);
  const text = demandText(demand, t, duration);
  const { orders: canDispatch } = useManagerAccess();
  const canCall = canDispatch && demand.status === "short" && demand.callable > 0;
  return (
    <Card className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
      <span
        className={cn(
          "flex size-10 shrink-0 items-center justify-center rounded-xl",
          text.tone === "warn"
            ? "bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300"
            : text.tone === "ok"
              ? "bg-primary/10 text-primary"
              : "bg-muted text-muted-foreground dark:bg-white/10",
        )}
      >
        <Users className="size-5" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold">{text.title}</p>
        {text.detail ? (
          <p className="text-xs text-muted-foreground">{text.detail}</p>
        ) : null}
      </div>
      {canCall ? (
        <Button type="button" variant="outline" onClick={() => setConfirming(true)}>
          <PhoneCall className="size-4" />
          {t(`dispatch.call.action`)}
        </Button>
      ) : null}
      <ConfirmDialog
        open={confirming}
        onOpenChange={setConfirming}
        title={t(`dispatch.call.title`)}
        description={t(`dispatch.call.text`, { count: demand.callable })}
        confirmVariant="default"
        confirmLabel={t(`dispatch.call.confirm`, { count: demand.callable })}
        isLoading={call.isPending}
        onConfirm={() => call.mutate(undefined, { onSuccess: () => setConfirming(false) })}
      />
    </Card>
  );
}

// ────────────────────────────── 1. Nima joyida emas ──────────────────────────────

const ATTENTION_VISIBLE = 4;

/**
 * Xulosa — JUMLA emas, AMAL ro'yxati: har band nima bo'lganini aytadi va
 * yonida o'sha ishni qiladigan tugma turadi. Hammasi joyida bo'lsa —
 * bitta qator.
 */
function AttentionCard({
  report,
  onAssign,
  onOpenDriver,
  onReject,
}: {
  report: LogisticsReport;
  onAssign: (order: LogisticsOrderCard) => void;
  onOpenDriver: (driverId: string) => void;
  onReject: (item: LogisticsAttentionItem) => void;
}) {
  const { t } = useTranslation();
  const duration = useDuration();
  const [expanded, setExpanded] = useState(false);
  const items = deskAttention(report.attention);
  const vehiclesQuery = useVehicles(true);
  const vehicles = vehiclesQuery.data ?? [];
  // Bajarilmagan ishlar ham shu ro'yxatda, TEPADA: mijoz kutib qolgan.
  const failed = report.failedVisits ?? [];
  const rowsAll: ReactNode[] = [
    ...failed.map((r) => (
      <FailedVisitTile key={`failed-${r.order.id}`} row={r} onAssign={onAssign} />
    )),
    ...items.map((entry, i) =>
      entry.type === "item" ? (
        <AttentionRow
          key={`${entry.item.kind}-${entry.item.orderId ?? entry.item.driverId ?? i}`}
          item={entry.item}
          report={report}
          text={attentionText(entry.item, t, duration)}
          onAssign={onAssign}
          onOpenDriver={onOpenDriver}
          onReject={onReject}
        />
      ) : (
        <GroupRow key={`${entry.type}-${i}`} entry={entry} onOpenDriver={onOpenDriver} />
      ),
    ),
  ];
  // Mashina muammolari ham shu YAGONA ro'yxatda (oxirida): tracker jim,
  // signal uzilgan — dispetcher «Mashinalar» ga alohida qaramasin.
  for (const v of vehicles) {
    const st = vehicleStatus(t, v, vehiclesQuery.dataUpdatedAt);
    if (!st.attention) continue;
    rowsAll.push(
      <AttentionTile
        key={`vehicle-${v.id}`}
        icon={Car}
        tone="warn"
        title={vehicleTitle(v)}
        detail={[st.text, v.driver?.fullName].filter(Boolean).join(" · ")}
      >
        {v.driver?.phone ? (
          <Button asChild size="sm" variant="outline">
            <a href={`tel:${v.driver.phone}`}>
              <Phone className="size-3.5" />
              {t(`${L}.attention.call`)}
            </a>
          </Button>
        ) : null}
        <Button asChild size="sm" variant="outline">
          <Link to={`/vehicles/${v.id}`}>{t(`${L}.attention.open`)}</Link>
        </Button>
      </AttentionTile>,
    );
  }
  const total = rowsAll.length;

  if (total === 0) {
    return (
      <Card className="flex items-center gap-3 px-4 py-4">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-emerald-500/10">
          <CheckCircle2 className="size-5 text-emerald-600 dark:text-emerald-400" />
        </span>
        <div>
          <p className="text-sm font-medium">{t(`${D}.attention.allClear`)}</p>
          <p className="text-xs text-muted-foreground">
            {t(`${D}.attention.allClearHint`)}
          </p>
        </div>
      </Card>
    );
  }

  const visible = expanded ? rowsAll : rowsAll.slice(0, ATTENTION_VISIBLE);
  return (
    <Card className="overflow-hidden">
      <SectionHeader
        icon={AlertTriangle}
        tone={
          failed.length > 0 ||
          items.some((e) => e.type !== "item" || e.item.severity === "bad")
            ? "bad"
            : "warn"
        }
        title={t(`${D}.attention.heading`)}
        count={total}
      />
      <ul className="space-y-2 bg-muted/40 p-3">{visible}</ul>
      {total > ATTENTION_VISIBLE ? (
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="w-full border-t border-border px-4 py-2.5 text-left text-xs font-medium text-muted-foreground hover:bg-muted/40"
        >
          {expanded
            ? t(`${D}.attention.less`)
            : t(`${D}.attention.more`, {
                count: total - ATTENTION_VISIBLE,
              })}
        </button>
      ) : null}
    </Card>
  );
}

function AttentionRow({
  item,
  report,
  text,
  onAssign,
  onOpenDriver,
  onReject,
}: {
  item: LogisticsAttentionItem;
  report: LogisticsReport;
  text: { title: string; detail: string };
  onAssign: (order: LogisticsOrderCard) => void;
  onOpenDriver: (driverId: string) => void;
  onReject: (item: LogisticsAttentionItem) => void;
}) {
  const { t } = useTranslation();
  const { orders: canDispatch } = useManagerAccess();
  const order = findOrder(report, item.orderId);
  const actions = attentionActions(item);
  return (
    <AttentionTile
      icon={ATTENTION_ICON[item.kind]}
      tone={item.severity}
      title={text.title}
      detail={text.detail}
    >
      {actions.map((a) => {
        if (a === "call") {
          return item.driverPhone ? (
            <Button key={a} asChild size="sm" variant="outline">
              <a href={`tel:${item.driverPhone}`}>
                <Phone className="size-3.5" />
                {t(`${L}.attention.call`)}
              </a>
            </Button>
          ) : null;
        }
        if (a === "reject") {
          if (!canDispatch) return null;
          return (
            <Button key={a} size="sm" variant="outline" onClick={() => onReject(item)}>
              {t(`${D}.attention.reject`)}
            </Button>
          );
        }
        if (a === "open") {
          return item.orderId ? (
            <Button key={a} asChild size="sm" variant="outline">
              <Link to={`/orders/${item.orderId}`}>
                {t(`${L}.attention.open`)}
              </Link>
            </Button>
          ) : null;
        }
        if (!canDispatch) return null;
        // Berish / boshqaga berish: buyurtma bo'lsa oyna, haydovchi bandi
        // bo'lsa (masalan ishda yo'q odamda buyurtmalar) — uning paneli.
        const label =
          a === "assign"
            ? t(`${D}.attention.assign`)
            : t(`${L}.attention.reassign`);
        if (order) {
          return (
            <Button
              key={a}
              size="sm"
              variant="outline"
              onClick={() => onAssign(order)}
            >
              {label}
            </Button>
          );
        }
        return item.driverId ? (
          <Button
            key={a}
            size="sm"
            variant="outline"
            onClick={() => onOpenDriver(item.driverId!)}
          >
            {label}
          </Button>
        ) : null;
      })}
    </AttentionTile>
  );
}

/** Muammo turi belgisi — matnni o'qimasdan nima haqida ekani ko'rinsin. */
const ATTENTION_ICON: Record<LogisticsAttentionItem["kind"], LucideIcon> = {
  unassigned_overdue: Inbox,
  absent_holds: UserX,
  driver_overdue: Clock3,
  stuck_en_route: Navigation,
  stuck_in_van: Package,
  stuck_handover: Warehouse,
  signal_lost: WifiOff,
  pause_overrun: PauseCircle,
  missing_coords: MapPinOff,
  return_request: Undo2,
  pickup_imbalance: Scale,
};

/** Guruhlangan band: kechikkan berilmaganlar yoki bir haydovchining kechikkanlari. */
function GroupRow({
  entry,
  onOpenDriver,
}: {
  entry: Exclude<DeskAttention, { type: "item" }>;
  onOpenDriver: (driverId: string) => void;
}) {
  const { t } = useTranslation();
  const title =
    entry.type === "queueOverdue"
      ? t(`${D}.attention.queueOverdue`, { count: entry.count })
      : t(`${D}.attention.driverOverdue`, {
          driver: entry.driverName,
          count: entry.orderNumbers.length,
        });
  const detail =
    entry.type === "queueOverdue"
      ? t(`${D}.attention.queueOverdueHint`)
      : entry.orderNumbers.map((n) => `№ ${n}`).join(", ");
  return (
    <AttentionTile
      icon={entry.type === "queueOverdue" ? Inbox : Clock3}
      tone="bad"
      title={title}
      detail={detail}
    >
      {entry.type === "queueOverdue" ? (
        <Button
          size="sm"
          variant="outline"
          onClick={() =>
            document
              .getElementById("logistics-queue")
              ?.scrollIntoView({ behavior: "smooth" })
          }
        >
          {t(`${D}.attention.show`)}
        </Button>
      ) : (
        <>
          <Button
            size="sm"
            variant="outline"
            onClick={() => onOpenDriver(entry.driverId)}
          >
            {t(`${D}.attention.openDriver`)}
          </Button>
          {entry.driverPhone ? (
            <Button asChild size="sm" variant="outline">
              <a href={`tel:${entry.driverPhone}`}>
                <Phone className="size-3.5" />
                {t(`${L}.attention.call`)}
              </a>
            </Button>
          ) : null}
        </>
      )}
    </AttentionTile>
  );
}

// ────────────────────────────── 2. Haydovchilar ──────────────────────────────

/**
 * Har haydovchi — BITTA qator: kim, hozir nima qilyapti (so'z bilan),
 * qo'lida va navbatida qancha, bugun nechta bajardi. Rang faqat holat
 * nuqtasida. Ishda emas va ishi yo'qlar — pastda bitta qator.
 */
function DriversCard({
  report,
  rows,
  stateEta,
  onOpen,
}: {
  report: LogisticsReport;
  rows: { driver: LogisticsDriver; state: DriverDeskState }[];
  stateEta: (s: DriverDeskState) => string | null;
  onOpen: (driverId: string) => void;
}) {
  const { t } = useTranslation();
  const presenceText = usePresenceText();
  const subline = useDriverSubline();
  const off = offDuty(report);
  const [offOpen, setOffOpen] = useState(false);
  const working = report.drivers.filter((d) => d.presence === "working").length;
  // Ishda emaslar HAMMASI sanaladi — qo'lida buyurtmasi bor (jadvalda turgan) ham.
  const notWorking = report.drivers.length - working;
  const sideIssue = useSideIssue(report);
  const p = todayProgress(report);

  return (
    <Card className="overflow-hidden">
      <SectionHeader
        icon={Users}
        title={t(`${D}.drivers.title`)}
        subtitle={[
          t(`${D}.drivers.working`, { count: working }),
          notWorking ? t(`${D}.drivers.off`, { count: notWorking }) : null,
        ]
          .filter(Boolean)
          .join(" · ")}
        aside={
          p.planned > 0 ? (
            <div className="hidden w-44 space-y-1.5 sm:block">
              <p className="text-right text-xs text-muted-foreground">
                {t(`${D}.progress`, { done: p.done, planned: p.planned })}
              </p>
              <div className="h-1.5 overflow-hidden rounded-full bg-muted">
                <div
                  className="h-full rounded-full bg-primary"
                  style={{ width: `${p.percent}%` }}
                />
              </div>
            </div>
          ) : null
        }
      />

      {rows.length === 0 ? (
        <p className="px-4 py-8 text-center text-sm text-muted-foreground">
          {report.drivers.length
            ? t(`${D}.drivers.noneWorking`)
            : t(`${L}.noDrivers`)}
        </p>
      ) : (
        <>
          {/* Telefonda jadval sig'maydi — har haydovchi bitta blok. */}
          <ul className="divide-y divide-border md:hidden">
            {rows.map(({ driver: d, state }) => {
              const load = driverLoad(d);
              return (
                <li key={d.workerId}>
                  <button
                    type="button"
                    onClick={() => onOpen(d.workerId)}
                    className="flex w-full items-start gap-3 px-4 py-3 text-left active:bg-muted/40"
                  >
                    <DriverAvatar
                      name={d.workerName}
                      avatarUrl={d.avatarUrl}
                      muted={d.presence !== "working"}
                    />
                    <div className="min-w-0 flex-1 space-y-1">
                      <p className="flex flex-wrap items-center gap-1.5 truncate text-sm font-medium">
                        <span className="truncate">{d.workerName}</span>
                        {driverDutyPending(d) ? (
                          <span className="shrink-0 rounded-md bg-amber-500/10 px-1.5 py-0.5 text-[10px] font-medium text-amber-800 dark:text-amber-300">
                            {t(`${L}.dutyPendingBadge`)}
                          </span>
                        ) : null}
                      </p>
                      <div className="flex items-start gap-2">
                        <ToneDot tone={state.tone} className="mt-1.5" />
                        <DeskStateText state={state} eta={stateEta(state)} issue={sideIssue(d, state)} />
                      </div>
                      {load.delivery || load.pickup ? (
                        <p className="text-xs text-muted-foreground">
                          {[
                            load.delivery
                              ? t(`${D}.drivers.loadDelivery`, {
                                  count: load.delivery,
                                })
                              : null,
                            load.pickup
                              ? t(`${D}.drivers.loadPickup`, {
                                  count: load.pickup,
                                })
                              : null,
                          ]
                            .filter(Boolean)
                            .join(" · ")}
                        </p>
                      ) : null}
                    </div>
                    <ChevronRight className="mt-2 size-4 shrink-0 text-muted-foreground" />
                  </button>
                </li>
              );
            })}
          </ul>
          <Table className="hidden table-fixed md:table">
            <TableHeader>
              <TableRow>
                <TableHead className="w-[260px]">
                  {t(`${D}.drivers.colDriver`)}
                </TableHead>
                <TableHead>{t(`${D}.drivers.colNow`)}</TableHead>
                <TableHead className="w-[104px]" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map(({ driver: d, state }) => {
                const load = driverLoad(d);
                return (
                  <TableRow
                    key={d.workerId}
                    className="cursor-pointer"
                    onClick={() => onOpen(d.workerId)}
                  >
                    <TableCell>
                      <div className="flex items-center gap-3">
                        <DriverAvatar
                          name={d.workerName}
                          avatarUrl={d.avatarUrl}
                          muted={d.presence !== "working"}
                        />
                        <div className="min-w-0">
                          <p className="flex flex-wrap items-center gap-1.5 truncate text-sm font-medium">
                            <span className="truncate">{d.workerName}</span>
                            {driverDutyPending(d) ? (
                              <span className="shrink-0 rounded-md bg-amber-500/10 px-1.5 py-0.5 text-[10px] font-medium text-amber-800 dark:text-amber-300">
                                {t(`${L}.dutyPendingBadge`)}
                              </span>
                            ) : null}
                          </p>
                          {/* Qo'lidagi ish — ism ostida: alohida ustun «Hozir» ni toraytirib,
                            jumlani to'rt qatorga bo'lib yuborardi. */}
                          <p className="truncate text-xs text-muted-foreground">
                            {[
                              load.delivery
                                ? t(`${D}.drivers.loadDelivery`, {
                                    count: load.delivery,
                                  })
                                : null,
                              load.pickup
                                ? t(`${D}.drivers.loadPickup`, {
                                    count: load.pickup,
                                  })
                                : null,
                              d.doneToday
                                ? t(`${D}.drivers.doneToday`, {
                                    count: d.doneToday,
                                  })
                                : null,
                            ]
                              .filter(Boolean)
                              .join(" · ")}
                          </p>
                          {/* Ishda emaslarda sabab «Hozir» da allaqachon yozilgan — takrorlanmaydi. */}
                          {d.presence === "working" && subline(d) ? (
                            <p className="truncate text-xs text-muted-foreground/80">
                              {subline(d)}
                            </p>
                          ) : null}
                        </div>
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="flex items-start gap-2.5">
                        <ToneDot tone={state.tone} className="mt-1.5" />
                        <DeskStateText state={state} eta={stateEta(state)} issue={sideIssue(d, state)} />
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center justify-end gap-1">
                        <Button
                          asChild
                          size="icon"
                          variant="ghost"
                          className="size-8"
                          aria-label={t(`${D}.panel.map`)}
                          title={t(`${D}.panel.map`)}
                        >
                          <Link
                            to={`/operations/logistics/map?driver=${d.workerId}`}
                            onClick={(e) => e.stopPropagation()}
                          >
                            <MapIcon className="size-4" />
                          </Link>
                        </Button>
                        {d.phone ? (
                          <Button
                            asChild
                            size="icon"
                            variant="ghost"
                            className="size-8"
                            aria-label={t(`${L}.attention.call`)}
                          >
                            <a
                              href={`tel:${d.phone}`}
                              onClick={(e) => e.stopPropagation()}
                            >
                              <Phone className="size-4" />
                            </a>
                          </Button>
                        ) : null}
                        <ChevronRight className="size-4 text-muted-foreground" />
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </>
      )}

      {/* Ishda emas va ishi yo'qlar — bitta yig'ilgan qator, bosilsa
          ro'yxat. Ilgari ismlar uzun matn bo'lib jadval ostiga tizilardi. */}
      {off.length ? (
        <div className="border-t border-border text-xs">
          <button
            type="button"
            onClick={() => setOffOpen((v) => !v)}
            className="flex w-full items-center gap-2 px-4 py-3 text-left text-muted-foreground hover:bg-muted/40"
          >
            <ChevronRight
              className={cn("size-3.5 transition-transform", offOpen && "rotate-90")}
            />
            {t(`${D}.drivers.offDutyCount`, { count: off.length })}
          </button>
          {offOpen ? (
            <ul className="space-y-1.5 px-4 pb-3 pl-9">
              {off.map((d) => (
                <li key={d.workerId} className="flex items-center justify-between gap-3">
                  <span className="truncate text-foreground/80">{d.workerName}</span>
                  <span className="shrink-0 text-muted-foreground">{presenceText(d)}</span>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}
    </Card>
  );
}

// ────────────────────────────── 3. Berilmagan ishlar ──────────────────────────────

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
  const { orders: canDispatch } = useManagerAccess();
  const rows = queueRows(report);

  return (
    <Card id="logistics-queue" className="scroll-mt-4 overflow-hidden">
      <SectionHeader
        icon={Inbox}
        title={t(`${D}.queue.title`)}
        count={rows.length || undefined}
      />
      {rows.length === 0 ? (
        <p className="flex items-center gap-2 px-4 py-4 text-sm text-muted-foreground">
          <CheckCircle2 className="size-4 text-emerald-600 dark:text-emerald-400" />
          {t(`${D}.queue.empty`)}
        </p>
      ) : (
        // Paneldagi buyurtma kartalari bilan BIR uslub: chapda ish turi
        // belgisi, belgili vaqt va manzil qatorlari, pastda tavsiya.
        <ul className="space-y-2 bg-muted/40 p-3">
          {rows.map(({ order: o, suggestion }) => {
            const w = when(o, now);
            const PhaseIcon = o.phase === "pickup" ? Inbox : Truck;
            return (
              <li
                key={`${o.phase}-${o.id}`}
                className="rounded-xl border border-border bg-card p-3 transition-shadow hover:shadow-sm"
              >
                <div className="flex gap-3">
                  <span
                    className={cn(
                      "flex size-9 shrink-0 items-center justify-center rounded-lg",
                      o.late
                        ? "bg-red-500/10 text-red-600 dark:text-red-400"
                        : PHASE_TONE[o.phase],
                    )}
                  >
                    <PhaseIcon className="size-4" />
                  </span>
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <Link
                          to={`/orders/${o.id}`}
                          className="block truncate text-sm font-semibold hover:underline"
                        >
                          № {o.orderNumber} · {o.customerName}
                        </Link>
                        <div className="mt-1">
                          <PhaseBadge phase={o.phase} />
                        </div>
                      </div>
                      <OrderBadges
                        orderType={o.orderType}
                        isUrgent={o.isUrgent}
                        reason={null}
                      />
                    </div>
                    <p
                      className={cn(
                        "flex items-center gap-1.5 text-xs",
                        w.tone === "bad"
                          ? "font-medium text-red-600 dark:text-red-400"
                          : "text-muted-foreground",
                      )}
                    >
                      <Clock3 className="size-3.5 shrink-0" />
                      {w.text}
                    </p>
                    {o.address ? (
                      <p className="flex items-start gap-1.5 text-xs text-muted-foreground">
                        <MapPin className="mt-px size-3.5 shrink-0" />
                        <span className="line-clamp-2">{o.address}</span>
                      </p>
                    ) : null}
                    {/* Avtomatik usulda: tizim nega bermadi — dispetcher shu
                        buyurtma bilan nima qilishni biladi. */}
                    {dispatchBlockKey(o.dispatchBlock) ? (
                      <p className="flex items-start gap-1.5 text-xs text-amber-700 dark:text-amber-400">
                        <Info className="mt-px size-3.5 shrink-0" />
                        <span>{t(dispatchBlockKey(o.dispatchBlock)!)}</span>
                      </p>
                    ) : null}
                    {/* Bugun haydovchi qaytargan — kim va nega: dispetcher
                        o'sha odamga qayta bermaydi. */}
                    {o.returned ? (
                      <p className="flex items-start gap-1.5 text-xs text-muted-foreground">
                        <Undo2 className="mt-px size-3.5 shrink-0" />
                        <span>
                          {[
                            // Sexdan yuklashda olinmay qolgan — haydovchi
                            // qaytarmagan, tizim navbatga qaytargan.
                            o.returned.reason === "not_loaded"
                              ? t(`${D}.queue.notLoaded`, { driver: o.returned.driverName ?? "" })
                              : o.returned.driverName
                                ? t(`${D}.queue.returnedBy`, { driver: o.returned.driverName })
                                : t(`${D}.queue.returned`),
                            o.returned.reason && o.returned.reason !== "not_loaded"
                              ? t(`dispatch.returnReason.${o.returned.reason}`)
                              : null,
                            o.returned.note ? `«${o.returned.note}»` : null,
                          ]
                            .filter(Boolean)
                            .join(" · ")}
                        </span>
                      </p>
                    ) : null}
                  </div>
                </div>
                <div className="mt-3 flex items-center justify-between gap-3 border-t border-border pt-3">
                  {suggestion ? (
                    <div className="flex min-w-0 items-center gap-2">
                      <UserAvatar
                        avatarUrl={suggestion.driver.avatarUrl}
                        fullName={suggestion.driver.workerName}
                        className="size-6 shrink-0"
                        fallbackClassName="bg-primary/10 text-[10px] font-semibold text-primary"
                      />
                      <p className="min-w-0 truncate text-xs text-muted-foreground">
                        {suggestion.distanceKm != null
                          ? t(`${D}.queue.suggest`, {
                              // Faqat ism — tor ustunda familiya masofani kesib qo'yardi.
                              driver:
                                suggestion.driver.workerName.split(/\s+/)[0] ??
                                suggestion.driver.workerName,
                              km: suggestion.distanceKm.toLocaleString("ru-RU"),
                            })
                          : t(`${D}.queue.suggestFree`, {
                              driver:
                                suggestion.driver.workerName.split(/\s+/)[0] ??
                                suggestion.driver.workerName,
                            })}
                      </p>
                    </div>
                  ) : (
                    <span />
                  )}
                  {canDispatch ? (
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-8 shrink-0 gap-1.5"
                      onClick={() => onAssign(o)}
                    >
                      <UserPlus className="size-3.5" />
                      {t(`${D}.queue.give`)}
                    </Button>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}

/**
 * Taqsimlash usuli — dispetcher tizim hozir o'zi buyurtma beryaptimi yoki
 * yo'qmi bilsin. Rahbarga sozlamaga havola (usulni faqat u o'zgartiradi).
 */
function DispatchModeChip() {
  const { t } = useTranslation();
  const isAdmin = useAuthStore((s) => s.user?.role) === "company_admin";
  const { data } = useDispatchSettings();
  if (!data) return null;
  const text =
    data.mode === "auto"
      ? t(`${D}.mode.auto`, { from: data.from, to: data.to })
      : t(`${D}.mode.other`, { mode: t(`dispatch.settings.mode.${data.mode}`) });
  const body = (
    <>
      <Workflow className="size-3.5" />
      {text}
    </>
  );
  const cls =
    "inline-flex h-10 items-center gap-1.5 rounded-md border border-border px-3 text-sm text-muted-foreground dark:border-white/15";
  return isAdmin ? (
    <Link
      to="/settings?tab=rules-logistics"
      className={cn(cls, "hover:bg-muted/50 hover:text-foreground")}
      title={t(`${D}.mode.change`)}
    >
      {body}
    </Link>
  ) : (
    <span className={cls}>{body}</span>
  );
}

/**
 * Bo'lim sarlavhasi — uchala kartada BIR XIL: belgi o'rami, nom, son
 * belgisi va ixtiyoriy o'ng qism. Rang faqat muammo bo'lsa (belgi o'rami).
 */
function SectionHeader({
  icon: Icon,
  title,
  subtitle,
  count,
  tone,
  aside,
}: {
  icon: LucideIcon;
  title: string;
  subtitle?: string;
  count?: number;
  tone?: "bad" | "warn";
  aside?: ReactNode;
}) {
  return (
    <div className="flex items-center gap-3 border-b border-border px-4 py-3">
      <span
        className={cn(
          "flex size-8 shrink-0 items-center justify-center rounded-lg",
          tone === "bad"
            ? "bg-red-500/10 text-red-600 dark:text-red-400"
            : tone === "warn"
              ? "bg-amber-500/10 text-amber-700 dark:text-amber-300"
              : "bg-muted text-muted-foreground",
        )}
      >
        <Icon className="size-4" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="flex items-center gap-2 text-sm font-semibold">
          <span className="truncate">{title}</span>
          {count != null ? (
            <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-medium tabular-nums text-muted-foreground">
              {count}
            </span>
          ) : null}
        </p>
        {subtitle ? (
          <p className="truncate text-xs text-muted-foreground">{subtitle}</p>
        ) : null}
      </div>
      {aside}
    </div>
  );
}
