import { useState } from "react";
import {
  Clock,
  Coffee,
  Fuel,
  Loader2,
  MoreHorizontal,
  PackageCheck,
  PackageX,
  PauseCircle,
  PlayCircle,
  TimerReset,
  Route,
  Undo2,
  UtensilsCrossed,
  Warehouse,
  Wrench,
} from "lucide-react";
import { ConfirmDialog } from "@/components/common";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { useNow } from "@/hooks/useNow";
import { useTranslation } from "@/i18n";
import { cn } from "@/lib/utils";
import { useTasksSummary } from "@/modules/orders";
import {
  useCancelReturnToWorkshop,
  useDriverTrip,
  useExtendDriverTripPause,
  useHandoverAllPickups,
  usePauseDriverTrip,
  useResumeDriverTrip,
  useReturnToWorkshop,
} from "@/modules/orders/hooks/useDriverTrip";
import {
  TRIP_PAUSE_MINUTES,
  TRIP_PAUSE_REASONS,
  TRIP_RETURN_REASONS,
  type TripPauseReason,
  type TripReturnReason,
} from "@/modules/orders/utils/driver-trip";
import { formatRemaining } from "@/modules/notifications/lib/notification-format";
import { businessClock } from "@/modules/orders/utils/time-window";
import { appToast } from "@/lib/app-toast";
import { useMyVehicle } from "@/modules/driver-tracking";
import { BreakdownReportDialog } from "./breakdown/BreakdownReportDialog";

/** «Ta'mir» bu yerda yo'q: u «Mashina buzildi» ning «O'zim tuzataman» javobi. */
const PAUSE_REASONS = TRIP_PAUSE_REASONS.filter((r) => r !== "repair");

/**
 * Haydovchi SAFARI paneli («Mashinam» ostida). Safar O'ZI boshlanadi
 * (birinchi «Yo'ldaman»); reja holatida panel shuni aytadi.
 * Haydovchi faqat ikki narsani aytadi: TO'XTASH (sabab + taxminiy vaqt —
 * reys shuncha suriladi, dispetcherga «yetib bormadi» chiqmaydi) va SEXGA
 * QAYTISH («Mashina to'ldi» — qolganlari keyingi safarga). Sexda —
 * mashinadagilarni BITTA amal bilan topshirish.
 */
export function DriverTripBar({ embedded = false }: { embedded?: boolean }) {
  // «Bugungi ishim» kartasi ichida — o'z kartasisiz (mashina qatori bilan bitta).
  const Shell = embedded ? EmbeddedShell : Card;
  const { t } = useTranslation();
  const { data } = useDriverTrip();
  const summary = useTasksSummary().data;
  const pause = usePauseDriverTrip();
  const resume = useResumeDriverTrip();
  const extend = useExtendDriverTripPause();
  const goBack = useReturnToWorkshop();
  const cancelBack = useCancelReturnToWorkshop();
  const handover = useHandoverAllPickups();
  const [pauseOpen, setPauseOpen] = useState(false);
  const [extendOpen, setExtendOpen] = useState(false);
  const [extendBy, setExtendBy] = useState<number>(15);
  const [returnOpen, setReturnOpen] = useState(false);
  // Har safar amali tasdiq bilan — tasodifiy bosish reys vaqtlarini surardi.
  const [confirm, setConfirm] = useState<null | "resume" | "cancelReturn" | "handover">(null);
  const [reason, setReason] = useState<TripPauseReason>("fuel");
  const [returnReason, setReturnReason] = useState<TripReturnReason>("full");
  const [minutes, setMinutes] = useState<number>(15);
  const now = useNow();

  const [brokenOpen, setBrokenOpen] = useState(false);
  const hasVehicle = !!useMyVehicle(true).data?.current;

  const inVan = summary?.driverStages?.pickup?.in_van ?? 0;
  if (!data) return null;
  const pauseDialog = (
    <ConfirmDialog
        open={pauseOpen}
        onOpenChange={setPauseOpen}
        title={t(data.trip ? "tasks.driver.trip.pauseTitle" : "tasks.driver.trip.planBreak")}
        description={t("tasks.driver.trip.pauseHint")}
        confirmVariant="default"
        confirmLabel={t(data.trip ? "tasks.driver.trip.pauseSubmit" : "tasks.driver.trip.planBreakStart")}
        isLoading={pause.isPending}
        onConfirm={() =>
          pause.mutate({ reason, minutes }, { onSuccess: () => setPauseOpen(false) })
        }
      >
        <div className="space-y-2">
          <p className="text-sm font-medium">{t("tasks.driver.trip.pauseReason")}</p>
          <ReasonTiles
            options={PAUSE_REASONS}
            value={reason}
            onChange={setReason}
            icon={(r) => REASON_ICON[r]}
            label={(r) => t(`tasks.driver.trip.reason.${r}`)}
          />
        </div>
        <div className="space-y-2">
          <p className="text-sm font-medium">{t("tasks.driver.trip.pauseMinutes")}</p>
          <div className="grid grid-cols-4 gap-2">
            {TRIP_PAUSE_MINUTES.map((m) => (
              <button
                key={m}
                type="button"
                aria-pressed={minutes === m}
                onClick={() => setMinutes(m)}
                className={cn(
                  "flex items-center justify-center rounded-lg border px-2 py-2 text-sm font-medium tabular-nums transition-colors",
                  minutes === m
                    ? "border-primary bg-primary/5 text-foreground ring-1 ring-primary"
                    : "border-border text-muted-foreground hover:bg-muted/50 hover:text-foreground dark:border-white/15",
                )}
              >
                {t("tasks.driver.trip.minutes", { count: m })}
              </button>
            ))}
          </div>
        </div>
      </ConfirmDialog>
  );
  const brokenButton = (
    <Button
      type="button"
      variant="outline"
      size="sm"
      className="w-full"
      onClick={() => setBrokenOpen(true)}
    >
      <Wrench className="size-3.5" />
      {t("dispatch.breakdown.button")}
    </Button>
  );
  const brokenDialog = (
    <BreakdownReportDialog open={brokenOpen} onOpenChange={setBrokenOpen} hasVehicle={hasVehicle} />
  );
  if (!data.trip) {
    // Reja: panel baribir ko'rinadi — safar qachon boshlanishi va to'xtash
    // qayerda chiqishi aytiladi (yashirilganda haydovchi uni topolmagan).
    return (
      <>
      <Shell className="flex flex-wrap items-center gap-3 px-4 py-3">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground dark:bg-white/10">
          <Route className="size-4" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-semibold">{t("tasks.driver.trip.notStarted")}</span>
          <span className="block text-xs text-muted-foreground">{t("tasks.driver.trip.notStartedHint")}</span>
        </span>
        <Button type="button" variant="outline" size="sm" onClick={() => setPauseOpen(true)}>
          <Coffee className="size-3.5" />
          {t("tasks.driver.trip.planBreak")}
        </Button>
        {brokenButton}
      </Shell>
      {pauseDialog}
      {brokenDialog}
      </>
    );
  }
  const trip = data.trip;
  const p = trip.pause;
  // Qolgan vaqt jonli (server javobi har daqiqada keladi).
  const left = p
    ? Math.round(p.plannedMinutes - (now - new Date(p.startedAt).getTime()) / 60_000)
    : 0;

  const runHandover = (after?: () => void) =>
    handover.mutate(undefined, {
      onSuccess: (res) => {
        after?.();
        const r = res as { done: number[]; failed: { orderNumber: number; reason: string }[] };
        if (r.done.length) appToast.success("tasks.driver.trip.handoverDone", { count: r.done.length });
        for (const f of r.failed) {
          appToast.error(t("tasks.driver.trip.handoverFailed", { number: f.orderNumber, reason: f.reason }));
        }
      },
    });

  return (
    <>
      <Shell className="flex flex-wrap items-center gap-3 px-4 py-3">
        <span
          className={cn(
            "flex size-9 shrink-0 items-center justify-center rounded-lg",
            p
              ? "bg-amber-500/10 text-amber-700 dark:text-amber-300"
              : "bg-primary/10 text-primary",
          )}
        >
          {p ? (
            <PauseCircle className="size-4" />
          ) : data.mode === "returning" ? (
            <Warehouse className="size-4" />
          ) : (
            <Route className="size-4" />
          )}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-semibold">
            {p
              ? t("tasks.driver.trip.paused", { reason: t(`tasks.driver.trip.reason.${p.reason}`) })
              : data.mode === "returning"
                ? trip.returnReason
                  ? t("tasks.driver.trip.returningWith", {
                      reason: t(`tasks.driver.trip.returnReasons.${trip.returnReason}`),
                    })
                  : t("tasks.driver.trip.returning")
                : t("tasks.driver.trip.onTrip", { time: businessClock(new Date(trip.startedAt)) })}
          </span>
          {p ? (
            <span className={cn("block text-xs", left < 0 ? "text-amber-700 dark:text-amber-300" : "text-muted-foreground")}>
              {left >= 0
                ? t("tasks.driver.trip.pausedLeft", { time: formatRemaining(Math.max(1, left), t) })
                : t("tasks.driver.trip.pausedOver", { time: formatRemaining(-left, t) })}
            </span>
          ) : data.mode === "returning" ? (
            <span className="block text-xs text-muted-foreground">
              {t("tasks.driver.trip.returningHint")}
            </span>
          ) : null}
        </span>
        <div className="flex w-full flex-wrap gap-2 sm:w-auto [&>button]:flex-1 sm:[&>button]:flex-none">
          {p ? (
            <>
              <Button type="button" size="sm" onClick={() => setConfirm("resume")} disabled={resume.isPending}>
                {resume.isPending ? <Loader2 className="size-3.5 animate-spin" /> : <PlayCircle className="size-3.5" />}
                {t("tasks.driver.trip.resume")}
              </Button>
              <Button type="button" variant="outline" size="sm" onClick={() => setExtendOpen(true)}>
                <TimerReset className="size-3.5" />
                {t("tasks.driver.trip.extend")}
              </Button>
            </>
          ) : data.mode === "returning" ? (
            <>
              {inVan > 0 ? (
                <Button type="button" size="sm" onClick={() => setConfirm("handover")} disabled={handover.isPending}>
                  {handover.isPending ? <Loader2 className="size-3.5 animate-spin" /> : <PackageCheck className="size-3.5" />}
                  {t("tasks.driver.trip.handoverAll", { count: inVan })}
                </Button>
              ) : null}
              <Button type="button" variant="outline" size="sm" onClick={() => setPauseOpen(true)}>
                <PauseCircle className="size-3.5" />
                {t("tasks.driver.trip.pause")}
              </Button>
              <Button type="button" variant="outline" size="sm" onClick={() => setConfirm("cancelReturn")} disabled={cancelBack.isPending}>
                <Undo2 className="size-3.5" />
                {t("tasks.driver.trip.cancelReturn")}
              </Button>
            </>
          ) : (
            <>
              <Button type="button" variant="outline" size="sm" onClick={() => setPauseOpen(true)}>
                <PauseCircle className="size-3.5" />
                {t("tasks.driver.trip.pause")}
              </Button>
              <Button type="button" variant="outline" size="sm" onClick={() => setReturnOpen(true)}>
                <Warehouse className="size-3.5" />
                {t("tasks.driver.trip.returnBtn")}
              </Button>
            </>
          )}
        </div>
        {brokenButton}
      </Shell>

      {pauseDialog}
      {brokenDialog}

      {/* Uzaytirish: avval qancha qolgani, so'ng qancha qo'shiladi va
          yangi taxminiy yo'lga chiqish vaqti — tugmalar qatorida emas. */}
      <ConfirmDialog
        open={extendOpen}
        onOpenChange={setExtendOpen}
        title={t("tasks.driver.trip.extendTitle")}
        description={t("tasks.driver.trip.extendHint")}
        confirmVariant="default"
        confirmLabel={t("tasks.driver.trip.extendSubmit", { count: extendBy })}
        isLoading={extend.isPending}
        onConfirm={() =>
          extend.mutate(extendBy, {
            onSuccess: () => {
              setExtendOpen(false);
              appToast.success("tasks.driver.trip.extended", { count: extendBy });
            },
          })
        }
      >
        {p ? (
          <div className="flex items-center gap-3 rounded-xl bg-muted/50 px-3 py-2.5 dark:bg-white/5">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-amber-500/10 text-amber-700 dark:text-amber-300">
              <PauseCircle className="size-4" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-semibold">
                {t(`tasks.driver.trip.reason.${p.reason}`)}
              </span>
              <span className={cn("block text-xs", left < 0 ? "text-amber-700 dark:text-amber-300" : "text-muted-foreground")}>
                {left >= 0
                  ? t("tasks.driver.trip.pausedLeft", { time: formatRemaining(Math.max(1, left), t) })
                  : t("tasks.driver.trip.pausedOver", { time: formatRemaining(-left, t) })}
              </span>
            </span>
          </div>
        ) : null}
        <div className="space-y-2">
          <p className="text-sm font-medium">{t("tasks.driver.trip.extendBy")}</p>
          <div className="grid grid-cols-4 gap-2">
            {TRIP_PAUSE_MINUTES.map((m) => (
              <button
                key={m}
                type="button"
                aria-pressed={extendBy === m}
                onClick={() => setExtendBy(m)}
                className={cn(
                  "flex items-center justify-center rounded-lg border px-2 py-2 text-sm font-medium tabular-nums transition-colors",
                  extendBy === m
                    ? "border-primary bg-primary/5 text-foreground ring-1 ring-primary"
                    : "border-border text-muted-foreground hover:bg-muted/50 hover:text-foreground dark:border-white/15",
                )}
              >
                +{t("tasks.driver.trip.minutes", { count: m })}
              </button>
            ))}
          </div>
          {p ? (
            <p className="text-xs text-muted-foreground">
              {t("tasks.driver.trip.extendUntil", {
                time: businessClock(
                  new Date(Math.max(now, new Date(p.startedAt).getTime() + (p.plannedMinutes + extendBy) * 60_000)),
                ),
              })}
            </p>
          ) : null}
        </div>
      </ConfirmDialog>

      <ConfirmDialog
        open={returnOpen}
        onOpenChange={setReturnOpen}
        title={t("tasks.driver.trip.returnTitle")}
        description={t("tasks.driver.trip.returnText")}
        confirmVariant="default"
        confirmLabel={t("tasks.driver.trip.returnBtn")}
        isLoading={goBack.isPending}
        onConfirm={() => goBack.mutate(returnReason, { onSuccess: () => setReturnOpen(false) })}
      >
        <div className="space-y-2">
          <p className="text-sm font-medium">{t("tasks.driver.trip.returnReason")}</p>
          <ReasonTiles
            options={TRIP_RETURN_REASONS}
            value={returnReason}
            onChange={setReturnReason}
            icon={(r) => RETURN_ICON[r]}
            label={(r) => t(`tasks.driver.trip.returnReasons.${r}`)}
          />
        </div>
      </ConfirmDialog>

      <ConfirmDialog
        open={confirm !== null}
        onOpenChange={(o) => !o && setConfirm(null)}
        title={
          confirm === "handover"
            ? t("tasks.driver.trip.handoverTitle", { count: inVan })
            : confirm === "cancelReturn"
              ? t("tasks.driver.trip.cancelReturnTitle")
              : t("tasks.driver.trip.resumeTitle")
        }
        description={
          confirm === "handover"
            ? t("tasks.driver.trip.handoverText")
            : confirm === "cancelReturn"
              ? t("tasks.driver.trip.cancelReturnText")
              : t("tasks.driver.trip.resumeText")
        }
        confirmVariant="default"
        confirmLabel={
          confirm === "handover"
            ? t("tasks.driver.trip.handoverAll", { count: inVan })
            : confirm === "cancelReturn"
              ? t("tasks.driver.trip.cancelReturnConfirm")
              : t("tasks.driver.trip.resume")
        }
        isLoading={handover.isPending || cancelBack.isPending || resume.isPending}
        onConfirm={() => {
          const done = { onSuccess: () => setConfirm(null) };
          if (confirm === "handover") runHandover(done.onSuccess);
          else if (confirm === "cancelReturn") cancelBack.mutate(undefined, done);
          else resume.mutate(undefined, done);
        }}
      />
    </>
  );
}

function EmbeddedShell({ className, children }: { className?: string; children: React.ReactNode }) {
  return <div className={className}>{children}</div>;
}

/** Sabab — ikonka bilan (oyna «quruq» deb rad etilgan). */
const REASON_ICON: Record<TripPauseReason, typeof Fuel> = {
  fuel: Fuel,
  lunch: UtensilsCrossed,
  repair: Wrench,
  other: MoreHorizontal,
};

/** Sexga qaytish sababi — ikonka bilan (to'xtash oynasi bilan bir xil). */
const RETURN_ICON: Record<TripReturnReason, typeof Fuel> = {
  full: PackageX,
  day_end: Clock,
  other: MoreHorizontal,
};

/** Sabab tanlovi — ikonkali kataklar (to'xtash va sexga qaytish oynalari). */
export function ReasonTiles<R extends string>({
  options,
  value,
  onChange,
  icon,
  label,
}: {
  options: readonly R[];
  value: R;
  onChange: (r: R) => void;
  icon: (r: R) => typeof Fuel;
  label: (r: R) => string;
}) {
  return (
    // 3 va 5 ta sabab — uch ustun (5 da «4 + 1» qolib ketardi), 4 ta — to'rt.
    <div
      className={cn(
        "grid gap-2",
        options.length === 3 || options.length > 4 ? "grid-cols-3" : "grid-cols-2 sm:grid-cols-4",
      )}
    >
      {options.map((r) => {
        const Icon = icon(r);
        const active = value === r;
        return (
          <button
            key={r}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(r)}
            className={cn(
              "flex flex-col items-center gap-2 rounded-xl border px-2 py-3 text-center text-sm font-medium transition-colors",
              active
                ? "border-primary bg-primary/5 text-foreground ring-1 ring-primary"
                : "border-border text-muted-foreground hover:bg-muted/50 hover:text-foreground dark:border-white/15",
            )}
          >
            <span
              className={cn(
                "flex size-9 items-center justify-center rounded-full",
                active ? "bg-primary text-primary-foreground" : "bg-muted dark:bg-white/10",
              )}
            >
              <Icon className="size-4" />
            </span>
            {label(r)}
          </button>
        );
      })}
    </div>
  );
}
