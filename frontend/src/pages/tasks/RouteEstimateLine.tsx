import { Clock } from "lucide-react";
import { useTranslation } from "@/i18n";
import { cn } from "@/lib/utils";
import { formatRemaining } from "@/modules/notifications/lib/notification-format";
import {
  routeStateLabel,
  routeStopLine,
  type RouteStopEstimate,
} from "@/modules/orders/utils/driver-route-plan";

const ROUTE_STATE_DOT = {
  ok: "bg-emerald-500",
  tight: "bg-amber-500",
  late: "bg-destructive",
} as const;

/**
 * Sarlavha ostidagi bitta qator: «Keyingi · ~19:35 yetib borasiz · 4,2 km ·
 * ● Ulguradi». Rang faqat holat nuqtasida (vazmin qator).
 */
export function RouteEstimateLine({
  estimate,
  next,
}: {
  estimate?: RouteStopEstimate;
  next: boolean;
}) {
  const { t } = useTranslation();
  const line = routeStopLine(t, estimate, { first: next, from: estimate?.from ?? null });
  const state = routeStateLabel(t, estimate, (m) => formatRemaining(m, t));
  if (!line && !next) return null;
  return (
    // Ikonka chapda QOTIRILGAN, matn yonida bitta blokda o'raladi: ikonka
    // alohida flex element bo'lganda tor ekranda u yolg'iz qatorda qolardi.
    <p className="mt-0.5 flex items-start gap-1.5 text-xs text-muted-foreground">
      <Clock className="mt-px size-3.5 shrink-0" aria-hidden />
      <span className="min-w-0">
        {next ? (
          <span className="font-semibold text-primary">{t("tasks.driver.routeNext")}</span>
        ) : null}
        {next && (line || estimate) ? " · " : null}
        {line ? <span className="tabular-nums">{line}</span> : null}
        {!line && estimate ? t("tasks.driver.routeNoPin") : null}
        {state && estimate?.state ? (
          <span className={cn(estimate.state === "late" && "font-medium text-destructive")}>
            {" · "}
            <span
              className={cn(
                "mr-1 inline-block size-1.5 rounded-full align-middle",
                ROUTE_STATE_DOT[estimate.state],
              )}
            />
            {state}
          </span>
        ) : null}
      </span>
    </p>
  );
}
