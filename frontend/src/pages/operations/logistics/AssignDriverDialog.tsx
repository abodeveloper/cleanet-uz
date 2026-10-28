import { useState } from "react";
import { Check } from "lucide-react";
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
  driverNow,
  rankDrivers,
  stepLabel,
  type LogisticsDriver,
  type LogisticsOrderCard,
} from "@/modules/operations";
import { cn } from "@/lib/utils";
import { useTranslation } from "@/i18n";
import { L, useAssignDriver, useDuration, usePresenceText } from "./logistics-hooks";
import { DriverAvatar, PhaseBadge } from "./logistics-ui";

/**
 * Kimga berish — tavsiya tartibida (`rankDrivers`): ishda va bo'sh, keyin
 * band, oxirida ishda emaslar; guruh ichida mijozga yaqini. Sahifadagi
 * tayinlashning YAGONA yo'li (sudrab tashlash olib tashlangan: jadvalda
 * u kerak emas, telefonda esa umuman ishlamasdi).
 */
export function AssignDriverDialog({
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
  const presenceText = usePresenceText();
  const [driverId, setDriverId] = useState("");
  const close = () => {
    onClose();
    setDriverId("");
  };
  const assign = useAssignDriver(close);
  const phase = target?.phase ?? "pickup";
  const isReassign = !!target && target.step !== "pool";
  const candidates = target ? rankDrivers(target, drivers) : [];
  const tierTitle = [t(`${L}.assignGroup.free`), t(`${L}.assignGroup.busy`), t(`${L}.offSection`)];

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
            <div className="rounded-lg border border-border bg-muted/40 px-3 py-2.5">
              <p className="flex items-center gap-2 text-sm font-medium">
                <span className="truncate">
                  #{target.orderNumber} · {target.customerName}
                </span>
                <PhaseBadge phase={target.phase} />
              </p>
              {target.address ? (
                <p className="mt-0.5 text-xs text-muted-foreground">{target.address}</p>
              ) : null}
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
                      <DriverAvatar name={d.workerName} avatarUrl={d.avatarUrl} muted={tier === 2} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium">{d.workerName}</span>
                        <span className="block truncate text-xs text-muted-foreground">
                          {[
                            n.current
                              ? `${stepLabel(t, n.current)}${n.minutes != null ? ` · ${duration(n.minutes)}` : ""}`
                              : d.presence === "working"
                                ? t(`${L}.presence.idle`)
                                : presenceText(d),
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
          <Button
            type="button"
            disabled={!driverId || !target || assign.isPending}
            onClick={() => target && assign.mutate({ order: target, driverId })}
          >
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
