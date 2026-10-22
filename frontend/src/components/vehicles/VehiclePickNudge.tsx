import { useEffect, useRef, useState } from "react";
import { onWorkStarted, whenWorkNudgeIdle } from "@/modules/attendance";
import {
  driverTrackingApi,
  useMyVehicle,
  type MyVehicleState,
} from "@/modules/driver-tracking";
import { useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "@/i18n";
import { VehiclePickDialog } from "./VehiclePickDialog";

/** «Keyinroq» bosilsa shuncha vaqt qayta so'ralmaydi (davomat bilan bir xil). */
const SNOOZE_MS = 60 * 60_000;

/**
 * Haydovchi kunning birinchi ishini boshlaganda (buyurtmani olish va h.k.)
 * «Bugun qaysi mashinadasiz?» — bir marta. Ish allaqachon bajarilgan,
 * savol uni TO'SMAYDI. Davomat oynasi chiqqan bo'lsa undan KEYIN
 * (`whenWorkNudgeIdle`) — ikkalasi ustma-ust chiqmasin. Savol berilsinmi —
 * serverda (`ask`): javob bergan bo'lsa (mashinasiz ham) yoki operator
 * belgilagan bo'lsa so'ralmaydi.
 */
export function VehiclePickNudge({ enabled }: { enabled: boolean }) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const { data } = useMyVehicle(enabled);
  const [open, setOpen] = useState(false);
  const [state, setState] = useState<MyVehicleState | null>(null);
  const snoozedAt = useRef<number | null>(null);

  useEffect(() => {
    if (!enabled) return;
    return onWorkStarted(() => {
      if (snoozedAt.current && Date.now() - snoozedAt.current < SNOOZE_MS)
        return;
      void driverTrackingApi.myVehicle().then((fresh) => {
        qc.setQueryData(["driver-tracking", "mine"], fresh);
        if (!fresh.ask) return;
        whenWorkNudgeIdle(() => {
          setState(fresh);
          setOpen(true);
        });
      });
    });
  }, [enabled, qc]);

  const shown = state ?? data;
  if (!shown) return null;
  return (
    <VehiclePickDialog
      open={open}
      onOpenChange={(o) => {
        if (!o) snoozedAt.current = Date.now();
        setOpen(o);
      }}
      state={shown}
      dismissLabel={t("vehicles.mine.later")}
    />
  );
}
