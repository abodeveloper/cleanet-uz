import { useState } from "react";
import { Power, PowerOff } from "lucide-react";
import { ConfirmDialog, InfoCallout } from "@/components/common";
import { Button } from "@/components/ui/button";
import { useTranslation } from "@/i18n";
import { cn } from "@/lib/utils";
import { AttendanceCheckScreen } from "@/components/attendance/AttendanceCheckScreen";
import { announceWorkStarted, formatTimeOf, useAttendanceMe } from "@/modules/attendance";
import { isDutyActive, useDutyAction, useLastOrders, useMyDuty } from "@/modules/dispatch";

/**
 * «Bugungi ishim» kartasining birinchi qatori — haydovchining ISH KUNI.
 * Tizim buyurtmani faqat ish kunini boshlagan haydovchiga beradi, shuning
 * uchun boshlanmagan holat ko'zga tashlanadi (asosiy tugma), boshlangani
 * esa sokin bitta qator. Davomat yoqilgan korxonada tugma davomatning
 * «Ishga keldim» iga olib boradi (yuz bilan) — ikki alohida amal bo'lmasin.
 */
export function DriverDutyRow() {
  const { t } = useTranslation();
  const { data, refetch } = useMyDuty();
  const me = useAttendanceMe(!!data?.attendance);
  const [checking, setChecking] = useState<"in" | "out" | null>(null);
  const [offerSkip, setOfferSkip] = useState(false);
  const action = useDutyAction();
  const lastOrders = useLastOrders();
  const [confirming, setConfirming] = useState(false);
  const [askingLast, setAskingLast] = useState(false);
  if (!data) return null;

  const started = !!data.startedAt && !data.endedAt;
  const ended = !!data.endedAt;
  const inLast = started && !!data.lastOrdersAt;
  // Oylikdagi haydovchiga ish tugashidan bir soat oldin ochiladi (server ham tekshiradi).
  const vanNumbers = data.vanOrders.map((o) => `№ ${o.orderNumber}`).join(', ');
  const overnight = data.vanOrders.some((o) => o.overnight);
  const lastLocked = !!data.lastOrdersFrom && new Date(data.lastOrdersFrom).getTime() > Date.now();
  const start = () =>
    action.mutate("start", {
      // Ish boshlandi — «Bugun qaysi mashinadasiz?» savoli shu signaldan.
      onSuccess: () => announceWorkStarted(),
    });

  // Davomat yoqiq bo'lsa tugma yuz so'raydi — lekin u ishni TO'SMAYDI: yuz yoki
  // joy o'tmasa haydovchi «Belgilamasdan boshlash» bilan ishga chiqadi.
  const startClick = () => {
    // Yuzi kiritilmagan yoki telefon usuli o'chiq — so'rash ma'nosiz, to'smaymiz.
    if (data.attendance && !data.checkedIn && canCheck) setChecking("in");
    else start();
  };
  const check = me.data?.tracked ? me.data : null;
  const canCheck = !!check?.phoneAllowed && check.hasFace && check.engineReady;
  const closeCheck = () => {
    const direction = checking;
    setChecking(null);
    void refetch().then(({ data: next }) => {
      if (direction === "in" && isDutyActive(next)) announceWorkStarted();
      else if (direction === "in") setOfferSkip(true);
    });
  };
  const startButton = (
    <Button type="button" size="sm" disabled={action.isPending} onClick={startClick}>
      <Power className="size-4" />
      {ended ? t("dispatch.duty.restart") : t("dispatch.duty.start")}
    </Button>
  );

  return (
    <div
      className={cn(
        "flex flex-wrap items-center gap-3 px-4 py-3",
        !started && !ended && "bg-primary/5 dark:bg-primary/10",
      )}
    >
      <span
        className={cn(
          "flex size-9 shrink-0 items-center justify-center rounded-lg",
          started
            ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
            : "bg-muted text-muted-foreground dark:bg-white/10",
        )}
      >
        {started ? <Power className="size-4" /> : <PowerOff className="size-4" />}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-semibold">
          {inLast
            ? data.openOrders > 0
              ? t("dispatch.duty.lastOrdersOn", { count: data.openOrders })
              : t("dispatch.duty.lastOrdersEmpty")
            : started
              ? t("dispatch.duty.working", { time: formatTimeOf(data.startedAt) })
              : ended
                ? t("dispatch.duty.endedTitle", { time: formatTimeOf(data.endedAt) })
                : t("dispatch.duty.notStarted")}
        </span>
        {!started ? (
          <span className="block text-xs text-muted-foreground">
            {data.offHoursWork
              ? t("dispatch.duty.offHoursWork", { n: data.offHoursWork.orderNumber })
              : data.attendance
              ? t("dispatch.duty.hintAttendance")
              : data.dispatchMode === "manual"
                ? t("dispatch.duty.hintManual")
                : t("dispatch.duty.hintAuto")}
          </span>
        ) : inLast ? (
          <span className="block text-xs text-muted-foreground">
            {t("dispatch.duty.lastOrdersSince", { time: formatTimeOf(data.lastOrdersAt) })}
          </span>
        ) : data.offersFrom || data.shiftEnd || data.doneToday > 0 ? (
          <span className="block text-xs text-muted-foreground">
            {data.offersFrom
              ? t("dispatch.duty.offersFrom", { time: data.offersFrom })
              : data.shiftEnd
              ? t("dispatch.duty.shiftEnd", { time: formatTimeOf(data.shiftEnd) })
              : t("dispatch.duty.doneToday", { count: data.doneToday })}
          </span>
        ) : null}
      </span>
      {data.vanOrders.length > 0 && (overnight || ended) ? (
        <div className="w-full">
          <InfoCallout tone="warning">
            {t(overnight ? "dispatch.duty.vanOvernight" : "dispatch.duty.vanLeft", {
              count: data.vanOrders.length,
              orders: vanNumbers,
            })}
          </InfoCallout>
        </div>
      ) : null}
      {started ? (
        // Telefonda tugmalar matn OSTIDA, to'liq enida — yonma-yon turganda
        // «Ish kunida · 09:52 dan» to'rt qatorga sinardi.
        <div className="flex w-full gap-2 sm:w-auto [&>button]:flex-1 sm:[&>button]:flex-none">
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={lastOrders.isPending || (!inLast && lastLocked)}
          onClick={() => (inLast ? lastOrders.mutate(false) : setAskingLast(true))}
        >
          {inLast
            ? t("dispatch.duty.lastOrdersResume")
            : lastLocked
              ? t("dispatch.duty.lastOrdersUntil", { time: formatTimeOf(data.lastOrdersFrom) })
              : t("dispatch.duty.lastOrders")}
        </Button>
        <Button type="button" size="sm" variant="outline" onClick={() => setConfirming(true)}>
          {t("dispatch.duty.end")}
        </Button>
        </div>
      ) : null}
      {started ? null : startButton}
      {offerSkip && !started ? (
        <div className="flex w-full flex-wrap items-center gap-2">
          <p className="min-w-0 flex-1 text-xs text-muted-foreground">
            {t("dispatch.duty.skipHint")}
          </p>
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={action.isPending}
            onClick={() => {
              setOfferSkip(false);
              start();
            }}
          >
            {t("dispatch.duty.skipStart")}
          </Button>
        </div>
      ) : null}
      {checking && check ? (
        <AttendanceCheckScreen
          direction={checking}
          locationChecked={check.locationChecked}
          locationRequired={check.locationRequired === true}
          workshop={check.workshop ?? null}
          onClose={closeCheck}
        />
      ) : null}
      <ConfirmDialog
        open={askingLast}
        onOpenChange={setAskingLast}
        title={t("dispatch.duty.lastOrdersTitle")}
        description={t("dispatch.duty.lastOrdersText", { count: data.openOrders })}
        confirmVariant="default"
        confirmLabel={t("dispatch.duty.lastOrdersConfirm")}
        isLoading={lastOrders.isPending}
        onConfirm={() => lastOrders.mutate(true, { onSuccess: () => setAskingLast(false) })}
      />
      <ConfirmDialog
        open={confirming}
        onOpenChange={setConfirming}
        title={t("dispatch.duty.endTitle")}
        description={
          data.vanOrders.length > 0
            ? t("dispatch.duty.endVanText", { count: data.vanOrders.length, orders: vanNumbers })
            : t("dispatch.duty.endText")
        }
        confirmVariant="default"
        confirmLabel={
          data.vanOrders.length > 0
            ? t("dispatch.duty.endVanConfirm")
            : t("dispatch.duty.end")
        }
        isLoading={action.isPending}
        onConfirm={() => {
          // Kelgani yozilgan bo'lsa ketish davomatda belgilanadi (yuz bilan).
          if (data.checkedIn) {
            setConfirming(false);
            if (canCheck) setChecking("out");
            else action.mutate("end");
          } else action.mutate("end", { onSuccess: () => setConfirming(false) });
        }}
      />
    </div>
  );
}
