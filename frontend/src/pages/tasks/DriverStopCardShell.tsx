import { lowerFirst } from '@/modules/text/join-text';
import { Clock, MapPin, MessageSquare, Navigation, Phone } from "lucide-react";
import { Button } from "@/components/ui/button";
import { HintTooltip } from "@/components/common/HintTooltip";
import { useTranslation } from "@/i18n";
import {
  buildRouteLink,
  hasMapCoordinates,
  parseMapCoordinate,
} from "@/lib/map-utils";
import { normalizePhone } from "@/lib/phone";
import { cn } from "@/lib/utils";
import { useNavigationApp } from "@/modules/companies";
import type { DriverTask } from "@/modules/orders";
import {
  routeStateLabel,
  routeStopEta,
  routeStopKm,
  type RouteStopEstimate,
} from "@/modules/orders/utils/driver-route-plan";
import { formatRemaining } from "@/modules/notifications/lib/notification-format";
import {
  describeTimeWindow,
  orderTimeWindow,
} from "@/modules/orders/utils/time-window";
import {
  ExpectedItemsRow,
  InfoPanel,
  InfoRow,
  TaskCardOrderRef,
  type InfoIconTone,
} from "./taskCardParts";
import { isDutyActive, useMyDuty } from "@/modules/dispatch";
import { addressText } from "@/modules/customers/address-details";
import { PhaseBadge } from "@/pages/operations/logistics/logistics-ui";
import { ExpandToggle } from "./RouteStopControls";

/**
 * Yig'iladigan kartaning BARQAROR sarlavhasi — ochilganda o'zgarmaydi
 * (padding, raqam, strelka joyi). Ichini almashtirish sakrashni berardi.
 */
export function DriverStopTitleRow({
  task,
  phase,
  routeIndex,
  routeTotal,
  expanded,
  onToggle,
  outsideRoute = false,
  showPhase = false,
}: {
  task: DriverTask;
  phase: "pickup" | "delivery";
  routeIndex?: number;
  routeTotal?: number;
  expanded: boolean;
  onToggle: () => void;
  outsideRoute?: boolean;
  showPhase?: boolean;
}) {
  const { t } = useTranslation();
  const showNumber =
    !outsideRoute && routeIndex != null && routeTotal != null && routeTotal > 0;
  const first = showNumber && routeIndex === 0;

  return (
    <div className="flex items-center gap-3">
      {showNumber ? (
        <span
          className={cn(
            "inline-flex size-8 shrink-0 items-center justify-center rounded-full text-sm font-semibold tabular-nums",
            first
              ? "bg-primary text-primary-foreground shadow-sm"
              : "bg-muted text-foreground/80 dark:bg-white/10",
          )}
          aria-label={t("tasks.driver.routeStop", {
            n: routeIndex! + 1,
            total: routeTotal!,
          })}
        >
          {routeIndex! + 1}
        </span>
      ) : null}

      <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
        <TaskCardOrderRef
          orderNumber={task.orderNumber}
          customerName={task.customer?.fullName ?? "—"}
          orderHref={`/orders/${task.id}`}
        />
        {showPhase ? <PhaseBadge phase={phase} /> : null}
      </div>

      <div className="shrink-0">
        <ExpandToggle expanded={expanded} onClick={onToggle} />
      </div>
    </div>
  );
}

/** Yig'ilganda sarlavha ostidagi vaqt + manzil + qo'ng'iroq/navigatsiya. */
export function DriverStopCollapsedSummary({
  task,
  phase,
  routeIndex,
  routeTotal,
  routeEstimate,
  outsideRoute = false,
}: {
  task: DriverTask;
  phase: "pickup" | "delivery";
  routeIndex?: number;
  routeTotal?: number;
  routeEstimate?: RouteStopEstimate;
  outsideRoute?: boolean;
}) {
  const { t } = useTranslation();
  const app = useNavigationApp();
  const dutyActive = isDutyActive(useMyDuty().data);
  const lat = parseMapCoordinate(task.customer?.locationLat);
  const lng = parseMapCoordinate(task.customer?.locationLng);
  const hasCoords =
    lat != null &&
    lng != null &&
    hasMapCoordinates(task.customer?.locationLat, task.customer?.locationLng);
  const tel = normalizePhone(task.customer?.phoneNumber ?? "");
  const agreed = describeTimeWindow(t, orderTimeWindow(task, phase));
  const showNumber =
    !outsideRoute && routeIndex != null && routeTotal != null && routeTotal > 0;
  const first = showNumber && routeIndex === 0;
  const eta = routeStopEta(t, routeEstimate);
  const km = routeStopKm(t, routeEstimate, {
    first,
    from: routeEstimate?.from ?? null,
  });
  const state = routeStateLabel(t, routeEstimate, (m) => formatRemaining(m, t));
  const address = addressText([
    task.customer?.address,
    task.customer?.addressDetails,
  ]);

  return (
    <div className={cn(showNumber && "sm:pl-11")}>
      <div className="mt-3">
        <InfoPanel>
          <InfoRow
            icon={Clock}
            iconTone={STATE_TONE[routeEstimate?.state ?? "none"]}
            label={t("timeWindow.label")}
            value={agreed ?? t("timeWindow.notAgreed")}
            hint={
              eta || routeEstimate || first ? (
                <>
                  {first ? (
                    <span className="font-semibold text-primary">
                      {t("tasks.driver.routeNext")}
                    </span>
                  ) : null}
                  {first && (eta || routeEstimate) ? ", " : null}
                  {eta ??
                    (routeEstimate ? t("tasks.driver.routeNoPin") : null)}
                  {state && routeEstimate?.state ? (
                    <span
                      className={cn(
                        "font-medium",
                        STATE_TEXT[routeEstimate.state],
                      )}
                    >
                      {", "}
                      {lowerFirst(state)}
                    </span>
                  ) : null}
                </>
              ) : undefined
            }
          />
          <InfoRow
            icon={MapPin}
            iconTone="neutral"
            label={t("common.fields.address")}
            value={<span className="line-clamp-2">{address || "—"}</span>}
            hint={km ?? undefined}
          />
        {/* Nimaga borayotgani va «kelishdan oldin qo'ng'iroq qiling» YO'LGA
            CHIQISHDAN oldin kerak — ochilganda ko'rinsa kech (2026-12-25). */}
        {phase === "pickup" && !task.items.length ? (
          <ExpectedItemsRow items={task.expectedItems} />
        ) : null}
        {phase === "pickup" && task.driverNote ? (
          <InfoRow
            icon={MessageSquare}
            iconTone="neutral"
            label={t("createOrder.fields.driverNote")}
            value={task.driverNote}
          />
        ) : null}
        </InfoPanel>
      </div>
      {dutyActive ? (
        <div className="mt-3 grid grid-cols-2 gap-2 sm:flex">
          <StopAction
            icon={Phone}
            label={t("tasks.driver.callShort")}
            href={tel ? `tel:${tel}` : null}
            disabledHint={t("tasks.driver.noPhoneHint")}
          />
          <StopAction
            icon={Navigation}
            label={t("customers.location.navigate")}
            href={hasCoords ? buildRouteLink(lat!, lng!, app) : null}
            external
            disabledHint={t("tasks.driver.noPinHint")}
          />
        </div>
      ) : null}
    </div>
  );
}

function StopAction({
  icon: Icon,
  label,
  href,
  external,
  disabledHint,
}: {
  icon: typeof Phone;
  label: string;
  href: string | null;
  external?: boolean;
  disabledHint: string;
}) {
  if (!href) {
    return (
      <HintTooltip label={disabledHint}>
        <span tabIndex={0} className="inline-flex">
          <Button
            size="sm"
            variant="outline"
            disabled
            className="w-full sm:w-auto"
          >
            <Icon />
            {label}
          </Button>
        </span>
      </HintTooltip>
    );
  }
  return (
    <Button asChild size="sm" variant="outline" className="w-full sm:w-auto">
      <a
        href={href}
        {...(external ? { target: "_blank", rel: "noreferrer" } : {})}
      >
        <Icon />
        {label}
      </a>
    </Button>
  );
}

const STATE_TONE: Record<"ok" | "tight" | "late" | "none", InfoIconTone> = {
  ok: "green",
  tight: "amber",
  late: "rose",
  none: "neutral",
};
const STATE_TEXT = {
  ok: "text-emerald-600 dark:text-emerald-400",
  tight: "text-amber-600 dark:text-amber-400",
  late: "text-destructive",
} as const;
