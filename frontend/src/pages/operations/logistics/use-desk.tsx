import { useState } from "react";
import { useDecideFault, useDispatchSettings, type FaultDecision } from "@/modules/dispatch";
import {
  deskRows,
  handOffSplit,
  type DriverDeskState,
  type LogisticsAttentionItem,
  type LogisticsDriver,
  type LogisticsOrderCard,
  type LogisticsReport,
} from "@/modules/operations";
import { ConfirmDialog } from "@/components/common";
import { useTranslation } from "@/i18n";
import { AssignDriverDialog } from "./AssignDriverDialog";
import { BreakdownHandOffDialog } from "./BreakdownHandOffDialog";
import { ManyNewTimesDialog } from "./ManyNewTimesDialog";
import { DriverDetailSheet } from "./DriverDetailSheet";
import { NewTimeDialog } from "./NewTimeDialog";
import { PinDialog } from "./PinDialog";
import type { DeskHandlers } from "./problem-actions";
import { RejectReturnDialog } from "./RejectReturnDialog";

type HandOff = {
  fromId: string;
  fromName: string;
  orders: LogisticsOrderCard[];
  staying: LogisticsOrderCard[];
};

type Broken = { mode: "rescue" | "times"; faultId: string; driverId: string };

/**
 * Muammo qatoridagi tugmalar va ular ochadigan oynalar — «Haydovchilar»
 * sahifasida ham, operatorning bosh sahifasida ham BITTA: ikki joyda ikki xil
 * oyna bo'lsa, qoida biridan ikkinchisiga yetmay qolardi.
 */
export function useDesk(
  data: LogisticsReport | undefined,
  now: number,
  etaOf: (state: DriverDeskState) => string | null = () => null,
) {
  const limits = useDispatchSettings().data ?? null;
  const [handOff, setHandOff] = useState<HandOff | null>(null);
  const [assign, setAssign] = useState<{ order: LogisticsOrderCard; preferId?: string } | null>(null);
  const [newTime, setNewTime] = useState<LogisticsOrderCard | null>(null);
  const [pin, setPin] = useState<LogisticsOrderCard | null>(null);
  const [driverId, setDriverId] = useState<string | null>(null);
  const [reject, setReject] = useState<LogisticsAttentionItem | null>(null);

  const { t } = useTranslation();
  const decide = useDecideFault();
  const [broken, setBroken] = useState<Broken | null>(null);
  const [decision, setDecision] = useState<{ item: LogisticsAttentionItem; value: FaultDecision } | null>(null);
  const openBroken = (mode: Broken["mode"], item: LogisticsAttentionItem | null) => {
    if (item?.faultId && item.brokenDriverId) {
      setBroken({ mode, faultId: item.faultId, driverId: item.brokenDriverId });
    }
  };
  const brokenDriver = data?.drivers.find((d) => d.workerId === broken?.driverId) ?? null;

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
    onOpenDriver: setDriverId,
    onRescue: (p) => openBroken("rescue", p.item),
    onManyNewTimes: (p) => openBroken("times", p.item),
    onDecide: (p, value) => p.item && setDecision({ item: p.item, value }),
  };
  const open = data
    ? (deskRows(data, now).find((r) => r.driver.workerId === driverId) ?? null)
    : null;

  const dialogs = data ? (
    <>
      <DriverDetailSheet
        driver={open?.driver ?? null}
        state={open?.state ?? null}
        attention={data.attention}
        eta={open ? etaOf(open.state) : null}
        now={now}
        onClose={() => setDriverId(null)}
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
      {broken && brokenDriver && broken.mode === "rescue" ? (
        <BreakdownHandOffDialog
          faultId={broken.faultId}
          driver={brokenDriver}
          drivers={data.drivers}
          now={now}
          onClose={() => setBroken(null)}
        />
      ) : null}
      {broken && brokenDriver && broken.mode === "times" ? (
        <ManyNewTimesDialog
          faultId={broken.faultId}
          driver={brokenDriver}
          onClose={() => setBroken(null)}
        />
      ) : null}
      <ConfirmDialog
        open={decision !== null}
        onOpenChange={(open) => !open && setDecision(null)}
        title={t(`dispatch.breakdown.decide.${decision?.value ?? "stop"}Title`, {
          driver: decision?.item.driverName ?? "",
        })}
        description={t(`dispatch.breakdown.decide.${decision?.value ?? "stop"}Text`)}
        confirmVariant="default"
        confirmLabel={t(`dispatch.breakdown.decide.${decision?.value ?? "stop"}`)}
        isLoading={decide.isPending}
        onConfirm={() =>
          decision?.item.faultId &&
          decide.mutate(
            { faultId: decision.item.faultId, decision: decision.value },
            { onSuccess: () => setDecision(null) },
          )
        }
      />
      {pin ? <PinDialog order={pin} onClose={() => setPin(null)} /> : null}
    </>
  ) : null;

  return { shared: { drivers: data?.drivers ?? [], limits, now, handlers }, dialogs };
}
