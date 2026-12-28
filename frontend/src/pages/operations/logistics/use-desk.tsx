import { useState } from "react";
import { useDispatchSettings } from "@/modules/dispatch";
import {
  deskRows,
  handOffSplit,
  type DriverDeskState,
  type LogisticsAttentionItem,
  type LogisticsDriver,
  type LogisticsOrderCard,
  type LogisticsReport,
} from "@/modules/operations";
import { AssignDriverDialog } from "./AssignDriverDialog";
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
      {pin ? <PinDialog order={pin} onClose={() => setPin(null)} /> : null}
    </>
  ) : null;

  return { shared: { drivers: data?.drivers ?? [], limits, now, handlers }, dialogs };
}
