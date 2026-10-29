import { useState } from "react";
import { Link } from "react-router-dom";
import { Power, PowerOff } from "lucide-react";
import { ConfirmDialog } from "@/components/common";
import { Button } from "@/components/ui/button";
import { useTranslation } from "@/i18n";
import { cn } from "@/lib/utils";
import { announceWorkStarted, formatTimeOf } from "@/modules/attendance";
import { useDutyAction, useMyDuty } from "@/modules/dispatch";

/**
 * «Bugungi ishim» kartasining birinchi qatori — haydovchining ISH KUNI.
 * Tizim buyurtmani faqat ish kunini boshlagan haydovchiga beradi, shuning
 * uchun boshlanmagan holat ko'zga tashlanadi (asosiy tugma), boshlangani
 * esa sokin bitta qator. Davomat yoqilgan korxonada tugma davomatning
 * «Ishga keldim» iga olib boradi (yuz bilan) — ikki alohida amal bo'lmasin.
 */
export function DriverDutyRow() {
  const { t } = useTranslation();
  const { data } = useMyDuty();
  const action = useDutyAction();
  const [confirming, setConfirming] = useState(false);
  if (!data) return null;

  const started = !!data.startedAt && !data.endedAt;
  const ended = !!data.endedAt;
  const start = () =>
    action.mutate("start", {
      // Ish boshlandi — «Bugun qaysi mashinadasiz?» savoli shu signaldan.
      onSuccess: () => announceWorkStarted(),
    });

  const startButton = data.attendance ? (
    <Button asChild size="sm">
      <Link to="/attendance">
        <Power className="size-4" />
        {t("dispatch.duty.startAttendance")}
      </Link>
    </Button>
  ) : (
    <Button type="button" size="sm" disabled={action.isPending} onClick={start}>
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
          {started
            ? t("dispatch.duty.working", { time: formatTimeOf(data.startedAt) })
            : ended
              ? t("dispatch.duty.endedTitle", { time: formatTimeOf(data.endedAt) })
              : t("dispatch.duty.notStarted")}
        </span>
        {!started ? (
          <span className="block text-xs text-muted-foreground">
            {data.dispatchMode === "manual"
              ? t("dispatch.duty.hintManual")
              : t("dispatch.duty.hintAuto")}
          </span>
        ) : null}
      </span>
      {started ? (
        data.attendance ? (
          <Button asChild size="sm" variant="ghost">
            <Link to="/attendance">{t("dispatch.duty.end")}</Link>
          </Button>
        ) : (
          <Button type="button" size="sm" variant="ghost" onClick={() => setConfirming(true)}>
            {t("dispatch.duty.end")}
          </Button>
        )
      ) : (
        startButton
      )}
      <ConfirmDialog
        open={confirming}
        onOpenChange={setConfirming}
        title={t("dispatch.duty.endTitle")}
        description={t("dispatch.duty.endText")}
        confirmVariant="default"
        confirmLabel={t("dispatch.duty.end")}
        isLoading={action.isPending}
        onConfirm={() => action.mutate("end", { onSuccess: () => setConfirming(false) })}
      />
    </div>
  );
}
