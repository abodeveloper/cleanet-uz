import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Check, Package, Zap } from "lucide-react";
import { InfoCallout } from "@/components/common";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useTranslation } from "@/i18n";
import { appToast } from "@/lib/app-toast";
import { cn } from "@/lib/utils";
import { breakdownApi } from "@/modules/dispatch";
import {
  breakdownSplit,
  driverDutyPending,
  driverNow,
  nameToUz,
  rankDrivers,
  stepLabel,
  type LogisticsDriver,
} from "@/modules/operations";
import { joinLabels } from "@/modules/text/join-text";
import { L, useAssignMany, useDuration, usePresenceText } from "./logistics-hooks";
import { DriverAvatar } from "./logistics-ui";
import { firstName } from "./problem-actions";

const H = `${L}.solve.breakdown`;
const SHOWN = 5;

/**
 * Buzilgan mashinadagi ishni kimga berish. Ikki xil ish ajratib aytiladi: gilami
 * hali olinmagani darrov o'tadi, mashinadagisiga odam borib olishi kerak.
 * Odatda ikkalasini bitta haydovchi oladi; sig'masa ikkiga bo'linadi.
 */
export function BreakdownHandOffDialog({
  faultId,
  driver,
  drivers,
  now,
  onClose,
}: {
  faultId: string;
  /** Mashinasi buzilgan haydovchi. */
  driver: LogisticsDriver;
  drivers: LogisticsDriver[];
  now: number;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  // Oyna ochilgandagi ro'yxat: 30 soniyalik yangilanishda sonlar o'zgarib ketmasin.
  const [{ cargo, ahead }] = useState(() => breakdownSplit(driver));
  const canSplit = cargo.length > 0 && ahead.length > 0;
  const [split, setSplit] = useState(false);
  const [cargoTo, setCargoTo] = useState("");
  const [aheadTo, setAheadTo] = useState("");
  const from = driver.location;
  const candidates = rankDrivers(
    {
      customerLat: from?.lat ?? null,
      customerLng: from?.lng ?? null,
      driverId: driver.workerId,
    } as Parameters<typeof rankDrivers>[0],
    drivers.filter((d) => d.workerId !== driver.workerId && !d.broken),
  );
  const assignMany = useAssignMany(`${L}.handOff.done`);
  const giveCargo = useMutation({
    mutationFn: (toDriverId: string) => breakdownApi.assignCargo(faultId, toDriverId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["operations"] });
      queryClient.invalidateQueries({ queryKey: ["orders"] });
      appToast.success(`${H}.cargoDone`);
    },
    onError: appToast.fromError,
  });
  const pending = assignMany.isPending || giveCargo.isPending;
  const main = cargoTo || aheadTo;
  const ready = split ? cargoTo && aheadTo : main;
  const pick = (id: string) => {
    setCargoTo(id);
    if (!split) setAheadTo(id);
  };
  const submit = async () => {
    // Avval gilam: u xato bersa, manzillar ham boshqasiga o'tib ketmasin.
    try {
      if (cargo.length) await giveCargo.mutateAsync(cargoTo || main);
      if (ahead.length) {
        await assignMany.mutateAsync(ahead.map((order) => ({ order, driverId: aheadTo || main })));
      }
      onClose();
    } catch {
      // Sababi xabarda aytilgan, oyna ochiq qoladi.
    }
  };
  const chosen = drivers.find((d) => d.workerId === (cargoTo || main));

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{t(`${H}.title`, { driver: firstName(driver) })}</DialogTitle>
        </DialogHeader>
        <DialogBody className="space-y-4">
          <div className="space-y-3 rounded-lg bg-muted/50 px-3.5 py-3 dark:bg-white/5">
            {ahead.length ? (
              <Part icon={Zap} title={t(`${H}.ahead`, { count: ahead.length })} hint={t(`${H}.aheadHint`)} />
            ) : null}
            {cargo.length ? (
              <Part
                icon={Package}
                title={t(`${H}.cargo`, { count: cargo.length })}
                hint={t(`${H}.cargoHint`, { driver: firstName(driver) })}
              />
            ) : null}
          </div>
          <DriverPick
            title={t(split ? `${H}.whoCargo` : from ? `${H}.nearest` : `${H}.who`)}
            candidates={candidates}
            selected={split ? cargoTo : main}
            onSelect={pick}
            now={now}
          />
          {canSplit ? (
            <label className="flex cursor-pointer items-start gap-3">
              <Checkbox
                className="mt-0.5"
                checked={split}
                onCheckedChange={(on) => {
                  setSplit(!!on);
                  setAheadTo(on ? "" : cargoTo);
                }}
              />
              <span>
                <span className="block text-sm font-medium">{t(`${H}.split`)}</span>
                <span className="block text-sm text-muted-foreground">{t(`${H}.splitHint`)}</span>
              </span>
            </label>
          ) : null}
          {split ? (
            <DriverPick
              title={t(`${H}.whoAhead`)}
              candidates={candidates.filter((c) => c.driver.workerId !== cargoTo)}
              selected={aheadTo}
              onSelect={setAheadTo}
              now={now}
            />
          ) : null}
          {chosen && driverDutyPending(chosen) ? (
            <InfoCallout tone="warning" title={t(`${L}.assignDutyPendingTitle`)}>
              {t(`${L}.assignDutyPendingHint`)}
            </InfoCallout>
          ) : null}
        </DialogBody>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose}>
            {t("common.actions.cancel")}
          </Button>
          <Button type="button" disabled={!ready || pending} onClick={() => void submit()}>
            {pending
              ? t("common.actions.saving")
              : chosen && !split
                ? t(`${L}.solve.action.giveTo`, {
                    driver: firstName(chosen),
                    driverTo: nameToUz(firstName(chosen)),
                  })
                : t(`${H}.submit`)}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function Part({ icon: Icon, title, hint }: { icon: typeof Zap; title: string; hint: string }) {
  return (
    <div className="flex items-start gap-3">
      <Icon className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
      <div>
        <p className="text-sm font-semibold">{title}</p>
        <p className="text-sm text-muted-foreground">{hint}</p>
      </div>
    </div>
  );
}

function DriverPick({
  title,
  candidates,
  selected,
  onSelect,
  now,
}: {
  title: string;
  candidates: ReturnType<typeof rankDrivers>;
  selected: string;
  onSelect: (id: string) => void;
  now: number;
}) {
  const { t } = useTranslation();
  const duration = useDuration();
  const presenceText = usePresenceText();
  const [all, setAll] = useState(false);
  if (!candidates.length) return <InfoCallout tone="warning">{t(`${H}.nobody`)}</InfoCallout>;
  const shown = all ? candidates : candidates.slice(0, SHOWN);
  return (
    <div className="space-y-1.5">
      <p className="text-sm font-medium">{title}</p>
      {shown.map(({ driver: d, distanceKm, tier }) => {
        const n = driverNow(d, now);
        const on = selected === d.workerId;
        return (
          <button
            key={d.workerId}
            type="button"
            aria-pressed={on}
            onClick={() => onSelect(d.workerId)}
            className={cn(
              "flex w-full items-center gap-3 rounded-lg border px-3 py-2.5 text-left transition-colors",
              on ? "border-primary bg-primary/5 ring-1 ring-primary" : "border-border hover:bg-muted/50",
            )}
          >
            <DriverAvatar name={d.workerName} avatarUrl={d.avatarUrl} muted={tier === 2} />
            <span className="min-w-0 flex-1">
              <span className="block break-words text-sm font-medium leading-snug">{d.workerName}</span>
              <span className="block text-xs leading-snug text-muted-foreground">
                {joinLabels([
                  n.current
                    ? stepLabel(t, n.current) + (n.minutes != null ? ` ${duration(n.minutes)}` : "")
                    : d.presence === "working"
                      ? t(`${L}.presence.idle`)
                      : presenceText(d),
                  d.totalActive ? t(`${L}.driver.total`, { count: d.totalActive }) : null,
                ])}
                {d.vehicle ? `, ${d.vehicle.name}` : ""}
              </span>
            </span>
            {driverDutyPending(d) ? (
              <Badge variant="outline" className="text-[10px] text-amber-800 dark:text-amber-300">
                {t(`${L}.dutyPendingBadge`)}
              </Badge>
            ) : distanceKm != null ? (
              <span className="shrink-0 text-xs tabular-nums text-muted-foreground">
                {t(`${L}.assignDistance`, { km: distanceKm.toLocaleString("ru-RU") })}
              </span>
            ) : null}
            {on ? <Check className="size-4 shrink-0 text-primary" /> : null}
          </button>
        );
      })}
      {candidates.length > SHOWN ? (
        <Button type="button" variant="ghost" size="sm" className="w-full" onClick={() => setAll((v) => !v)}>
          {t(all ? "roleHome.less" : "roleHome.more", { count: candidates.length - SHOWN })}
        </Button>
      ) : null}
    </div>
  );
}
