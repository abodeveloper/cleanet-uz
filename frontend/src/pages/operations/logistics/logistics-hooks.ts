import { useMutation, useQueryClient } from "@tanstack/react-query";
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
        text: formatDateTime(o.scheduledAt),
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
  const presenceText = usePresenceText();
  return (d: LogisticsDriver): string => {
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
        `${i.orderNumber != null ? `#${i.orderNumber} — ` : ""}${note}`,
        r.more ? t(`${D}.drivers.moreIssues`, { count: r.more }) : null,
      ]
        .filter(Boolean)
        .join(" · "),
      tone: i.severity,
    };
  };
}

