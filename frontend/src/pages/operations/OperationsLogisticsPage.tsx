import { useMemo, useState } from "react";
import { Link, Navigate, useSearchParams } from "react-router-dom";
import {
  CheckCircle2,
  ChevronRight,
  Map as MapIcon,
  Phone,
  RefreshCw,
} from "lucide-react";
import { PageHeader, LoadingState, ErrorAlert } from "@/components/common";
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
  type LogisticsDriver,
  type LogisticsOrderCard,
  type LogisticsReport,
} from "@/modules/operations";
import { etaText, useDriversLive } from "@/modules/driver-tracking";
import { getErrorMessage } from "@/lib/app-toast";
import { cn } from "@/lib/utils";
import { useTranslation, useFormatDate } from "@/i18n";
import { OrderBadges } from "@/pages/tasks/taskCardParts";
import { AssignDriverDialog } from "./logistics/AssignDriverDialog";
import { DeskStateText } from "./logistics/DeskStateText";
import { DriverDetailSheet } from "./logistics/DriverDetailSheet";
import {
  D,
  L,
  useDuration,
  useDriverSubline,
  usePresenceText,
  useWhen,
} from "./logistics/logistics-hooks";
import { DriverAvatar, ToneDot } from "./logistics/logistics-ui";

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
  const { data, isLoading, isFetching, refetch, error, dataUpdatedAt } = useLogisticsOps();
  const live = useDriversLive();
  const [assignTarget, setAssignTarget] = useState<LogisticsOrderCard | null>(null);
  const [openDriverId, setOpenDriverId] = useState<string | null>(null);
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
      description={t(`${D}.description`)}
      meta={data ? t(`${L}.refreshedAt`, { time: formatDateTime(data.refreshedAt) }) : null}
      action={
        <div className="flex gap-2">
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
  if (isLoading) return <LoadingState label={t("common.loading")} />;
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
      ? etaByOrder.get(s.order.id) ?? null
      : null;

  return (
    <div className="space-y-5">
      {header}
      <AttentionCard
        report={data}
        onAssign={setAssignTarget}
        onOpenDriver={setOpenDriverId}
      />
      <DriversCard
        report={data}
        rows={rows}
        stateEta={stateEta}
        onOpen={setOpenDriverId}
      />
      <QueueCard report={data} now={now} onAssign={setAssignTarget} />

      <DriverDetailSheet
        driver={openRow?.driver ?? null}
        state={openRow?.state ?? null}
        attention={data.attention}
        eta={openRow ? stateEta(openRow.state) : null}
        now={now}
        onClose={() => setOpenDriverId(null)}
        onReassign={setAssignTarget}
      />
      <AssignDriverDialog
        target={assignTarget}
        drivers={data.drivers}
        now={now}
        onClose={() => setAssignTarget(null)}
      />
    </div>
  );
}

// ────────────────────────────── 1. Nima joyida emas ──────────────────────────────

const ATTENTION_VISIBLE = 5;

/**
 * Xulosa — JUMLA emas, AMAL ro'yxati: har band nima bo'lganini aytadi va
 * yonida o'sha ishni qiladigan tugma turadi. Hammasi joyida bo'lsa —
 * bitta qator.
 */
function AttentionCard({
  report,
  onAssign,
  onOpenDriver,
}: {
  report: LogisticsReport;
  onAssign: (order: LogisticsOrderCard) => void;
  onOpenDriver: (driverId: string) => void;
}) {
  const { t } = useTranslation();
  const duration = useDuration();
  const [expanded, setExpanded] = useState(false);
  const items = deskAttention(report.attention);

  if (items.length === 0) {
    return (
      <Card className="flex items-center gap-3 px-4 py-3.5">
        <CheckCircle2 className="size-5 shrink-0 text-emerald-600 dark:text-emerald-400" />
        <div>
          <p className="text-sm font-medium">{t(`${D}.attention.allClear`)}</p>
          <p className="text-xs text-muted-foreground">{t(`${D}.attention.allClearHint`)}</p>
        </div>
      </Card>
    );
  }

  const visible = expanded ? items : items.slice(0, ATTENTION_VISIBLE);
  return (
    <Card className="overflow-hidden">
      <div className="border-b border-border px-4 py-3">
        <p className="text-sm font-semibold">{t(`${D}.attention.title`, { count: items.length })}</p>
      </div>
      <ul className="divide-y divide-border">
        {visible.map((entry, i) =>
          entry.type === "item" ? (
            <AttentionRow
              key={`${entry.item.kind}-${entry.item.orderId ?? entry.item.driverId ?? i}`}
              item={entry.item}
              report={report}
              text={attentionText(entry.item, t, duration)}
              onAssign={onAssign}
              onOpenDriver={onOpenDriver}
            />
          ) : (
            <GroupRow key={`${entry.type}-${i}`} entry={entry} onOpenDriver={onOpenDriver} />
          ),
        )}
      </ul>
      {items.length > ATTENTION_VISIBLE ? (
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="w-full border-t border-border px-4 py-2.5 text-left text-xs font-medium text-muted-foreground hover:bg-muted/40"
        >
          {expanded
            ? t(`${D}.attention.less`)
            : t(`${D}.attention.more`, { count: items.length - ATTENTION_VISIBLE })}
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
}: {
  item: LogisticsAttentionItem;
  report: LogisticsReport;
  text: { title: string; detail: string };
  onAssign: (order: LogisticsOrderCard) => void;
  onOpenDriver: (driverId: string) => void;
}) {
  const { t } = useTranslation();
  const order = findOrder(report, item.orderId);
  const actions = attentionActions(item);
  return (
    <li className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center">
      <div className="flex min-w-0 flex-1 items-start gap-2.5">
        <ToneDot tone={item.severity} className="mt-1.5" />
        <div className="min-w-0">
          <p className="truncate text-sm font-medium">{text.title}</p>
          <p className="text-xs text-muted-foreground">{text.detail}</p>
        </div>
      </div>
      <div className="flex shrink-0 gap-2 pl-4.5 sm:pl-0">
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
          if (a === "open") {
            return item.orderId ? (
              <Button key={a} asChild size="sm" variant="outline">
                <Link to={`/orders/${item.orderId}`}>{t(`${L}.attention.open`)}</Link>
              </Button>
            ) : null;
          }
          // Berish / boshqaga berish: buyurtma bo'lsa oyna, haydovchi bandi
          // bo'lsa (masalan ishda yo'q odamda buyurtmalar) — uning paneli.
          const label = a === "assign" ? t(`${D}.attention.assign`) : t(`${L}.attention.reassign`);
          if (order) {
            return (
              <Button key={a} size="sm" variant="outline" onClick={() => onAssign(order)}>
                {label}
              </Button>
            );
          }
          return item.driverId ? (
            <Button key={a} size="sm" variant="outline" onClick={() => onOpenDriver(item.driverId!)}>
              {label}
            </Button>
          ) : null;
        })}
      </div>
    </li>
  );
}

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
      : entry.orderNumbers.map((n) => `#${n}`).join(", ");
  return (
    <li className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center">
      <div className="flex min-w-0 flex-1 items-start gap-2.5">
        <ToneDot tone="bad" className="mt-1.5" />
        <div className="min-w-0">
          <p className="truncate text-sm font-medium">{title}</p>
          <p className="text-xs text-muted-foreground">{detail}</p>
        </div>
      </div>
      <div className="flex shrink-0 gap-2 pl-4.5 sm:pl-0">
        {entry.type === "queueOverdue" ? (
          <Button
            size="sm"
            variant="outline"
            onClick={() =>
              document.getElementById("logistics-queue")?.scrollIntoView({ behavior: "smooth" })
            }
          >
            {t(`${D}.attention.show`)}
          </Button>
        ) : (
          <>
            <Button size="sm" variant="outline" onClick={() => onOpenDriver(entry.driverId)}>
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
      </div>
    </li>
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
  const working = report.drivers.filter((d) => d.presence === "working").length;
  const p = todayProgress(report);

  return (
    <Card className="overflow-hidden">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-b border-border px-4 py-3">
        <p className="text-sm font-semibold">
          {t(`${D}.drivers.title`)}
          <span className="ml-2 font-normal text-muted-foreground">
            {[
              t(`${D}.drivers.working`, { count: working }),
              off.length ? t(`${D}.drivers.off`, { count: off.length }) : null,
            ]
              .filter(Boolean)
              .join(" · ")}
          </span>
        </p>
        {p.planned > 0 ? (
          <p className="text-xs text-muted-foreground">
            {t(`${D}.progress`, { done: p.done, planned: p.planned })}
          </p>
        ) : null}
      </div>

      {rows.length === 0 ? (
        <p className="px-4 py-8 text-center text-sm text-muted-foreground">
          {report.drivers.length ? t(`${D}.drivers.noneWorking`) : t(`${L}.noDrivers`)}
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
                  <DriverAvatar name={d.workerName} muted={d.presence !== "working"} />
                  <div className="min-w-0 flex-1 space-y-1">
                    <p className="truncate text-sm font-medium">{d.workerName}</p>
                    <div className="flex items-start gap-2">
                      <ToneDot tone={state.tone} className="mt-1.5" />
                      <DeskStateText state={state} eta={stateEta(state)} />
                    </div>
                    {load.onHand || load.waiting ? (
                      <p className="text-xs text-muted-foreground">
                        {[
                          load.onHand ? t(`${D}.drivers.onHand`, { count: load.onHand }) : null,
                          load.waiting ? t(`${D}.drivers.waiting`, { count: load.waiting }) : null,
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
        <Table className="hidden md:table">
          <TableHeader>
            <TableRow>
              <TableHead className="w-[26%]">{t(`${D}.drivers.colDriver`)}</TableHead>
              <TableHead>{t(`${D}.drivers.colNow`)}</TableHead>
              <TableHead className="hidden w-[20%] md:table-cell">{t(`${D}.drivers.colLoad`)}</TableHead>
              <TableHead className="w-28" />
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
                      <DriverAvatar name={d.workerName} muted={d.presence !== "working"} />
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium">{d.workerName}</p>
                        <p className="truncate text-xs text-muted-foreground">
                          {subline(d)}
                        </p>
                      </div>
                    </div>
                  </TableCell>
                  <TableCell>
                    <div className="flex items-start gap-2.5">
                      <ToneDot tone={state.tone} className="mt-1.5" />
                      <DeskStateText state={state} eta={stateEta(state)} />
                    </div>
                  </TableCell>
                  <TableCell className="hidden text-sm md:table-cell">
                    {load.onHand || load.waiting || d.doneToday ? (
                      <div className="space-y-0.5">
                        {load.onHand ? <p>{t(`${D}.drivers.onHand`, { count: load.onHand })}</p> : null}
                        {load.waiting ? (
                          <p className="text-muted-foreground">
                            {t(`${D}.drivers.waiting`, { count: load.waiting })}
                          </p>
                        ) : null}
                        {d.doneToday ? (
                          <p className="text-muted-foreground">
                            {t(`${D}.drivers.doneToday`, { count: d.doneToday })}
                          </p>
                        ) : null}
                      </div>
                    ) : (
                      <span className="text-muted-foreground">—</span>
                    )}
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
                          <a href={`tel:${d.phone}`} onClick={(e) => e.stopPropagation()}>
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

      {off.length ? (
        <p className="border-t border-border px-4 py-3 text-xs text-muted-foreground">
          <span className="font-medium text-foreground/70">{t(`${D}.drivers.offDuty`)}:</span>{" "}
          {off.map((d) => `${d.workerName} — ${presenceText(d).toLowerCase()}`).join(" · ")}
        </p>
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
  const rows = queueRows(report);

  return (
    <Card id="logistics-queue" className="scroll-mt-4 overflow-hidden">
      <div className="border-b border-border px-4 py-3">
        <p className="text-sm font-semibold">
          {t(`${D}.queue.title`)}
          {rows.length ? <span className="ml-2 font-normal text-muted-foreground">{rows.length}</span> : null}
        </p>
      </div>
      {rows.length === 0 ? (
        <p className="flex items-center gap-2 px-4 py-4 text-sm text-muted-foreground">
          <CheckCircle2 className="size-4 text-emerald-600 dark:text-emerald-400" />
          {t(`${D}.queue.empty`)}
        </p>
      ) : (
        <ul className="divide-y divide-border">
          {rows.map(({ order: o, suggestion }) => {
            const w = when(o, now);
            return (
              <li key={`${o.phase}-${o.id}`} className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center">
                <div className="flex min-w-0 flex-1 items-start gap-2.5">
                  <ToneDot
                    tone={o.late ? "bad" : o.isUrgent ? "warn" : "busy"}
                    className="mt-1.5"
                  />
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <Link to={`/orders/${o.id}`} className="truncate text-sm font-medium hover:underline">
                        #{o.orderNumber} · {o.customerName}
                      </Link>
                      <OrderBadges orderType={o.orderType} isUrgent={o.isUrgent} reason={null} />
                    </div>
                    <p className="truncate text-xs text-muted-foreground">
                      {[
                        o.phase === "pickup" ? t(`${L}.phasePickup`) : t(`${L}.phaseDelivery`),
                        o.address,
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </p>
                    <p
                      className={cn(
                        "text-xs",
                        w.tone === "bad" ? "font-medium text-red-600 dark:text-red-400" : "text-muted-foreground",
                      )}
                    >
                      {w.text}
                    </p>
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-3 pl-4.5 sm:pl-0">
                  {suggestion ? (
                    <p className="text-xs text-muted-foreground">
                      {suggestion.distanceKm != null
                        ? t(`${D}.queue.suggest`, {
                            driver: suggestion.driver.workerName,
                            km: suggestion.distanceKm.toLocaleString("ru-RU"),
                          })
                        : t(`${D}.queue.suggestFree`, { driver: suggestion.driver.workerName })}
                    </p>
                  ) : null}
                  <Button size="sm" variant="outline" onClick={() => onAssign(o)}>
                    {t(`${D}.queue.give`)}
                  </Button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}
