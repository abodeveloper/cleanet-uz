import { joinLabels } from '@/modules/text/join-text';
import { AlertTriangle } from "lucide-react";
import { deskStateLabel, type DriverDeskState } from "@/modules/operations";
import { cn } from "@/lib/utils";
import { useTranslation } from "@/i18n";
import { D, useDuration } from "./logistics-hooks";

/** Holat BITTA jumla: nima qilyapti → qaysi mijoz; ostida qancha vaqtdan beri va qancha qoldi. */
export function DeskStateText({
  state,
  eta,
  issue,
}: {
  state: DriverDeskState;
  /** Yo'l bo'ylab qolgan masofa («3,1 km · 7 daqiqa») — faqat mijozga ketayotganda. */
  eta: string | null;
  /** Nuqta rangining sababi (hozirgi ishdan boshqa muammo). */
  issue?: { text: string; tone: "bad" | "warn" } | null;
}) {
  const { t } = useTranslation();
  const duration = useDuration();
  const o = state.order;
  const sub = [
    state.minutes != null && state.minutes > 0 ? t(`${D}.since`, { duration: duration(state.minutes) }) : null,
    eta,
  ].filter(Boolean);
  return (
    <div className="min-w-0">
      <p className="text-sm leading-snug">
        <span className={state.tone === "off" ? "text-muted-foreground" : "font-medium"}>
          {deskStateLabel(t, state)}
        </span>
        {o && state.key !== "waiting" ? (
          <span className="text-muted-foreground">
            {", "}№ {o.orderNumber} {o.customerName}
          </span>
        ) : null}
      </p>
      {sub.length ? <p className="mt-0.5 text-xs text-muted-foreground">{joinLabels(sub)}</p> : null}
      {issue ? (
        <p
          className={cn(
            "mt-1 flex items-start gap-1.5 text-xs font-medium",
            issue.tone === "bad" ? "text-red-600 dark:text-red-400" : "text-amber-700 dark:text-amber-300",
          )}
        >
          <AlertTriangle className="mt-px size-3.5 shrink-0" />
          {issue.text}
        </p>
      ) : null}
    </div>
  );
}
