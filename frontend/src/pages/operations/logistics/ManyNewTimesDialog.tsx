import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { InfoCallout } from "@/components/common";
import { TimeWindowField } from "@/components/orders/TimeWindowField";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useTranslation } from "@/i18n";
import { appToast } from "@/lib/app-toast";
import { breakdownApi } from "@/modules/dispatch";
import { breakdownSplit, type LogisticsDriver, type LogisticsOrderCard } from "@/modules/operations";
import { ordersApi } from "@/modules/orders/api/orders.api";
import {
  addDaysKey,
  defaultTimeWindowDraft,
  timeWindowDraftError,
  type TimeWindowDraft,
} from "@/modules/orders/utils/time-window";
import { L } from "./logistics-hooks";
import { PhaseBadge } from "./logistics-ui";

const H = `${L}.solve.breakdown`;

/**
 * Beradigan haydovchi yo'q: bugungi hamma mijozga bitta oynada yangi vaqt.
 * Mijozdan olingan gilam bu yerda yo'q — mijoz endi hech kimni kutmayapti.
 */
export function ManyNewTimesDialog({
  faultId,
  driver,
  onClose,
}: {
  faultId: string;
  driver: LogisticsDriver;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const [orders] = useState(() => {
    const { cargo, ahead } = breakdownSplit(driver);
    return [...ahead, ...cargo.filter((o) => o.phase === "delivery")];
  });
  const [skipped, setSkipped] = useState<string[]>([]);
  const [draft, setDraft] = useState<TimeWindowDraft | null>(() => {
    // Bugun boradigan odam yo'q — odatda ertaga.
    const today = defaultTimeWindowDraft();
    return { ...today, date: addDaysKey(today.date, 1) };
  });
  const error = draft ? timeWindowDraftError(draft) : "timeWindow.errors.date";
  const keyOf = (o: LogisticsOrderCard) => `${o.phase}:${o.id}`;
  const chosen = orders.filter((o) => !skipped.includes(keyOf(o)));

  const save = useMutation({
    mutationFn: async () => {
      const failed: { n: number; reason: string }[] = [];
      for (const o of chosen) {
        try {
          await (o.phase === "pickup"
            ? ordersApi.updateOrderAdmin(o.id, { pickupWindow: draft })
            : ordersApi.assignDeliveryDriver(o.id, { deliveryWindow: draft }));
        } catch (err) {
          const e = err as { response?: { data?: { message?: string } } } & Error;
          failed.push({ n: o.orderNumber, reason: String(e.response?.data?.message ?? e.message) });
        }
      }
      // Bittasi ham qolmasa — ofis ishi tugadi; aks holda qator ro'yxatda qoladi.
      if (!failed.length && chosen.length === orders.length) await breakdownApi.closeDesk(faultId);
      return failed;
    },
    onSuccess: (failed) => {
      for (const key of ["operations", "orders", "driver-tracking"]) {
        queryClient.invalidateQueries({ queryKey: [key] });
      }
      const done = chosen.length - failed.length;
      if (done) appToast.success(`${H}.timesDone`, { count: done });
      for (const f of failed) {
        appToast.error(t(`${H}.timeFailed`, { number: f.n, reason: f.reason }));
      }
      onClose();
    },
    onError: appToast.fromError,
  });

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{t(`${H}.timesTitle`)}</DialogTitle>
          <DialogDescription>{t(`${H}.timesHint`)}</DialogDescription>
        </DialogHeader>
        <DialogBody className="space-y-4">
          {orders.length ? (
            <>
              <TimeWindowField value={draft} onChange={setDraft} optional={false} />
              <ul className="divide-y divide-divider rounded-lg border border-border">
                {orders.map((o) => (
                  <li key={keyOf(o)}>
                    <label className="flex cursor-pointer items-center gap-3 px-3 py-2.5">
                      <Checkbox
                        checked={!skipped.includes(keyOf(o))}
                        onCheckedChange={(on) =>
                          setSkipped((v) => (on ? v.filter((k) => k !== keyOf(o)) : [...v, keyOf(o)]))
                        }
                      />
                      <span className="min-w-0 flex-1">
                        <span className="block break-words text-sm font-medium leading-snug">
                          № {o.orderNumber}, {o.customerName}
                        </span>
                        <span className="block text-xs leading-snug text-muted-foreground">
                          {o.step === "in_van" || (o.phase === "delivery" && o.step === "en_route")
                            ? t(`${H}.inVan`)
                            : o.address}
                        </span>
                      </span>
                      <PhaseBadge phase={o.phase} />
                    </label>
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <InfoCallout tone="info">{t(`${H}.timesNone`)}</InfoCallout>
          )}
        </DialogBody>
        <DialogFooter>
          <Button
            type="button"
            disabled={save.isPending || (orders.length > 0 && (!!error || !chosen.length))}
            onClick={() => save.mutate()}
          >
            {save.isPending
              ? t("common.actions.saving")
              : orders.length
                ? t(`${H}.timesSubmit`, { count: chosen.length })
                : t(`${H}.closeRow`)}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
