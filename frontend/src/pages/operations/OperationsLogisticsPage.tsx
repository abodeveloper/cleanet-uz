import { useMemo, useState } from "react";
import { Navigate, useSearchParams } from "react-router-dom";
import { IdCard, Map as MapIcon, RefreshCw } from "lucide-react";
import { ErrorAlert, LoadingState, PageHeader } from "@/components/common";
import {
  segmentTabsCountBadge,
  segmentTabsList,
  segmentTabsShell,
  segmentTabsTrigger,
} from "@/components/common/segment-tabs";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useUrlTabs } from "@/hooks/useUrlTabs";
import { useFormatDate, useTranslation } from "@/i18n";
import { getErrorMessage } from "@/lib/app-toast";
import { cn } from "@/lib/utils";
import { useDispatchSettings } from "@/modules/dispatch";
import { etaText, useDriversLive } from "@/modules/driver-tracking";
import {
  deskProblems,
  deskRows,
  FLAT_PROBLEMS_MAX,
  handOffSplit,
  todayProgress,
  useLogisticsOps,
  waitingOrders,
  type DriverDeskState,
  type LogisticsAttentionItem,
  type LogisticsDriver,
  type LogisticsOrderCard,
} from "@/modules/operations";
import { AssignDriverDialog } from "./logistics/AssignDriverDialog";
import { DemandStrip } from "./logistics/DemandStrip";
import { DispatchModeChip } from "./logistics/DispatchModeChip";
import { DriverDetailSheet } from "./logistics/DriverDetailSheet";
import { DriversCard } from "./logistics/DriversCard";
import { L } from "./logistics/logistics-hooks";
import { NewTimeDialog } from "./logistics/NewTimeDialog";
import { PinDialog } from "./logistics/PinDialog";
import { PlanDialog } from "./logistics/PlanDialog";
import type { DeskHandlers } from "./logistics/problem-actions";
import { ProblemList, WaitingList } from "./logistics/ProblemList";
import { RejectReturnDialog } from "./logistics/RejectReturnDialog";

const S = `${L}.solve`;
const TABS = ["solve", "waiting", "drivers"] as const;
/** Shuncha haydovchigacha ro'yxati muammolar ostida ham turadi: alohida bo'limga o'tish shart emas. */
const FEW_DRIVERS = 3;

type HandOff = {
  fromId: string;
  fromName: string;
  orders: LogisticsOrderCard[];
  staying: LogisticsOrderCard[];
};

/**
 * «Logistika → Haydovchilar»: nazoratchi ekrani, uch bo'lim — nima hal
 * qilinishi kerak, nima hali berilmagan, haydovchilar nima qilyapti. Har
 * muammoda uni yopadigan tugma va hozir kimda turgani bor (A variant, egasi
 * 2026-12-28). Mantiq — `logistics-problems.ts` va `logistics-desk.ts`.
 *
 * Rad etilganlar: raqamli kartalar, bitta jumla, haydovchi-ustunli kanban,
 * ikki ustunli sahifa (muammo tugmalari faqat «qo'ng'iroq» edi, katta
 * korxonada sahifa 11 000 pikselga cho'zilardi); ro'yxat-tafsilot (B) va
 * haydovchi bo'yicha (C) variantlar.
 */
export function OperationsLogisticsPage() {
  const { t } = useTranslation();
  const { formatDateTime } = useFormatDate();
  const { data, isLoading, isFetching, refetch, error, dataUpdatedAt } = useLogisticsOps();
  const live = useDriversLive();
  const dispatch = useDispatchSettings();
  const [searchParams] = useSearchParams();
  const [tab, setTab] = useUrlTabs("tab", TABS, "solve");
  const [handOff, setHandOff] = useState<HandOff | null>(null);
  const [assign, setAssign] = useState<{ order: LogisticsOrderCard; preferId?: string } | null>(null);
  const [newTime, setNewTime] = useState<LogisticsOrderCard | null>(null);
  const [pin, setPin] = useState<LogisticsOrderCard | null>(null);
  const [plan, setPlan] = useState<LogisticsOrderCard[] | null>(null);
  const [openDriverId, setOpenDriverId] = useState<string | null>(null);
  const [reject, setReject] = useState<LogisticsAttentionItem | null>(null);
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

  // Eski havola (`?view=map`) — xarita endi alohida sahifa.
  if (searchParams.get("view") === "map") {
    return <Navigate to="/operations/logistics/map" replace />;
  }
  if (isLoading) return <LoadingState />;

  const working = data?.drivers.filter((d) => d.presence === "working").length ?? 0;
  const progress = data ? todayProgress(data) : null;
  const header = (
    <PageHeader
      title={t("nav.logisticsDrivers")}
      icon={IdCard}
      description={
        progress
          ? t(progress.planned > 0 ? `${S}.summary` : `${S}.summaryNoPlan`, {
              working,
              planned: progress.planned,
              done: progress.done,
            })
          : undefined
      }
      meta={data ? t(`${L}.refreshedAt`, { time: formatDateTime(data.refreshedAt) }) : null}
      action={<DispatchModeChip />}
      primary={{
        label: t("nav.logisticsMap"),
        shortLabel: t("nav.logisticsMap"),
        icon: MapIcon,
        to: "/operations/logistics/map",
        outline: true,
      }}
      inline={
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
      }
    />
  );
  if (!data) {
    return (
      <div className="space-y-6">
        {header}
        <ErrorAlert message={getErrorMessage(error) ?? t("operations.empty")} />
      </div>
    );
  }

  const problems = deskProblems(data);
  const waiting = waitingOrders(data);
  const rows = deskRows(data, now);
  const openRow = rows.find((r) => r.driver.workerId === openDriverId) ?? null;
  const stateEta = (s: DriverDeskState) =>
    s.order && (s.key === "pickupRoad" || s.key === "deliveryRoad")
      ? (etaByOrder.get(s.order.id) ?? null)
      : null;
  const startHandOff = (d: LogisticsDriver) => {
    const { moving, staying } = handOffSplit(d);
    setHandOff({ fromId: d.workerId, fromName: d.workerName, orders: moving, staying });
  };
  const handlers: DeskHandlers = {
    onAssign: (order, preferId) => setAssign({ order, preferId }),
    onNewTime: setNewTime,
    onPin: setPin,
    onHandOff: startHandOff,
    onReject: (p) => setReject(p.item),
    onOpenDriver: setOpenDriverId,
  };
  const shared = { drivers: data.drivers, limits: dispatch.data ?? null, now, handlers };
  const drivers = (
    <DriversCard report={data} rows={rows} stateEta={stateEta} onOpen={setOpenDriverId} />
  );
  // Yetishmovchilik — ish; qolgan holatlari ma'lumot, haydovchilar yonida turadi.
  const short = data.demand?.status === "short";
  const count = { solve: problems.length, waiting: waiting.length, drivers: working };

  return (
    <div className="space-y-4">
      {header}
      {data.demand && short ? <DemandStrip demand={data.demand} /> : null}
      <Tabs value={tab} onValueChange={(v) => setTab(v as typeof tab)} className="space-y-4">
        <div className={segmentTabsShell}>
          <TabsList className={segmentTabsList}>
            {TABS.map((key) => (
              <TabsTrigger
                key={key}
                value={key}
                // Eng tor telefonda (360) uchala bo'lim surmasdan ko'rinsin.
                className={cn(segmentTabsTrigger, "max-[23.75rem]:gap-1 max-[23.75rem]:px-1 max-[23.75rem]:text-[13px]")}
              >
                <span className="sm:hidden">{t(`${S}.tabsShort.${key}`)}</span>
                <span className="max-sm:hidden">{t(`${S}.tabs.${key}`)}</span>
                <span
                  className={cn(
                    segmentTabsCountBadge,
                    key === "solve" &&
                      count.solve > 0 &&
                      "bg-red-600 text-white group-data-[state=active]:bg-red-600 group-data-[state=active]:text-white dark:group-data-[state=active]:bg-red-600 dark:group-data-[state=active]:text-white",
                  )}
                >
                  {count[key]}
                </span>
              </TabsTrigger>
            ))}
          </TabsList>
        </div>
        <TabsContent value="solve" className="space-y-4">
          <ProblemList problems={problems} onPlan={setPlan} {...shared} />
          {problems.length <= FLAT_PROBLEMS_MAX && rows.length > 0 && rows.length <= FEW_DRIVERS
            ? drivers
            : null}
        </TabsContent>
        <TabsContent value="waiting">
          <WaitingList orders={waiting} {...shared} />
        </TabsContent>
        <TabsContent value="drivers" className="space-y-4">
          {data.demand && !short ? <DemandStrip demand={data.demand} /> : null}
          {drivers}
        </TabsContent>
      </Tabs>

      <DriverDetailSheet
        driver={openRow?.driver ?? null}
        state={openRow?.state ?? null}
        attention={data.attention}
        eta={openRow ? stateEta(openRow.state) : null}
        now={now}
        onClose={() => setOpenDriverId(null)}
        onReassign={(order) => setAssign({ order })}
        onHandOff={startHandOff}
      />
      <RejectReturnDialog item={reject} onClose={() => setReject(null)} />
      <AssignDriverDialog
        target={assign?.order ?? null}
        preferId={assign?.preferId}
        bulk={handOff}
        drivers={data.drivers}
        now={now}
        onClose={() => {
          setAssign(null);
          setHandOff(null);
        }}
      />
      {newTime ? <NewTimeDialog order={newTime} onClose={() => setNewTime(null)} /> : null}
      {pin ? <PinDialog order={pin} onClose={() => setPin(null)} /> : null}
      {plan ? (
        <PlanDialog
          orders={plan}
          waiting={[...data.unassigned.pickup, ...data.unassigned.delivery]}
          onClose={() => setPlan(null)}
        />
      ) : null}
    </div>
  );
}
