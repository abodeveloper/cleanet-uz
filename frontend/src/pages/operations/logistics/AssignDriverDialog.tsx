import { lowerFirst } from '@/modules/text/join-text';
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
  driverDutyPending,
  driverNow,
  rankDrivers,
  stepLabel,
  type LogisticsDriver,
  type LogisticsOrderCard,
} from "@/modules/operations";
import { cn } from "@/lib/utils";
import { useTranslation } from "@/i18n";
import { InfoCallout } from "@/components/common";
import {
  pinAtLimitKeys,
  suggestionLine,
  useDriverSuggestions,
  type DriverSuggestion,
} from "@/modules/dispatch";
import { L, useAssignDriver, useAssignMany, useDuration, usePresenceText } from "./logistics-hooks";
import { DriverAvatar, PhaseBadge } from "./logistics-ui";

/**
 * Kimga berish — tavsiya tartibida (`rankDrivers`): ishda va bo'sh, keyin
 * band, oxirida ishda emaslar; guruh ichida mijozga yaqini. Sahifadagi
 * tayinlashning YAGONA yo'li (sudrab tashlash olib tashlangan: jadvalda
 * u kerak emas, telefonda esa umuman ishlamasdi).
 */
export function AssignDriverDialog({
  target,
  preferId = null,
  bulk = null,
  drivers,
  now,
  onClose,
}: {
  target: LogisticsOrderCard | null;
  /** «Davronga berish» bosilgan — oyna o'sha haydovchi bilan ochiladi. */
  preferId?: string | null;
  /**
   * Haydovchining HAMMA berib bo'ladigan buyurtmasi birdan (mashina buzildi).
   * `staying` — mashinadagi gilam, berilmaydi, faqat aytiladi.
   */
  bulk?: {
    fromId: string;
    fromName: string;
    orders: LogisticsOrderCard[];
    staying: LogisticsOrderCard[];
  } | null;
  drivers: LogisticsDriver[];
  now: number;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const duration = useDuration();
  const presenceText = usePresenceText();
  const [chosenId, setDriverId] = useState("");
  const close = () => {
    onClose();
    setDriverId("");
  };
  const assign = useAssignDriver(close);
  const handOff = useAssignMany(`${L}.handOff.done`, close);
  // Tavsiya tartibi — bitta buyurtma bo'yicha (ko'pda birinchisi: reysdagi navbatdagi).
  const ref = target ?? bulk?.orders[0] ?? null;
  const open = !!target || !!bulk;
  const phase = ref?.phase ?? "pickup";
  const isReassign = !!target && target.step !== "pool";
  const candidates = ref
    ? rankDrivers(ref, drivers).filter(
        (c) => !bulk || (c.driver.workerId !== bulk.fromId && !c.driver.broken),
      )
    : [];
  const pending = assign.isPending || handOff.isPending;
  // Yo‘l ta’siri — usuldan qat’i nazar (qo‘lda ham): pin qarori uchun kerak.
  const suggestOn = !!target;
  const suggestions = useDriverSuggestions(target?.id ?? null, phase, suggestOn);
  const ranked = suggestOn ? (suggestions.data?.options ?? null) : null;
  const best = ranked?.find((o) => o.best && !o.current) ?? null;
  // «Davronga berish» dagi odam faqat tizim ham to'siq ko'rmasa oldindan
  // tanlanadi. Aks holda hech kim: tugmada nomi aytilmagan boshqa odamga
  // o'qilmasdan berib yuborilmasin.
  const askedOpt = ranked?.find((o) => o.driverId === preferId) ?? null;
  const preselected = preferId
    ? !ranked || (askedOpt && !askedOpt.skip && askedOpt.newLate === 0 && !askedOpt.atLimit)
      ? preferId
      : ""
    : (best?.driverId ?? "");
  const driverId = chosenId || (target ? preselected : "");
  const selectedOpt = ranked?.find((o) => o.driverId === driverId) ?? null;
  const tierTitle = [t(`${L}.assignGroup.free`), t(`${L}.assignGroup.busy`), t(`${L}.offSection`)];

  return (
    <Dialog open={open} onOpenChange={(v) => !v && close()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>
            {bulk
              ? t(`${L}.handOff.title`, { name: bulk.fromName })
              : isReassign
              ? t(`${L}.reassignTitle`)
              : phase === "pickup"
                ? t(`${L}.assignPickup`)
                : t(`${L}.assignDelivery`)}
          </DialogTitle>
        </DialogHeader>
        <DialogBody className="space-y-4">
          {bulk ? (
            <div className="space-y-2">
              <p className="text-sm text-muted-foreground">{t(`${L}.handOff.hint`)}</p>
              <div className="rounded-lg border border-border bg-muted/40 px-3 py-2.5">
                <p className="text-xs font-medium text-muted-foreground">
                  {t(`${L}.handOff.moving`, { count: bulk.orders.length })}
                </p>
                <ul className="mt-1 max-h-36 space-y-0.5 overflow-y-auto">
                  {bulk.orders.map((o) => (
                    <li key={o.id} className="flex items-center gap-2 text-sm">
                      <span className="truncate">
                        № {o.orderNumber}, {o.customerName}
                      </span>
                      <PhaseBadge phase={o.phase} />
                    </li>
                  ))}
                </ul>
              </div>
              {bulk.staying.length ? (
                <InfoCallout tone="warning">
                  {t(`${L}.handOff.staying`, {
                    orders: bulk.staying.map((o) => `№ ${o.orderNumber}`).join(", "),
                  })}
                </InfoCallout>
              ) : null}
            </div>
          ) : target ? (
            <div className="rounded-lg border border-border bg-muted/40 px-3 py-2.5">
              <p className="flex items-center gap-2 text-sm font-medium">
                <span className="truncate">
                  № {target.orderNumber}, {target.customerName}
                </span>
                <PhaseBadge phase={target.phase} />
              </p>
              {target.address ? (
                <p className="mt-0.5 text-xs text-muted-foreground">{target.address}</p>
              ) : null}
            </div>
          ) : null}
          {suggestOn && suggestions.isLoading ? (
            <p className="text-sm text-muted-foreground">{t("dispatch.suggest.loading")}</p>
          ) : null}
          {ranked ? (
            <SuggestionList
              phase={phase}
              options={ranked}
              hasLocation={suggestions.data?.hasLocation ?? false}
              overdue={suggestions.data?.overdue ?? false}
              laterDay={suggestions.data?.laterDay ?? false}
              drivers={drivers}
              preferId={preferId}
              selectedId={driverId}
              onSelect={setDriverId}
            />
          ) : null}
          {!ranked && !(suggestOn && suggestions.isLoading) && [0, 1, 2].map((tier) => {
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
                  const current = !bulk && target?.driverId === d.workerId;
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
                              ? `${stepLabel(t, n.current)}${n.minutes != null ? `, ${duration(n.minutes)}` : ""}`
                              : d.presence === "working"
                                ? t(`${L}.presence.idle`)
                                : presenceText(d),
                            d.totalActive > 0 ? lowerFirst(t(`${L}.driver.total`, { count: d.totalActive })) : null,
                            d.vehicle?.name ?? null,
                          ]
                            .filter(Boolean)
                            .join(", ")}
                        </span>
                      </span>
                      {current ? (
                        <Badge variant="muted" className="text-[10px]">
                          {t(`${L}.assignCurrent`)}
                        </Badge>
                      ) : driverDutyPending(d) ? (
                        <Badge variant="outline" className="text-[10px] text-amber-800 dark:text-amber-300">
                          {t(`${L}.dutyPendingBadge`)}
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
          {(() => {
            const picked = drivers.find((d) => d.workerId === driverId);
            return picked && driverDutyPending(picked) ? (
              <InfoCallout tone="warning" title={t(`${L}.assignDutyPendingTitle`)}>
                {t(`${L}.assignDutyPendingHint`)}
              </InfoCallout>
            ) : null;
          })()}
          {target && selectedOpt?.atLimit && !selectedOpt.current ? (
            <InfoCallout tone="warning" title={t(pinAtLimitKeys(phase).title)}>
              {t(pinAtLimitKeys(phase).hint)}
            </InfoCallout>
          ) : null}
          {target && driverId && !suggestions.isLoading && !(selectedOpt?.atLimit && !selectedOpt.current) ? (
            <InfoCallout tone="info">{t("dispatch.pin.hint")}</InfoCallout>
          ) : null}
        </DialogBody>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={close}>
            {t("common.actions.cancel")}
          </Button>
          <Button
            type="button"
            // Kim tanlangani ro'yxatda ko'rinmaguncha tasdiqlab bo'lmaydi.
            disabled={!driverId || !open || pending || suggestions.isLoading}
            onClick={() => {
              if (bulk) handOff.mutate(bulk.orders.map((order) => ({ order, driverId })));
              else if (target) assign.mutate({ order: target, driverId });
            }}
          >
            {pending
              ? t("common.actions.saving")
              : bulk
                ? t(`${L}.handOff.submit`, { count: bulk.orders.length })
                : isReassign
                ? t(`${L}.reassignSubmit`)
                : t("dispatch.pin.submit")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/**
 * Tavsiya tartibidagi ro'yxat — har qatorda NEGA: qo'shimcha yo'l, kim
 * kechikadi, qo'lida nechta buyurtma; nomzod emaslar pastda, sababi bilan.
 */
function SuggestionList({
  phase,
  options,
  hasLocation,
  overdue,
  laterDay,
  drivers,
  preferId,
  selectedId,
  onSelect,
}: {
  phase: "pickup" | "delivery";
  options: DriverSuggestion[];
  hasLocation: boolean;
  overdue: boolean;
  laterDay: boolean;
  drivers: LogisticsDriver[];
  preferId: string | null;
  selectedId: string;
  onSelect: (id: string) => void;
}) {
  const { t } = useTranslation();
  const atLimit = pinAtLimitKeys(phase);
  const byId = new Map(drivers.map((d) => [d.workerId, d]));
  // Qatordagi tugmada nomi aytilgan odam TEPADA: tizim yo'l bo'yicha boshqasini
  // afzal ko'rsa, u ro'yxat oxirida belgilangan holda ko'rinmay qolardi.
  const asked = options.filter((o) => o.driverId === preferId);
  const fit = options.filter((o) => !o.skip && o.driverId !== preferId);
  const rest = options.filter((o) => o.skip && o.driverId !== preferId);
  const row = (o: DriverSuggestion) => {
    const selected = selectedId === o.driverId;
    const d = byId.get(o.driverId);
    return (
      <button
        key={o.driverId}
        type="button"
        disabled={o.current}
        onClick={() => onSelect(o.driverId)}
        className={cn(
          "flex w-full items-center gap-3 rounded-lg border px-3 py-2.5 text-left transition-colors",
          selected ? "border-primary bg-primary/5 ring-1 ring-primary" : "border-border hover:bg-muted/50",
          o.current && "cursor-default opacity-60",
        )}
      >
        <DriverAvatar name={o.name} avatarUrl={o.avatarUrl} muted={!!o.skip} />
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-2">
            <span className="truncate text-sm font-medium">{o.name}</span>
            {o.best && !o.current ? (
              <Badge variant="success" className="text-[10px]">
                {t("dispatch.suggest.best")}
              </Badge>
            ) : null}
            {o.onRoute && !o.current ? (
              <Badge variant="outline" className="text-[10px]">
                {t("dispatch.suggest.onRoute")}
              </Badge>
            ) : null}
            {o.atLimit && !o.current ? (
              <Badge variant="warning" className="text-[10px]">
                {t(atLimit.title)}
              </Badge>
            ) : null}
            {o.current ? (
              <Badge variant="muted" className="text-[10px]">
                {t(`${L}.assignCurrent`)}
              </Badge>
            ) : null}
          </span>
          <span
            className={cn(
              "line-clamp-2 block text-xs text-muted-foreground",
              !o.skip && o.newLate > 0 && "text-amber-700 dark:text-amber-400",
            )}
          >
            {[suggestionLine(t, o, hasLocation && !laterDay, overdue), d?.vehicle?.name ?? null].filter(Boolean).join(", ")}
          </span>
        </span>
        {selected ? <Check className="size-4 shrink-0 text-primary" /> : null}
      </button>
    );
  };
  return (
    <div className="space-y-3">
      {!hasLocation ? <InfoCallout tone="warning">{t("dispatch.suggest.noLocation")}</InfoCallout> : null}
      {hasLocation && laterDay ? <InfoCallout tone="info">{t("dispatch.suggest.laterDay")}</InfoCallout> : null}
      {asked.map(row)}
      {fit.length ? (
        <div className="space-y-1.5">
          <p className="text-xs font-medium text-muted-foreground">{t("dispatch.suggest.title")}</p>
          {fit.map(row)}
        </div>
      ) : null}
      {rest.length ? (
        <div className="space-y-1.5">
          <p className="text-xs font-medium text-muted-foreground">{t("dispatch.suggest.others")}</p>
          {rest.map(row)}
        </div>
      ) : null}
    </div>
  );
}
