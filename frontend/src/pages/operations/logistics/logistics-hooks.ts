import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  cardTimeWindow,
  describeTimeWindow,
} from "@/modules/orders/utils/time-window";
import {
  attentionCardNote,
  attentionText,
  driverPresenceLabel,
  driverSideIssue,
  minutesSince,
  type DriverDeskState,
  type LogisticsDriver,
  type LogisticsOrderCard,
  type LogisticsReport,
} from "@/modules/operations";
import { formatTimeOf } from "@/modules/attendance";
import { formatRemaining } from "@/modules/notifications/lib/notification-format";
import { ordersApi } from "@/modules/orders/api/orders.api";
import { appToast } from "@/lib/app-toast";
import { useTranslation, useFormatDate } from "@/i18n";

/** Logistika sahifalarining umumiy hook va konstantalari. */

export const L = "operations.logistics";
export const D = "operations.logistics.desk";

/** «2 soat 10 daqiqa» — sutkadan oshsa kun bilan. */
export function useDuration() {
  const { t } = useTranslation();
  return (minutes: number) => formatRemaining(minutes, t);
}

/** Buyurtma vaqti: kechikkan bo'lsa qancha, aks holda kelishilgan vaqt yoki muddat. */
export function useWhen() {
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
        // Oraliq so'z bilan — «Bugun, kun davomida» soxta «00:00» emas.
        text:
          describeTimeWindow(t, cardTimeWindow(o)) ??
          formatDateTime(o.scheduledAt),
        tone: o.urgency === "today" ? ("warn" as const) : ("muted" as const),
      };
    }
    if (o.deadlineAt) {
      return {
        text: t(`${L}.queue.deadline`, { time: formatDateTime(o.deadlineAt) }),
        tone: "muted" as const,
      };
    }
    return { text: t(`${L}.queue.noTime`), tone: "muted" as const };
  };
}

/** Nega «ishda» / «ishda emas»: «Keldi: 08:55», «Mashina olgan». */
export function usePresenceText() {
  const { t } = useTranslation();
  return (d: LogisticsDriver) => {
    const p = driverPresenceLabel(d);
    return t(p.key, { time: p.time ? formatTimeOf(p.time) : "" });
  };
}

/**
 * Bir nechta buyurtmani birdan berish: haydovchining hamma ishi boshqasiga
 * yoki kechikkanlar tavsiya bo'yicha. Har biri ODDIY tayinlash yo'lidan —
 * qoida, jurnal va xabar bir xil; biri yiqilsa qolganlari to'xtamaydi.
 */
export function useAssignMany(doneKey: string, onDone?: () => void) {
  const queryClient = useQueryClient();
  const { t } = useTranslation();
  return useMutation({
    mutationFn: async (
      pairs: { order: Pick<LogisticsOrderCard, "id" | "orderNumber" | "phase">; driverId: string }[],
    ) => {
      const failed: { orderNumber: number; reason: string }[] = [];
      let done = 0;
      for (const { order: o, driverId } of pairs) {
        try {
          await (o.phase === "pickup"
            ? ordersApi.assignPickupDriver(o.id, driverId)
            : ordersApi.assignDeliveryDriver(o.id, { deliveryDriverId: driverId }));
          done += 1;
        } catch (err) {
          const reason =
            (err as { response?: { data?: { message?: string } } })?.response?.data?.message ??
            (err as Error).message;
          failed.push({ orderNumber: o.orderNumber, reason: String(reason) });
        }
      }
      return { done, failed };
    },
    onSuccess: ({ done, failed }) => {
      queryClient.invalidateQueries({ queryKey: ["operations"] });
      queryClient.invalidateQueries({ queryKey: ["orders"] });
      queryClient.invalidateQueries({ queryKey: ["driver-tracking"] });
      if (done) appToast.success(doneKey, { count: done });
      for (const f of failed) {
        appToast.error(t(`${L}.handOff.failed`, { number: f.orderNumber, reason: f.reason }));
      }
      onDone?.();
    },
    onError: appToast.fromError,
  });
}

/** Haydovchini tayinlash yoki almashtirish — sahifadagi yagona yo'l. */
export function useAssignDriver(onDone?: () => void) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ order, driverId }: { order: LogisticsOrderCard; driverId: string }) =>
      order.phase === "pickup"
        ? ordersApi.assignPickupDriver(order.id, driverId)
        : ordersApi.assignDeliveryDriver(order.id, { deliveryDriverId: driverId }),
    onSuccess: (_r, { order }) => {
      queryClient.invalidateQueries({ queryKey: ["operations"] });
      queryClient.invalidateQueries({ queryKey: ["orders"] });
      queryClient.invalidateQueries({ queryKey: ["driver-tracking"] });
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

/**
 * Ism ostidagi qator: mashina, aks holda davomat vaqti («Keldi: 08:55»)
 * yoki ishdan ketgani. «Qo'lida buyurtma bor» kabi sabab bu yerda hech
 * narsa aytmaydi — u «Ishi» ustunida allaqachon ko'rinadi.
 */
export function useDriverSubline() {
  const { t } = useTranslation();
  const presenceText = usePresenceText();
  const duration = useDuration();
  return (d: LogisticsDriver): string => {
    // To'xtash — hozirgi holat, mashina nomidan muhimroq: dispetcher «nega
    // joyida turibdi?» deb so'ramasin.
    if (d.pause) {
      const reason = t(`tasks.driver.trip.reason.${d.pause.reason}`);
      const left = d.pause.plannedMinutes - d.pause.elapsed;
      return left >= 0
        ? t(`${D}.drivers.paused`, { reason, time: duration(Math.max(1, left)) })
        : t(`${D}.drivers.pausedOver`, { reason, time: duration(-left) });
    }
    if (d.returning) {
      return d.returning.reason
        ? t(`${D}.drivers.returningTo`, { reason: t(`tasks.driver.trip.returnReasons.${d.returning.reason}`) })
        : t(`${D}.drivers.returningToPlain`);
    }
    if (d.vehicle?.name) return d.vehicle.name;
    if (d.presence !== "working" || d.presenceSource === "attendance") return presenceText(d);
    return "";
  };
}

/** Ish turi rangi — `PhaseBadge` va karta belgisi bir xil. */
export const PHASE_TONE = {
  pickup: "bg-sky-500/10 text-sky-700 dark:text-sky-300",
  delivery: "bg-violet-500/10 text-violet-700 dark:text-violet-300",
} as const;

/** Haydovchi qatoridagi «nega qizil» satri (`driverSideIssue`). */
export function useSideIssue(report: Pick<LogisticsReport, "attention">) {
  const { t } = useTranslation();
  const duration = useDuration();
  return (d: LogisticsDriver, state: DriverDeskState) => {
    const r = driverSideIssue(d, state, report.attention);
    if (!r) return null;
    const i = r.item;
    const note = attentionCardNote(i, t, duration) ?? attentionText(i, t, duration).detail;
    return {
      text: [
        `${i.orderNumber != null ? `№ ${i.orderNumber} — ` : ""}${note}`,
        r.more ? t(`${D}.drivers.moreIssues`, { count: r.more }) : null,
      ]
        .filter(Boolean)
        .join(", "),
      tone: i.severity,
    };
  };
}

