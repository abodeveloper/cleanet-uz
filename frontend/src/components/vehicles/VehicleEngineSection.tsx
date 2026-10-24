import { KeyRound, Loader2, OctagonX } from "lucide-react";
import {
  engineStateTone,
  isEngineBlocked,
  type Vehicle,
} from "@/modules/driver-tracking";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useFormatDate, useTranslation } from "@/i18n";

/**
 * Mashina sahifasidagi «Dvigatel» bo'limi: holat bitta jumla (kim, qachon,
 * nega) va BITTA amal — bloklanmagan bo'lsa «Bloklash», aks holda «Yoqish».
 * Holatni mashinani ko'radigan HAMMA ko'radi (operator «nega o't olmayapti?»
 * savoliga javob topsin), tugma — faqat huquq egasiga.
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
  const tone = engineStateTone(state);
  const last = engine?.last;
  const pending = state === "stopPending" || state === "resumePending";
  const noReply = state === "stopNoReply" || state === "resumeNoReply";

  // Hech qachon buyruq bo'lmagan va huquq yo'q — bo'lim shovqin bo'lardi.
  if (!blocked && !last && !canControl) return null;

  return (
    <section className="space-y-2.5 border-t border-border/60 pt-4">
      <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
        {t("vehicles.engine.title")}
      </p>
      <div className="flex items-start gap-3">
        <span
          className={cn(
            "mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg",
            tone === "danger" && "bg-destructive/10 text-destructive",
            tone === "warning" && "bg-amber-500/10 text-amber-600",
            tone === "muted" && "bg-muted text-muted-foreground",
          )}
        >
          {pending ? (
            <Loader2 className="size-4 animate-spin" />
          ) : blocked ? (
            <OctagonX className="size-4" />
          ) : (
            <KeyRound className="size-4" />
          )}
        </span>
        <div className="min-w-0 flex-1 space-y-0.5 text-sm">
          <p
            className={cn(
              "font-medium",
              tone === "danger" && "text-destructive",
              tone === "warning" && "text-amber-600",
            )}
          >
            {t(`vehicles.engine.state.${state}`)}
          </p>
          {last && state !== "normal" ? (
            <>
              <p className="text-xs text-muted-foreground">
                {t("vehicles.engine.meta", {
                  time: formatDateTime(last.requestedAt),
                  name: last.byName ?? "—",
                })}
              </p>
              {last.reason ? (
                <p className="text-xs text-muted-foreground">
                  {t("vehicles.engine.reason", { reason: last.reason })}
                </p>
              ) : null}
            </>
          ) : null}
          {noReply ? (
            <p className="text-xs text-amber-600">
              {t("vehicles.engine.noReplyHint")}
            </p>
          ) : null}
        </div>
      </div>
      {canControl ? (
        blocked ? (
          <Button
            type="button"
            variant="outline"
            className="w-full"
            onClick={() => onCommand("resume")}
          >
            <KeyRound className="size-4" />
            {t("vehicles.engine.resume")}
          </Button>
        ) : (
          <Button
            type="button"
            variant="outline"
            className="w-full border-destructive/40 text-destructive hover:bg-destructive/5 hover:text-destructive"
            onClick={() => onCommand("stop")}
          >
            <OctagonX className="size-4" />
            {t("vehicles.engine.stop")}
          </Button>
        )
      ) : null}
      {canControl && state === "stopNoReply" ? (
        // Javob kelmagan bloklashni takrorlash — o'sha oyna (SMS yo'li ham bor).
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="w-full text-muted-foreground"
          onClick={() => onCommand("stop")}
        >
          {t("vehicles.engine.retryStop")}
        </Button>
      ) : null}
    </section>
  );
}
