import type { DriverDeskState } from "@/modules/operations";
import { useTranslation } from "@/i18n";
import { D, useDuration } from "./logistics-hooks";

/** Holat BITTA jumla: nima qilyapti → qaysi mijoz; ostida qancha vaqtdan beri va qancha qoldi. */
export function DeskStateText({
  state,
  eta,
}: {
  state: DriverDeskState;
  /** Yo'l bo'ylab qolgan masofa («3,1 km · 7 daqiqa») — faqat mijozga ketayotganda. */
  eta: string | null;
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
          {t(`${D}.state.${state.key}`)}
        </span>
        {o && state.key !== "waiting" ? (
          <span className="text-muted-foreground">
            {" · "}#{o.orderNumber} {o.customerName}
          </span>
        ) : null}
      </p>
      {sub.length ? <p className="mt-0.5 text-xs text-muted-foreground">{sub.join(" · ")}</p> : null}
    </div>
  );
}
