import {
  KeyRound,
  Loader2,
  MoreHorizontal,
  OctagonX,
  Power,
  RotateCcw,
} from "lucide-react";
import {
  engineStateTone,
  isEngineBlocked,
  type Vehicle,
} from "@/modules/driver-tracking";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import { useFormatDate, useTranslation } from "@/i18n";

/**
 * «Hozir» blokidagi dvigatel. Ikki ko'rinish:
 * - ODDIY holat — bitta tinch qator, «Bloklash» «⋯» menyusida: kamdan-kam
 *   ishlatiladigan xavfli amal har kuni ko'zga tashlanib turmasin va
 *   tasodifan bosilmasin;
 * - BLOKLANGAN / javob kutilmoqda — rangli karta: kim, qachon, nega va
 *   katta «Dvigatelni yoqish» (shu holatda aynan u kerak).
 * Holatni mashinani ko'radigan hamma ko'radi; amal — faqat huquq egasiga.
 * Oddiy holat va huquqsiz odam — qator chizilmaydi (shovqin bo'lardi).
 */
export function VehicleEngineSection({
  vehicle,
  canControl,
  onCommand,
}: {
  vehicle: Vehicle;
  canControl: boolean;
  onCommand: (action: "stop" | "resume") => void;
}) {
  const { t } = useTranslation();
  const { formatDateTime } = useFormatDate();
  const engine = vehicle.engine;
  const state = engine?.state ?? "normal";
  const blocked = isEngineBlocked(state);
  const last = engine?.last;

  if (!blocked) {
    if (!canControl) return null;
    return (
      <div className="flex items-center gap-3 text-sm">
        <Power className="size-4 shrink-0 text-muted-foreground" />
        <span className="flex-1 text-muted-foreground">
          {t("vehicles.engine.title")} ·{" "}
          {t("vehicles.engine.state.normal").toLowerCase()}
        </span>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="size-8"
              aria-label={t("common.fields.actions")}
            >
              <MoreHorizontal className="size-4" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem
              className="text-destructive focus:text-destructive"
              onSelect={() => onCommand("stop")}
            >
              <OctagonX className="size-4" />
              {t("vehicles.engine.stop")}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    );
  }

  const danger = engineStateTone(state) === "danger";
  const pending = state === "stopPending" || state === "resumePending";
  const noReply = state === "stopNoReply" || state === "resumeNoReply";

  return (
    <div
      className={cn(
        "space-y-3 rounded-xl border p-3.5",
        danger
          ? "border-destructive/30 bg-destructive/5"
          : "border-amber-500/30 bg-amber-500/5",
      )}
    >
      <div className="flex items-start gap-3">
        <span
          className={cn(
            "flex size-8 shrink-0 items-center justify-center rounded-lg",
            danger
              ? "bg-destructive/10 text-destructive"
              : "bg-amber-500/10 text-amber-600",
          )}
        >
          {pending ? (
            <Loader2 className="size-4 animate-spin" />
          ) : (
            <OctagonX className="size-4" />
          )}
        </span>
        <div className="min-w-0 flex-1 space-y-0.5 text-sm">
          <p
            className={cn(
              "font-semibold",
              danger
                ? "text-destructive"
                : "text-amber-700 dark:text-amber-500",
            )}
          >
            {t(`vehicles.engine.state.${state}`)}
          </p>
          {last ? (
            <p className="text-xs text-muted-foreground">
              {t("vehicles.engine.meta", {
                time: formatDateTime(last.requestedAt),
                name: last.byName ?? "—",
              })}
            </p>
          ) : null}
          {last?.reason ? (
            <p className="text-xs text-muted-foreground">
              {t("vehicles.engine.reason", { reason: last.reason })}
            </p>
          ) : null}
          {last?.result ? (
            // Trackerning o'z javobi — «qabul qildi» va «bajardi» farqini shu matn aytadi.
            <p className="text-xs text-muted-foreground">
              {t("vehicles.engine.trackerReply")}{" "}
              <span className="font-mono text-foreground/80">
                {last.result}
              </span>
            </p>
          ) : null}
          {state === "blocked" ? (
            // Javob — buyruq TRACKERGA yetgani; nasos uzilgani faqat mashinada bilinadi.
            <p className="text-xs text-foreground/80">
              {t("vehicles.engine.checkHint")}
            </p>
          ) : null}
          {noReply ? (
            <p className="text-xs text-amber-700 dark:text-amber-500">
              {t("vehicles.engine.noReplyHint")}
            </p>
          ) : null}
        </div>
      </div>
      {canControl ? (
        <div className="flex gap-2">
          <Button
            type="button"
            className="flex-1"
            onClick={() => onCommand("resume")}
          >
            <KeyRound className="size-4" />
            {t("vehicles.engine.resume")}
          </Button>
          {state === "stopNoReply" ? (
            // Javob kelmagan bloklashni takrorlash — o'sha oyna (SMS yo'li ham bor).
            <Button
              type="button"
              variant="outline"
              onClick={() => onCommand("stop")}
            >
              <RotateCcw className="size-4" />
              {t("vehicles.engine.retryStop")}
            </Button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
